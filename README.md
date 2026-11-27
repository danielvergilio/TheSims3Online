# TheSims3Online — multiplayer prototype for The Sims 3

## Start with one message to your AI agent

Copy the text below to your AI agent:

```text
Work on native Windows with PowerShell. Clone this repository and enter it:
git clone https://github.com/danielvergilio/TheSims3Online.git
Set-Location .\TheSims3Online

Read AGENTS.md and AI-CONTRIBUTOR-GUIDE.md first. Follow their reading order, including README.md, SETUP-AND-BUILD.md, LIVE-STATE-RESUME.md, and ENGINE-RESEARCH-GUIDE.md. Inspect the current code and explain what works, what remains unproven, which game edition can run today, how to prepare my edition, how to build the DLL and package, how to start two instances, and the next technical milestone. Run git status --short before editing. The clone does not contain artifacts/, EA game DLLs, or a save. Do not assume I own the Steam edition. For EA App or another edition, follow the documented inventory and porting path without bypassing compatibility checks. Do not start the game or change my game installation until I request a real-game test. When I assign a task, implement and validate it while preserving my changes.
```

**GitHub About text:** Experimental The Sims 3 multiplayer: two instances, a shared save baseline, a dedicated server, and engine synchronization research.

This is an experimental project for two **The Sims 3 Windows Steam 1.67** processes to share a session. It is under development; there is no complete installer or general synchronization guarantee. The repository contains the C# mod, native C++ bridge and chat overlay, Node.js server and launcher, research tools, and selected first-party binaries. Contributors provide their own game installation and save.

## Status on 11/27/2026

- The current protocol is `TS3-MULTIPLAYER/2`, with event relay `/10`. The server assigns identities, admits and orders actions, reserves resources, stores confirmed checkpoints, and coordinates reconnection. Each client still runs the EA engine.
- Specific `/2` cases passed in two processes on one PC, including `GoHome` with `flags=0` and a server decision. General gameplay, two physical PCs, public internet, and arbitrary in-progress recovery remain unvalidated.
- The initial save is an **immutable baseline**. Atomic live-world capture and late joining without interrupting live interactions are not implemented. A 16 November experiment transferred three resources from a private `MemoryDB` between processes without `SaveGame`; that establishes resource transport only. See [the research handoff](LIVE-STATE-RESUME.md) and [save research](SAVE-AND-RESUME.md).
- See [GitHub publication notes](GITHUB-PUBLICATION.md) for what the clone includes and excludes.

## What happens when you start a session

1. Set `server.worldDirectory` to a **specific `.sims3` save** with at least two free residential lots. Without it, the server searches the configured Documents saves folder, preferring `Sunset Valley.sims3`. The baseline is not included in Git and must remain unchanged during the session.
2. The server publishes a world manifest. Each client downloads and verifies the files by size and SHA-256, then creates its own `TS3MP-<sessionId>.sims3` copy in a temporary profile. The mod prepares Sims in that running copy.
3. The launcher passes `-worldFile:"TS3MP-<sessionId>.sims3"` to `TS3W.exe`, so the game loads the session save directly. It also passes `-w`, `-disablestoryprogression`, `-SimWhileMinimized:true`, `-tutorial:off`, `-tutorialIntro:off`, `-enableLifeEvents:false`, and `-enableLifeEventSharing:false`. See [direct save startup evidence](DIRECT-SAVE-STARTUP.md) and `tools/game-startup.js`.
4. Each game process gets clean temporary Documents under `%LOCALAPPDATA%/TS3Multiplayer/runtime/<UUID>/Documents`, containing only controlled preferences and the multiplayer package. Personal Mods, custom content, caches, and saves are not copied. Identity storage stays separate for reconnection. See [temporary profiles](TEMPORARY-PROFILES.md).
5. The native bridge filters expansion `ProductID` discovery **inside the multiplayer process**, leaving only the base game visible. It does not uninstall packs or change the Registry. Bootstrap requires the actual `GameUtils.GetProductFlags() == BaseGame`. Current runtime support is Steam `1.67.2.024037`, `Code:0.Steam-0.0.32`, base game only. EA App 1.69 needs a separate port and validation. See [game version policy](BASE-GAME-AND-VERSION.md).
6. Bootstrap reserves two free residential lots and creates or imports one Sim per player. The server controls admission and action order. Confirmed player state can be restored from a checkpoint; a complete interaction already in progress cannot yet be transferred to a new client.

### Restrictions during multiplayer

The mod fixes speed at Normal and applies the shared policy for autonomy, story progression, aging, weather, and other controls. `probe/SessionRestrictions.cs` disables **Buy and Build mode** buttons, lot flags, and testing cheats; it returns to Live mode if another path enters a restricted mode. The bridge consumes F2/F3 and Ctrl+Shift+C. `probe/SessionUiPolicy.cs` blocks saving through the UI, Edit Town, the options menu, and known modal dialogs. Coverage of every internal path still needs controlled testing. See [session policy](SESSION-POLICY.md).

The baseline save is never updated to represent the live session. The server holds player checkpoints, not a complete EA world snapshot. A crash can lose unconfirmed progress; the current late-join path cancels live actions. See [synchronization and recovery](SYNCHRONIZATION-AND-RECOVERY.md).

### Where the chat files go

The launcher installs the first-party `TS3ChatOverlay.asi` and `TS3RingBridge.asi` beside the game executable in `Game\Bin`. The overlay connects to the configured chat relay and renders chat, player names, and supported speech bubbles in the game. It writes `Game\Bin\TS3ChatOverlay.log`. An **ASI loader** is still required and is not distributed here. The mod `.package` goes into each temporary Documents profile, not `Game\Bin`. The [native release files](release/README.md) include the two ASIs and the window layout executable; the launcher verifies their hashes when installing.

## Code structure

| Path | Role |
| --- | --- |
| `probe/` | C# mod loaded by the game: bootstrap, interactions, inventory, state, policies and recovery. |
| `native/ring_bridge.cpp` | ASI bridge for transport, isolated profile, base game filter and shortcuts. |
| `native/chat_overlay/` | Overlay and chat in the game interface. |
| `tools/network-server.js`, `tools/event-relay.js` | Server and relay. |
| `tools/network-client.js`, `tools/network-launcher.js`, `tools/runtime-profile.js` | Baseline download, compatibility, installation, launch and clean profiles. |
| `tools/start-two-games.js`, `tools/start-network-game.js` | Current local pair and single-client entry points. |
| `scripts/`, other files in `tools/` and `native/` | Research tools and historical experiments. Old `install-v*` installers are excluded from Git. |
| `web-port/` | Separate browser experiment, excluded from Git; it does not run the game engine. |
| `artifacts/` | Generated, extracted references, saves, logs, builds, diagnostics and local evidence. Ignored by Git. |

## How to contribute

Follow [setup and build](SETUP-AND-BUILD.md) to prepare game DLLs from your installation, build the mod, and start two instances. Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [AI contributor guide](AI-CONTRIBUTOR-GUIDE.md). For REA/Ghidra research and other game editions, see the [engine research guide](ENGINE-RESEARCH-GUIDE.md). Historical `/1` or v35 results are not proof of the current `/2` protocol.

Do not upload saves, game DLLs or extracted IL, third-party packages, full user logs, or credentials in issues or pull requests. The [release directory](release/README.md) contains first-party native binaries and a mod package without NoIntro; the newly staged builds have not had a real-game test in this round. **The maintainer has chosen not to add a code license yet.** Ask the maintainer before reuse or redistribution beyond the platform's terms; see [GitHub's licensing guidance](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository).
