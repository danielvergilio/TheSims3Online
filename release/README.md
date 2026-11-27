# Prebuilt first-party components

This directory contains the C# mod package without the optional NoIntroMaxis asset, the native bridge, the networked chat overlay, and the window layout executable. `manifest.json` and `native-manifest.json` record their sizes and SHA-256 hashes. These builds passed compilation and focused tests, but the newly staged combination has not been tested in the game in this round.

| File | Launcher destination |
| --- | --- |
| `TS3MultiplayerObservation-v35.package` | `artifacts/TS3MultiplayerObservation-v35.package`, then each temporary Documents profile under `Mods/Packages` |
| `TS3RingBridge.asi` | `artifacts/native/TS3RingBridge.asi`, then the selected game's `Game/Bin` |
| `TS3ChatOverlay.asi` | `artifacts/native/TS3ChatOverlay-real.asi`, then the selected game's `Game/Bin` |
| `TS3WindowLayout.exe` | `artifacts/native/TS3WindowLayout.exe`; used by the local two-instance launcher |

The overlay incorporates Dear ImGui and MinHook. Their license notices are included as `IMGUI-LICENSE.txt` and `MINHOOK-LICENSE.txt`. No EA game DLLs, save, upstream S3MM binary, or third-party ASI loader are included. See [setup and build](../SETUP-AND-BUILD.md) for the copy commands, dependencies, installation flow, and source rebuild instructions.
