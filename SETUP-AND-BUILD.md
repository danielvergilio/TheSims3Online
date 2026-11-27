# Prepare, compile and start multiplayer

This guide is for an AI working with a person who has **their own installation** of The Sims 3. Run commands in the root of this repository, in Windows/PowerShell. The Steam edition `TS3W.exe` 1.67.2.024037 is the only one that the current bridge supports. Anyone who has EA App/1.69 or another edition can contribute to the investigation described at the end; You should not bypass the version check to start multiplayer.

## 1. Check the status before updating
```powershell
git status --short
```
Update with `git pull` only after reviewing and preserving local changes. Read [AGENTS.md](AGENTS.md) and [AI-CONTRIBUTOR-GUIDE.md](AI-CONTRIBUTOR-GUIDE.md). Close all `TS3W.exe` instances before installing new binaries. Never test on the only copy of a personal save.

Copy `multiplayer.config.example.json` to `multiplayer.config.json`:
```powershell
Copy-Item .\multiplayer.config.example.json .\multiplayer.config.json
```
Adjust `gameExecutable`, `documents`, `serverUrl`, `room` and **`server.worldDirectory`**. The latter points to a specific baseline `.sims3` folder with at least two available residential lots. The configuration file and save are outside of Git. For testing on the same PC, keep `serverUrl` and `server.bind` at `127.0.0.1`.

## 2. Extract the DLLs from the game itself

Prerequisites: supported installation, s3pe/s3pi in `C:\Program Files\s3pe` (or `TS3_S3PE_DIR` pointing to its folder), and compiler `C:\Windows\Microsoft.NET\Framework\v4.0.30319\csc.exe`. The `simcore.package`, `scripts.package` and `gameplay.package` packages must be alongside the configured `TS3W.exe`.
```powershell
node .\tools\inventory-game-edition.js --exe "C:\path\to\The Sims 3\Game\Bin\TS3W.exe"
node .\tools\extract-game-references.js
```
The first command is read-only and reports the executable and package versions and hashes. The second requires exact hashes of the supported Steam build, reads the packages, extracts ten `S3SA` resources under `artifacts/simcore/`, `artifacts/scripts/`, and `artifacts/gameplay/`, verifies any existing copies byte for byte, and prepares named references in `artifacts/references/`. It never writes to the game installation. If the build or hashes differ, stop: do not mix DLLs between editions or relax `game-version-policy.js`. See [INVESTIGATION.md](INVESTIGATION.md) for expected IDs and hashes. Extracted game DLLs remain local under the [EA user agreement](https://www.ea.com/legal/user-agreement).

## 3. Compile the DLL and assemble the `.package`

The command below compiles `probe/*.cs` against the extracted DLLs, recompiles the packager from `tools/create-probe-package.cs` and assembles script/XML/NameMap. This is the reproducible path for a clone without the optional NoIntroMaxis asset:
```powershell
node .\tools\build-player-spawn-package.js --without-nointro
Get-FileHash .\artifacts\TS3MultiplayerObservation-v35.package -Algorithm SHA256
```
Outputs: `artifacts/TS3MultiplayerObservation.dll`, `artifacts/create-probe-package.exe` and `artifacts/TS3MultiplayerObservation-v35.package`. A previous version of the package is preserved as `.bak` in `artifacts/`. The command without `--without-nointro` adds 14 video resources from the revised local asset `probe/resources/NoIntroMaxis.package`, which does not ship with Git. This cosmetic change is optional for compiling the mod.
```powershell
node .\tools\build-player-spawn-package.js
```
The [prebuilt package](release/README.md) is **without NoIntro**; rebuilding may produce a different SHA because of compiler identity or timestamps. Do not present a test of one build as evidence for another. For an isolated build, use `--output artifacts\github-build\test.package --without-nointro`. To use the prebuilt package instead of rebuilding it:

```powershell
New-Item -ItemType Directory -Force .\artifacts | Out-Null
Copy-Item .\release\TS3MultiplayerObservation-v35.package .\artifacts\TS3MultiplayerObservation-v35.package
```

## 4. Prepare the native components

The [native release](release/README.md) includes the bridge, chat overlay, and window layout executable built from this source. Put them in the paths expected by the launcher:

```powershell
New-Item -ItemType Directory -Force .\artifacts\native | Out-Null
Copy-Item .\release\TS3RingBridge.asi .\artifacts\native\TS3RingBridge.asi
Copy-Item .\release\TS3ChatOverlay.asi .\artifacts\native\TS3ChatOverlay-real.asi
Copy-Item .\release\TS3WindowLayout.exe .\artifacts\native\TS3WindowLayout.exe
```

The official launcher later installs `TS3RingBridge.asi` and `TS3ChatOverlay.asi` in the selected game's `Game\Bin`, beside `TS3W.exe`. It does not install the mod package there: that goes into each clean temporary Documents profile. An external ASI loader must already be available in `Game\Bin`; this repository does not distribute one. The overlay writes `Game\Bin\TS3ChatOverlay.log`. Keep the game closed during native installation.

To rebuild the native components from source, use the steps below. Rebuilt hashes may differ from the release manifest; the launcher compares local `artifacts/native` against the installed copies.

The native bridge and organizer for both windows use Visual Studio 2022 Build Tools with x86 compiler and current `.cmd` scripts:
```powershell
.\native\build_ring_bridge.cmd test
.\native\build_window_layout.cmd
```
Results: `artifacts/native/TS3RingBridge.asi` and `artifacts/native/TS3WindowLayout.exe`. The scripts assume Build Tools in the default path; adjust `vcvarsall.bat` if your Visual Studio installation differs.

For the overlay, use CMake with Win32 generator. The first setup downloads the pinned versions of Dear ImGui and MinHook to the build directory:
```powershell
cmake -S .\native\chat_overlay -B .\artifacts\native\chat-overlay-build -A Win32
cmake --build .\artifacts\native\chat-overlay-build --config Release
Copy-Item .\artifacts\native\chat-overlay-build\Release\TS3ChatOverlay.asi .\artifacts\native\TS3ChatOverlay-real.asi
```
The S3MM interaction hook is also required for the current session. This upstream component is separate from the first-party bridge and chat overlay; its `Sims3MonoModder.asi` is installed in `Game\Bin`, and the observer is installed in the S3MM Mods folder. Use the pinned upstream release, generate IL from the **same local EA DLL**, and build the observer. Set `TS3_INVENTORY_ILDASM` to your `ildasm.exe` path if it is not in `PATH`:
```powershell
node .\tools\prepare-s3mm-experiment.js --fetch-release
node .\scripts\managed-flow-inspect.js dump artifacts\references\Sims3GameplaySystems.dll all
node .\tools\build-s3mm-interaction-observer.js
```
The IL dump can exceed 200 MB and is located in `artifacts/`. The builder checks the expected method and token; Failure in another build is portability information, not an invitation to remove verification. The launcher installs S3MM and observer from prepared artifacts, with hash and receipt verification. Read `tools/manage-s3mm-interaction-observer.js` before changing an existing installation.

## 5. Launch two instances on the same PC

After compiling/preparing the components and closing the game, execute **once**:
```powershell
.\New-Multiplayer-Session.cmd
```
The launcher validates the version, installs or updates bridge/overlay if necessary, checks S3MM, starts the local server if it is not already running, creates two identities/caches and two temporary Documents directories, downloads the same copy of the baseline for each one and opens the second `TS3W.exe` about 20 seconds after the first. Both processes use the `/2` transport; there is no shared game folder and no host/guest roles. The package is copied **only to temporary profiles**. Native installation writes ASIs to `Game/Bin` and may require Windows permission; backups/receipts are in `artifacts/`.

To return to the existing room, use `Start-TS3-Multiplayer.cmd`. To keep one player open and only reconnect the second one after its instance closes, use `Reconnect-Player-2.cmd`. `Start-TS3-Online.cmd` opens a single client; on separate machines, start `Start-Multiplayer-Server.cmd` on the server computer and configure the clients' `serverUrl`. The default is loopback; Do not expose event/chat channels to the public internet without transport protection.

The baseline save must not be updated during the session. The mod blocks UI saving, Buy/Build mode, Edit Town, and controls that would diverge between clients. When an instance closes, its temporary profile is discarded and its log is archived in the local cache. See [README.md](README.md) and [synchronization and recovery](SYNCHRONIZATION-AND-RECOVERY.md).

## Other editions: contribution path

For EA App/1.69 or any build not yet supported, start with the **read-only inventory** with the executable for that edition and record the package version, hashes and directories. Compare S3SA features and managed APIs to supported Steam, then bridge and S3MM native subscriptions/hook sites. The defined policy is the latest version of each supported edition, with build allowed per channel; technical support has not yet been ported. Don't reuse Steam addresses, don't mix DLLs between channels, and don't declare compatibility after changing just one constant. The investigation procedure is in [ENGINE-RESEARCH-GUIDE.md](ENGINE-RESEARCH-GUIDE.md).

To extract DLLs from another edition **for research**, set `TS3_S3PE_DIR` and pass that edition's executable to the command below. It stores all `S3SA` assemblies by resource ID under `artifacts/editions/<executable SHA-256>/`, with an `inventory.json`. It does not copy them to production `artifacts/references/`, build a compatible mod, or change the game installation.
```powershell
node .\tools\extract-edition-assemblies.js --exe "C:\path\to\Game\Bin\TS3.exe"
```
Use `TS3W.exe` if that is the name in your edition. The script assumes that `skuversion.txt` and the three packages are in `Game/Bin`; if the layout is different, document it before adapting the extractor. Identify each assembly by metadata/MVID with REA or another .NET tool; the hexadecimal name is the Instance ID, not an interchangeable DLL name. To make them compile in the project, first port the APIs and hooks from your build and create a tested version policy for the corresponding channel.
