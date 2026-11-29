# Getting Started Guide for Collaborative AIs

Read this file with the maintainer's specific task. Work on native Windows with PowerShell. Use `rg`, `node .\tools\...`, and `npm.cmd` when needed. Preserve local changes and validate your work. Do not launch the game, alter its installation, import a save, or run historical installers unless the task authorizes it; use disposable save copies for game tests.

If you used the clone command in the README, run `git status --short` and read this guide before running scripts. Git contains source, documentation, the [prepared Sunset Valley baseline](BASELINE-SAVE.md), a mod package, and first-party bridge/chat/window/observer binaries in `release/`. Other `artifacts/`, EA DLLs, upstream S3MM, and the ASI loader remain excluded. The supported Steam edition can be prepared with `node .\tools\setup-multiplayer.js --game "<TS3W.exe path>"`; the script downloads pinned third-party components, stages release files, installs native components, and verifies hashes. Read [SETUP-AND-BUILD.md](SETUP-AND-BUILD.md) and complete the setup when requested. The mod package enters a disposable profile at launch, so a game test is still needed to verify that runtime step.

## Reading order

1. [README.md](README.md): architecture, startup flow, user-visible behavior, and limits.
2. [AGENTS.md](AGENTS.md): local operating rules.
3. [SETUP-AND-BUILD.md](SETUP-AND-BUILD.md): inventory, extraction of own DLLs, build of DLL/package, bridge/overlay/S3MM and exact commands for two instances.
4. [LIVE-STATE-RESUME.md](LIVE-STATE-RESUME.md): latest research handoff, including the 16 November update. Older notes are historical.
5. For network changes, [NETWORK-AND-SERVER.md](NETWORK-AND-SERVER.md) and [SYNCHRONIZATION-AND-RECOVERY.md](SYNCHRONIZATION-AND-RECOVERY.md).
6. For game version, content, and profiles, read [BASE-GAME-AND-VERSION.md](BASE-GAME-AND-VERSION.md) and [TEMPORARY-PROFILES.md](TEMPORARY-PROFILES.md).
7. For saves, live state, and EA APIs, read [SAVE-AND-RESUME.md](SAVE-AND-RESUME.md), [ENGINE-RESEARCH-GUIDE.md](ENGINE-RESEARCH-GUIDE.md), and **before investigating TS3 APIs**, [NRAAS-REFERENCE.md](NRAAS-REFERENCE.md). Detailed evidence in `artifacts/` is local and absent from GitHub.
8. For music, artwork, or loading captions, read [LOADING-ASSETS.md](LOADING-ASSETS.md) and use `scripts/create-loading-assets.js`.

## Current mental model

The Node server uses `TS3-MULTIPLAYER/2`; no player acts as a host. It stores the baseline, identities, session, checkpoints, ordered commits, and reservations. `tools/network-client.js` joins and downloads a verified save into a private cache. `tools/runtime-profile.js` creates clean Documents. `tools/network-launcher.js` installs and verifies components, then starts `TS3W.exe` with arguments from `tools/game-startup.js`; `-worldFile` loads the session save directly. The C# mod in `probe/` prepares Sims, controls interactions, and enforces restrictions. The bridge in `native/ring_bridge.cpp` handles transport and process-local filtering. The chat overlay in `native/chat_overlay/` uses the relay and game view state. The launcher installs both ASIs under `Game\Bin`; the package goes to temporary Documents.

**Baseline:** the example configuration selects the [included Sunset Valley save](BASELINE-SAVE.md), with two free residential lots. The administrator may select another save. Keep the selected baseline immutable; never use `SaveGame` to update the session world. Each client copy is disposable. Late joining requires a coherent snapshot of the managed graph, native state, resources, and protocol at the same revision, restored before tasks resume. A player checkpoint alone cannot preserve an ongoing interaction.

**Base game:** the bridge filters expansion discovery only inside the multiplayer process, and bootstrap verifies actual product flags. Current runtime support is Steam 1.67 x86. Policy calls for the latest build of each edition after a verified port; EA App 1.69 is not yet supported. Its owners can inventory and compare binaries and APIs. Do not mask managed flags or bypass the native check.

**Restrictions:** Buy/Build mode, its public shortcuts, the cheat console, UI saving, Edit Town, the options menu, known modal dialogs, and unrestricted speed are blocked during the session. Controls exist in the UI, simulator, and bridge. Start with `SESSION-POLICY.md`, `probe/SessionRestrictions.cs`, `probe/SessionUiPolicy.cs`, and `probe/SessionClock.cs`. Untested engine paths remain possible.

**Interactions:** every interaction, including `flags=0`, must reach the gate and the server's decision. Typed gate fixed a `Simulator.Sleep` crash caused by reflection; the real test `GoHome` on two `/2` instances passed. Do not reintroduce flag filters, replay of previous incarnation commands, random Sim generation on reconnection, or general cancellation as a permanent solution for late entry.

## Proven status versus gaps

| Proven in the scope described | Not yet proven/implemented |
| --- | --- |
| Old `/1` flow in local gameplay; specific cases `/2`, including `GoHome flags=0` on two local instances. | General gameplay `/2`, two physical PCs and public internet. |
| Transport three private `MemoryDB` resources between two processes without changing saves. | Universal atomic capture barrier; restoration of the entire native/managed graph; late entry keeping real action active. |
| Targeted builds and harnesses recorded for each stage; local extraction of ten Steam DLLs and mod/native builds verified on 27 November. The public clone contains the starting save and reviewed first-party binaries. | A full clean-clone installation followed by a real multiplayer game test on another machine; S3MM and the ASI loader must be obtained from pinned upstream releases. |
| UI and Buy/Build restrictions implemented. | Runtime coverage of every button, shortcut, and internal game path. |

## How to deliver a useful contribution

Define a hypothesis, cite the implementing files, run the smallest relevant test, and record **observation, build, environment, limitations, and regression checks**. Do not infer runtime success from IL, NRaas, or a harness. Commit source and focused tests, but no extracted EA DLL/IL, additional save, full log, credential, dump, or backup. The reviewed first-party binaries under `release/` and the single tracked starting save are the binary exceptions. If a test depends on other local `artifacts/`, explain how another owner of the game can produce them or mark the dependency as a reproduction blocker.

**First practical cycle:** check `git status --short`, prepare configuration and binaries through the setup guide, and run `New-Multiplayer-Session.cmd` only when playtesting is requested. Report `/2` observations. For research, start with the capture barrier and live-state restore order in `LIVE-STATE-RESUME.md` and [ENGINE-RESEARCH-GUIDE.md](ENGINE-RESEARCH-GUIDE.md). For EA App, start with `inventory-game-edition.js` and a comparison report without launching the current multiplayer.

**Loading asset cycle:** run `node .\scripts\create-loading-assets.js --help`. The `music` command accepts world-loading audio then theme audio; `image` accepts an image and optional game root; `text` reads ten captions from `loading-text.json` or another JSON file. Each run builds into a unique ignored directory and, when local configuration exists, selects that package for the next session. Test both loading phases before proposing a new release package. Do not copy packages into personal Mods; the launcher installs selected assets into each disposable profile.

The old `tools/install-v*` and `tools/deploy-bridge-v*` files were excluded from Git. Several `scripts/` studies are historical. Current entry points are `tools/start-network-server.js`, `tools/start-network-game.js`, `tools/start-two-games.js`, and their imports. Do not run historical scripts against a personal installation just because they exist.
