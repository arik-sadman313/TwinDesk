// TwinDesk — Copyright (C) 2026 inukaasith. GPL-3.0, see LICENSE.
// Verifies Disable Phone Microphone (default on):
//   - audio.disablePhoneMic defaults to true even when legacy settings have micReceive: true
//   - scrcpy.Session refuses microphone-capturing audio sources unless explicitly permitted, while
//     preserving incoming audio playback (audioSource: 'output' | 'playback') and control-only sessions
//   - PhoneViews.mic / netMic refuse to start and close active mic views when disabled
//   - PhoneBridge (standalone and mesh) passes false to views.mic / netMic and excludes micReceive
//     from adbOnly need even when legacy micReceive: true
//   - PairSync blocks saved pairSync mic.in restoration and incoming pair.sync mic messages from phones
//     while keeping desktop-to-desktop mic sync working
//   - Android PairSync.kt, Tiles.kt, MainActivity.kt, AndroidManifest.xml enforce mic.disablePhoneMic
//     while preserving RECORD_AUDIO permission for playback capture.
// Run with: node shared/test/disable-phone-mic.js
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Module = require('module');
const { EventEmitter } = require('events');

const root = path.join(__dirname, '..', '..');
const P = require('../protocol.js');

const load = Module._load;
Module._load = function (id, ...args) {
  if (id === 'electron') {
    const stub = new Proxy(function () {}, {
      get: (t, k) => (k === 'app'
        ? { getPath: () => '/tmp', on() {}, isPackaged: false, getVersion: () => '0', getLocale: () => 'en' }
        : k === 'ipcMain' ? new EventEmitter() : stub),
      apply: () => stub,
      construct: () => stub,
    });
    return stub;
  }
  return load.call(this, id, ...args);
};

async function run() {
  // 1. Default setting: audio.disablePhoneMic = true, even with legacy micReceive: true
  const { normalize } = require(path.join(root, 'linux', 'settings.js'));
  const fresh = normalize({});
  assert.strictEqual(fresh.audio.disablePhoneMic, true, 'disablePhoneMic defaults to true');
  const legacy = normalize({ audio: { micReceive: true, receive: true } });
  assert.strictEqual(legacy.audio.disablePhoneMic, true, 'legacy settings without disablePhoneMic default to true');
  assert.strictEqual(legacy.audio.micReceive, true, 'desktop micReceive value preserved');
  assert.strictEqual(legacy.audio.receive, true, 'incoming audio playback preserved');

  // 2. scrcpy.Session low-level enforcement
  const { Session } = require(path.join(root, 'linux', 'scrcpy.js'));
  const makeAdb = () => {
    const spawned = [];
    const proc = new EventEmitter();
    proc.stdout = new EventEmitter();
    proc.stderr = new EventEmitter();
    proc.kill = () => {};
    return {
      spawned,
      server: '/tmp/fake-scrcpy-server',
      push: async () => ({ code: 0, out: '', err: '' }),
      shell: async () => ({ code: 0, out: '', err: '' }),
      forward: async () => 12345,
      unforward: () => {},
      spawnShell: (serial, cmd) => { spawned.push({ serial, cmd }); return proc; },
    };
  };

  for (const src of ['mic', 'mic-unprocessed', 'mic-camcorder', 'mic-voice-recognition', 'voice-call', 'voice-uplink', 'voice-downlink', 'voice-communication', 'MIC']) {
    const adb = makeAdb();
    const s = new Session(adb, '192.168.0.10:5555', { video: false, audio: true, control: false, audioSource: src });
    await assert.rejects(() => s.start(), /disabled/i, `scrcpy.Session blocks audioSource=${src}`);
    assert.strictEqual(adb.spawned.length, 0, `no adb shell spawned for audioSource=${src}`);
  }

  // Incoming audio playback (output / playback) and control-only sessions are NOT blocked
  for (const opts of [
    { video: false, audio: true, control: false, audioSource: 'output' },
    { video: false, audio: true, control: false, audioSource: 'playback' },
    { video: false, audio: false, control: true },
  ]) {
    const adb = makeAdb();
    const s = new Session(adb, '192.168.0.10:5555', opts);
    const sock = new EventEmitter();
    sock.resume = () => {};
    sock.destroy = () => sock.emit('close');
    s._connectFirst = async () => sock;
    s._readStreams = () => {};
    await s.start();
    assert.strictEqual(adb.spawned.length, 1, `allowed session starts for ${JSON.stringify(opts)}`);
    assert.ok(!/audio_source=mic/.test(adb.spawned[0].cmd), 'no audio_source=mic in command');
    s.stop();
  }

  // 3. PhoneViews blocks mic and netMic when disablePhoneMic is true (even if on=true)
  const { PhoneViews } = require(path.join(root, 'linux', 'phoneview.js'));
  const opened = [];
  const pvFake = {
    views: new Map(),
    bridge: { serial: '192.168.0.10:5555' },
    getSettings: () => ({ audio: { disablePhoneMic: true, micReceive: true } }),
    _i18n: () => ({ t: (x) => x }),
    _open(o) { const v = { id: opened.length + 1, ...o }; opened.push(v); this.views.set(v.id, v); },
    close(id) { this.views.delete(id); },
  };
  PhoneViews.prototype.mic.call(pvFake, true, '');
  PhoneViews.prototype.netMic.call(pvFake, true, '');
  assert.strictEqual(opened.length, 0, 'PhoneViews.mic and netMic refuse to open when disablePhoneMic is true');
  // Calling mic(true) when an open mic view somehow exists closes it
  pvFake.views.set(99, { id: 99, kind: 'mic', net: false });
  PhoneViews.prototype.mic.call(pvFake, true, '');
  assert.strictEqual(pvFake.views.has(99), false, 'PhoneViews.mic closes existing mic view when disabled');
  // PhoneViews.sound (audio_source=output) still opens normally
  PhoneViews.prototype.sound.call(pvFake, true);
  assert.strictEqual(opened.length, 1, 'PhoneViews.sound still opens');
  assert.strictEqual(opened[0].kind, 'sound');
  assert.strictEqual(opened[0].opts.audioSource, 'output');

  // 4. PhoneBridge (standalone and mesh) blocks views.mic and adbOnly need even when legacy micReceive=true
  for (const rel of ['linux/phone-bridge.js', 'linux/mesh/phone-bridge.js']) {
    const { PhoneBridge } = require(path.join(root, rel));
    const micCalls = [];
    const netMicCalls = [];
    const soundCalls = [];
    const netSoundCalls = [];
    const sent = [];
    let phoneCfg = { mirror: 'auto', soundVia: 'adb', input: 'phone', inputPicked: true };
    const fakeBridge = {
      state: 'ready',
      soundMode: 'adb',
      mirrorVia: 'adb',
      known: new Set(),
      setup: false,
      netSound: { asked: false, on: false, waiting: false, error: '' },
      iosMic: { asked: false, on: false, error: '' },
      server: { current: { deviceId: 'dev1', os: P.OS.ANDROID, transport: 'wifi' }, sendToClient: (m) => sent.push(m) },
      views: {
        screenWithSound: false,
        nativeScreenSound: false,
        list: () => [],
        sound: (on) => soundCalls.push(on),
        mic: (on, out) => micCalls.push([on, out]),
        netMic: (on, out) => netMicCalls.push([on, out]),
        netSound: (on) => netSoundCalls.push(on),
      },
      getSettings: () => ({
        audio: { disablePhoneMic: true, micReceive: true, receive: true, micOut: 'cable' },
        phone: phoneCfg,
      }),
      emit() {},
    };
    PhoneBridge.prototype._sound.call(fakeBridge);
    assert.deepStrictEqual(micCalls, [[false, 'cable']], `${rel}: views.mic forced false with legacy micReceive=true`);
    assert.deepStrictEqual(netMicCalls, [[false, 'cable']], `${rel}: views.netMic forced false`);
    assert.deepStrictEqual(soundCalls, [true], `${rel}: incoming phone playback views.sound(true) preserved`);
    phoneCfg = { mirror: 'native', soundVia: 'native', input: 'phone', inputPicked: true };
    fakeBridge.mirrorVia = 'native';
    const needGetter = Object.getOwnPropertyDescriptor(PhoneBridge.prototype, 'need').get;
    assert.strictEqual(needGetter.call(fakeBridge), false, `${rel}: legacy micReceive=true does not force wireless debugging`);
  }

  // 5. PairSync blocks phone mic restoration and remote pair.sync mic messages when disabled,
  //    while preserving computer-to-computer mic sync
  const { PairSync } = require(path.join(root, 'linux', 'pairsync.js'));
  {
    const phoneBus = new EventEmitter();
    const sentToPhone = [];
    const phoneLink = {
      on: (t, fn) => phoneBus.on(t, fn),
      send: (m) => sentToPhone.push(m),
      snapshot: () => ({ session: { id: 'android-1' } }),
      status: { state: 'connected' },
      peerOs: P.OS.ANDROID,
      hosting: true,
    };
    const settings = normalize({
      audio: { micReceive: true, disablePhoneMic: true },
      pairSync: { 'android-1': { mic: { out: false, in: true }, audio: { out: true, in: false } } },
    });
    const setCalls = [];
    new PairSync({
      link: phoneLink,
      settings,
      save() {},
      set: (sec, part) => { setCalls.push([sec, part]); Object.assign(settings[sec], part); },
    });
    phoneBus.emit('welcome');
    // Remote Android phone attempts to enable mic via pair.sync
    phoneBus.emit(P.T.PAIR_SYNC, { t: P.T.PAIR_SYNC, feature: 'mic', dir: 'out', on: true });
    phoneBus.emit(P.T.PAIR_SYNC, { t: P.T.PAIR_SYNC, all: { mic: { out: true, in: false } } });
    assert.ok(!setCalls.some(([sec, part]) => sec === 'audio' && part.micReceive === true), 'PairSync never sets micReceive=true from phone');
    const welcomeAll = sentToPhone.find((m) => m.t === P.T.PAIR_SYNC && m.all);
    assert.strictEqual(welcomeAll.all.mic.in, false, 'PairSync reports mic.in=false to phone');
  }

  // Computer-to-computer mic sync still works when disablePhoneMic is true
  {
    const pcBus = new EventEmitter();
    const pcLink = {
      on: (t, fn) => pcBus.on(t, fn),
      send: () => {},
      snapshot: () => ({ session: { id: 'mac-1' } }),
      status: { state: 'connected' },
      peerOs: P.OS.MAC,
      hosting: false,
    };
    const settings = normalize({ audio: { disablePhoneMic: true, micReceive: false } });
    new PairSync({
      link: pcLink,
      settings,
      save() {},
      set: (sec, part) => Object.assign(settings[sec], part),
    });
    pcBus.emit('welcome');
    pcBus.emit(P.T.PAIR_SYNC, { t: P.T.PAIR_SYNC, feature: 'mic', dir: 'out', on: true });
    assert.strictEqual(settings.audio.micReceive, true, 'desktop-to-desktop mic sync still works');
  }

  // 6. Android manifest & Kotlin safeguards
  const manifest = fs.readFileSync(path.join(root, 'android', 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf8');
  assert.ok(/android\.permission\.RECORD_AUDIO/.test(manifest), 'RECORD_AUDIO permission preserved for playback capture');
  const pairSyncKt = fs.readFileSync(path.join(root, 'android', 'app', 'src', 'main', 'java', 'com', 'twindesk', 'android', 'PairSync.kt'), 'utf8');
  assert.ok(/mic\.disablePhoneMic/.test(pairSyncKt) && /flag\("mic\.disablePhoneMic", true\)/.test(pairSyncKt), 'Android defaults mic.disablePhoneMic to true');
  const tilesKt = fs.readFileSync(path.join(root, 'android', 'app', 'src', 'main', 'java', 'com', 'twindesk', 'android', 'Tiles.kt'), 'utf8');
  assert.ok(/Def\("micShare".*!core\.sync\.phoneMicDisabled/.test(tilesKt), 'Android hides micShare shortcut when disabled');

  console.log('disable-phone-mic: ok');
}

run().catch((e) => { console.error(e); process.exit(1); });
