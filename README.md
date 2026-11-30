<p align="center">
  <img src=".github/assets/icon.png" width="96" alt="TwinDesk icon">
</p>

<h1 align="center">TwinDesk — Phone Microphone Protection Fork (v3.2.1)</h1>

<p align="center">
  A privacy-focused fork of <a href="https://github.com/InukaAsith/TwinDesk"><b>InukaAsith/TwinDesk</b></a> (started from exact <code>v3.2.1</code>) that disables unnecessary Android microphone capture through ADB / Shell by default while keeping screen mirroring, input, audio playback, notifications, camera, and file transfer working.
</p>

<p align="center">
  <a href="https://github.com/arik-sadman313/TwinDesk/releases"><img alt="Release" src="https://img.shields.io/github/v/release/arik-sadman313/TwinDesk?label=fork%20release&color=4b8bff"></a>
  <img alt="Upstream Base" src="https://img.shields.io/badge/upstream%20base-v3.2.1-555555">
  <img alt="Linux AppImage" src="https://img.shields.io/badge/Linux-AppImage%20ready-f0a30a">
  <img alt="Android APK" src="https://img.shields.io/badge/Android-APK%20ready-3ddc84">
  <img alt="License: GPL-3.0" src="https://img.shields.io/badge/license-GPL--3.0-blue">
  <a href="https://github.com/arik-sadman313/TwinDesk/releases"><img alt="Fork Downloads" src="https://img.shields.io/github/downloads/arik-sadman313/TwinDesk/total?color=2ea44f"></a>
</p>

---

## Downloads (Updated Fork Builds)

Download directly from the [**Releases page**](https://github.com/arik-sadman313/TwinDesk/releases/tag/v3.2.1-no-mic) (only the platforms listed below contain this fork's phone-microphone protection):

<table>
<tr>
<td width="50%" align="center" valign="top">

**🐧 Linux Desktop (`x86_64`)**

<a href="https://github.com/arik-sadman313/TwinDesk/releases/download/v3.2.1-no-mic/TwinDesk-3.2.1-x86_64.AppImage"><img src=".github/assets/buttons/get-linux.png" width="230" alt="Download Linux AppImage"></a><br>
<sub><code>chmod +x TwinDesk-3.2.1-x86_64.AppImage</code></sub>

</td>
<td width="50%" align="center" valign="top">

**🤖 Android (`10+`)**

<a href="https://github.com/arik-sadman313/TwinDesk/releases/download/v3.2.1-no-mic/TwinDesk-3.2.1.apk"><img src=".github/assets/buttons/get-android.png" width="230" alt="Download Android Standard APK"></a><br>
<a href="https://github.com/arik-sadman313/TwinDesk/releases/download/v3.2.1-no-mic/TwinDesk-3.2.1-full.apk"><img src="https://img.shields.io/badge/Android_Full_APK-Notifications_%26_Texts-1b8a4c?style=for-the-badge" alt="Download Android Full APK"></a><br>
<sub>Standard APK for mirroring/control; Full APK adds notifications, SMS, and Accessibility</sub>

</td>
</tr>
</table>

> **Important:** Install **both** the updated desktop AppImage and the updated Android APK from this release (`v3.2.1-no-mic`) so neither side restores old microphone settings over PairSync or ADB.

---

## Device & Package Support Tracker

| Platform / Package | Status | Artifact | Notes |
| --- | --- | --- | --- |
| Linux (`AppImage`, `x86_64`) | **Available & Verified** | [`TwinDesk-3.2.1-x86_64.AppImage`](https://github.com/arik-sadman313/TwinDesk/releases/download/v3.2.1-no-mic/TwinDesk-3.2.1-x86_64.AppImage) | Verified on Fedora Linux + Android 16 |
| Android (`.apk`, Standard & Full) | **Available & Verified** | [`TwinDesk-3.2.1.apk`](https://github.com/arik-sadman313/TwinDesk/releases/download/v3.2.1-no-mic/TwinDesk-3.2.1.apk) · [`TwinDesk-3.2.1-full.apk`](https://github.com/arik-sadman313/TwinDesk/releases/download/v3.2.1-no-mic/TwinDesk-3.2.1-full.apk) | Verified over Wireless Debugging on Android 16 |
| Linux (`.deb` / Arch / APT) | **Not Built Yet** | — | `.deb` failed under `fpm` on Fedora host (`libcrypt.so.1` missing) |
| Windows (`.exe` / Portable) | **Not Ported Yet** | — | `windows/` currently retains upstream `v3.2.1` behavior |
| macOS (`.dmg` / Homebrew) | **Not Ported Yet** | — | `mac/` currently retains upstream `v3.2.1` behavior |
| iOS / iPadOS (`.ipa` / Web) | **Upstream Only** | — | No custom fork build |

---

## What This Fork Fixes

1. **Eliminates hidden Android "Shell" microphone capture:** Upstream starts `scrcpy-server` over `adb shell app_process` with `audio_source=mic` whenever phone mic receive is active, causing Android (`com.android.shell`, UID `2000`) to hold `RECORD_AUDIO` and light up the OS microphone privacy indicator.
2. **`Disable Phone Microphone` enabled by default (`true`):** Enabled out of the box on both Linux (`audio.disablePhoneMic = true`) and Android (`mic.disablePhoneMic = true`), with an explicit UI toggle if a user ever wants to opt back in.
3. **Cannot be bypassed by legacy configs or PairSync:**
   - Automatically overrides legacy desktop settings containing `audio.micReceive: true` and saved `pairSync.mic.in: true` states for phones.
   - Blocks microphone-capturing `audio_source` values (`mic`, `mic-unprocessed`, `mic-camcorder`, `mic-voice-recognition`, `voice-call`, `voice-uplink`, `voice-downlink`, `voice-communication`) directly inside `linux/scrcpy.js` unless explicitly allowed.
   - Enforced across `linux/settings.js`, `linux/phoneview.js`, `linux/phone-bridge.js`, `linux/mesh/phone-bridge.js`, `linux/ipc.js`, `linux/mesh/ipc.js`, `linux/pairsync.js`, `shared/web/webwire.js`, `shared/ui-mic.js`, and Android `PairSync.kt`, `Tiles.kt`, and `MainActivity.kt`.
4. **Keeps incoming phone audio playback intact:** Does **not** remove Android's `RECORD_AUDIO` permission from `AndroidManifest.xml`, because `Sound.kt` depends on Android's `AudioPlaybackCaptureConfiguration`. Phone audio output (`audio_source=output` / `AUDIO_SOURCE_REMOTE_SUBMIX`) continues working without activating `RECORD_AUDIO` capture or the microphone privacy indicator.
5. **Preserves all other TwinDesk features:** Screen mirroring, virtual app windows, mouse/keyboard/touch input, clipboard sync, notifications, file transfer, camera sharing, calls, and desktop-to-desktop microphone sharing.

---

## Verify After Installing (Android ADB Check)

With your phone connected over Wireless Debugging and mirroring or audio playback active, run:

```bash
adb shell cmd appops get com.android.shell RECORD_AUDIO
adb shell ps -A -o ARGS | grep scrcpy
```

Expected behavior with **Disable Phone Microphone** enabled:
- No `scrcpy` process runs with `audio_source=mic`.
- `com.android.shell` does **not** hold an active/running `RECORD_AUDIO` op and Android's microphone privacy indicator stays off (while `RECORD_AUDIO_OUTPUT` works normally when playing phone media audio on Linux).

---

## Build & Run Tests From Source

```bash
# Run unit tests for phone microphone protection and audio gating
node shared/test/disable-phone-mic.js
node shared/test/phone-mic.js
node shared/test/mic.js
node shared/test/pairsync.js
node shared/test/i18n-phone-errors.js
node shared/test/i18n-mac-features.js

# Build Android Standard and Full APKs (outputs in android/dist/)
cd android
./gradlew --no-daemon assembleStandardRelease assembleFullRelease

# Build Linux AppImage (outputs in linux/dist/)
cd ../linux
npm install
npm run dist
```

---

## Upstream Attribution & License

- **Upstream project:** [InukaAsith/TwinDesk](https://github.com/InukaAsith/TwinDesk) (branched from release tag [`v3.2.1`](https://github.com/InukaAsith/TwinDesk/releases/tag/v3.2.1)).
- For general TwinDesk usage documentation beyond this fork's changes, see [`docs/guide/README.md`](docs/guide/README.md) or the upstream repository.
- **License:** [GNU General Public License v3.0 (`GPL-3.0`)](LICENSE). See [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES), [PRIVACY.md](PRIVACY.md), and [CHANGELOG.md](CHANGELOG.md).
