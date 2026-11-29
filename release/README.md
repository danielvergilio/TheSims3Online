# Prebuilt first-party components

This directory contains the C# mod package without the optional NoIntroMaxis asset, the native bridge, the networked chat overlay, the window layout executable, and the first-party S3MM interaction observer. `manifest.json`, `native-manifest.json`, and `interaction-observer-manifest.json` record sizes and SHA-256 hashes. These builds passed compilation and focused tests, but the combined release and included save have not yet passed a real multiplayer game test.

| File | Launcher destination |
| --- | --- |
| `TS3MultiplayerObservation-v35.package` | `artifacts/TS3MultiplayerObservation-v35.package`, then each temporary Documents profile under `Mods/Packages` |
| `TS3RingBridge.asi` | `artifacts/native/TS3RingBridge.asi`, then the selected game's `Game/Bin` |
| `TS3ChatOverlay.asi` | `artifacts/native/TS3ChatOverlay-real.asi`, then the selected game's `Game/Bin` |
| `TS3WindowLayout.exe` | `artifacts/native/TS3WindowLayout.exe`; used by the local two-instance launcher |
| `TS3MP.S3MMInteractionObserver.dll` | Prepared in `artifacts/s3mm-interaction-observer/`, then installed under the stable S3MM Mods folder |

The overlay incorporates Dear ImGui and MinHook. Their license notices are included as `IMGUI-LICENSE.txt` and `MINHOOK-LICENSE.txt`. The prepared starting save is tracked separately under `artifacts/baselines/`. No EA game DLLs, upstream S3MM binary, or third-party ASI loader are included. See [setup and build](../SETUP-AND-BUILD.md) for installation and source rebuild instructions.
