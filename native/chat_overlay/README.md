# TheSims3Online chat overlay

This x86 ASI renders the multiplayer chat inside The Sims 3 through Direct3D 9 and Dear ImGui. It connects to the chat relay configured by the official launcher. `Insert` toggles the window. The overlay also renders player names and supported speech bubbles using state shared with `TS3RingBridge.asi`. The old local-only prototype described in earlier notes is no longer the current network flow.

## Files in the game installation

The official launcher copies these first-party binaries beside the selected game executable:

```text
The Sims 3\Game\Bin\TS3RingBridge.asi
The Sims 3\Game\Bin\TS3ChatOverlay.asi
```

It reads source binaries from `artifacts/native/TS3RingBridge.asi` and `artifacts/native/TS3ChatOverlay-real.asi`; the [release directory](../../release/README.md) contains copies and hashes. A compatible third-party ASI loader must already be present in `Game\Bin`. The launcher also manages the separate upstream S3MM component when required. The C# mod package belongs in each clean temporary Documents profile, not in `Game\Bin`.

The overlay writes `Game\Bin\TS3ChatOverlay.log` next to its ASI. This log is local and excluded from Git. If it is missing after launch, first check the ASI loader and the target executable. If it exists but the window is absent, inspect the Direct3D hook messages and possible conflicts with other graphics hooks. A network disconnect is reported in the chat UI and retried; the chat relay is local by default.

## Build from source

Use Visual Studio 2022 C++ Build Tools, CMake, and an x86/Win32 target from the repository root:

```powershell
cmake -S .\native\chat_overlay -B .\artifacts\native\chat-overlay-build -A Win32
cmake --build .\artifacts\native\chat-overlay-build --config Release
Copy-Item .\artifacts\native\chat-overlay-build\Release\TS3ChatOverlay.asi .\artifacts\native\TS3ChatOverlay-real.asi
```

The CMake build fetches the pinned Dear ImGui and MinHook versions. `native/build_chat_overlay.cmd` is an alternative when their sources already exist under `artifacts/chat-deps/`; it is not the clean-clone route. The official launcher verifies and installs the resulting ASI with the game closed. Do not run the standalone `scripts/Install.ps1` for the current multiplayer setup.

See [setup and build](../../docs/SETUP-AND-BUILD.md) for the complete mod, bridge, S3MM, save, and two-instance procedure. The bundled overlay includes third-party code; its notices are in [release](../../release/README.md) and [dependency notes](LICENSE_NOTES.md).
