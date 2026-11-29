# Prebuilt first-party components

This directory contains the C# mod package without the optional NoIntroMaxis asset, the native bridge, the networked chat overlay, the window layout executable, the first-party S3MM interaction observer, the English loading-caption package, and the artwork package for both loading screens. `manifest.json`, `native-manifest.json`, `interaction-observer-manifest.json`, and `loading-assets-manifest.json` record sizes and SHA-256 hashes. The loading packages are also hashed by session compatibility. The full multiplayer release still needs broader two-client gameplay testing.

| File | Launcher destination |
| --- | --- |
| `TS3MultiplayerObservation-v35.package` | `artifacts/TS3MultiplayerObservation-v35.package`, then each temporary Documents profile under `Mods/Packages` |
| `TS3MultiplayerLoadingText.package` | Each temporary Documents profile under `Mods/Packages`; the example configuration enables it by default |
| `TS3MultiplayerLoadingScreen.package` | Each temporary Documents profile under `Mods/Packages`; the example configuration enables it by default |
| `TS3RingBridge.asi` | `artifacts/native/TS3RingBridge.asi`, then the selected game's `Game/Bin` |
| `TS3ChatOverlay.asi` | `artifacts/native/TS3ChatOverlay-real.asi`, then the selected game's `Game/Bin` |
| `TS3WindowLayout.exe` | `artifacts/native/TS3WindowLayout.exe`; used by the local two-instance launcher |
| `TS3MP.S3MMInteractionObserver.dll` | Prepared in `artifacts/s3mm-interaction-observer/`, then installed under the stable S3MM Mods folder |

The overlay incorporates Dear ImGui and MinHook. Their license notices are included as `IMGUI-LICENSE.txt` and `MINHOOK-LICENSE.txt`. The prepared starting save is tracked separately under `artifacts/baselines/`. No EA game DLLs, original game strings, upstream S3MM binary, or third-party ASI loader are included. The loading-screen package contains UI layouts adapted from the maintainer's game installation; contributors can regenerate it from their own installation with the [loading asset workshop](../LOADING-ASSETS.md). See [setup and build](../SETUP-AND-BUILD.md) for installation and source rebuild instructions.
