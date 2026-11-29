# TheSims3Online

<p align="center"><img src="assets/launcher/icon.png" alt="TheSims3Online icon" width="180"></p>

> [!IMPORTANT]
> **This project has not been released.** It is at a very early stage, with many bugs and limitations. I have limited free time, so I decided to develop it in public and welcome help from anyone interested. ♥
>
> **Este projeto ainda não foi lançado.** Está em uma fase extremamente inicial, com muitos bugs e limitações. Infelizmente, não tenho muito tempo livre, então decidi tornar o desenvolvimento público para que pessoas interessadas possam ajudar. ♥

<p align="center">An experimental multiplayer project for The Sims 3. Players run independent game clients on Windows PCs and connect to a shared server. The server distributes the starting save, identifies players, and coordinates their actions. It can run on a player's PC or on a separate machine. The current room supports two players.</p>

## Gallery

<table>
  <tr><th colspan="2">Launcher in English</th></tr>
  <tr><td colspan="2" align="center"><a href="assets/screenshots/launcher-en.jpg"><img src="assets/screenshots/launcher-en.jpg" alt="TheSims3Online launcher in English" width="760"></a></td></tr>
  <tr><th>Player one</th><th>Player two</th></tr>
  <tr>
    <td align="center"><a href="assets/screenshots/game-player-one.jpg"><img src="assets/screenshots/game-player-one.jpg" alt="Player one with both Sims in the shared world" width="380"></a></td>
    <td align="center"><a href="assets/screenshots/game-player-two.jpg"><img src="assets/screenshots/game-player-two.jpg" alt="Player two with both Sims in the shared world" width="380"></a></td>
  </tr>
  <tr><th colspan="2">In-game chat</th></tr>
  <tr><td colspan="2" align="center"><a href="assets/screenshots/game-chat.jpg"><img src="assets/screenshots/game-chat.jpg" alt="In-game chat between two local players" width="500"></a></td></tr>
</table>

## Give this to your coding AI

Copy this message to your coding agent:

```text
git clone https://github.com/danielvergilio/TheSims3Online.git
Set-Location .\TheSims3Online

I want to contribute to TheSims3Online. Work on Windows with PowerShell.

Read AGENTS.md, AI-CONTRIBUTOR-GUIDE.md, SETUP-AND-BUILD.md, LAUNCHER.md, and BASELINE-SAVE.md first. Check git status --short and preserve my existing changes. The prepared Sunset Valley save is already in this clone. Locate my game installation; ask me for its path only if you cannot find it. Inventory the exact game edition before changing anything. If Git or Node.js is missing, help me install it from its official source; Node.js must provide built-in fetch and AbortSignal.timeout.

If my edition is supported, run node .\tools\setup-multiplayer.js --game "<the verified TS3W.exe path>". Use --server-url for a server on another PC, and configure its bind address on the server machine. This setup must verify the included save and release hashes, stage the mod package and first-party binaries, obtain the pinned ASI loader and S3MM release, install and verify the native components, and produce the server compatibility record. I authorize installing those verified components into my game installation after version and paths are confirmed. Do not launch the game until I ask for a real-game test; the mod package is placed in a disposable profile at launch.

If my edition is unsupported, a prerequisite is missing, or an existing file conflicts, stop at that specific blocker and tell me what is needed. Do not bypass compatibility checks, overwrite an unknown loader, or modify my original save. Report what you actually prepared and verified, then identify the next technical task.
```

## Play with the lightweight launcher

On each PC, open [`release/TheSims3OnlineLauncher.exe`](release/TheSims3OnlineLauncher.exe). This lightweight HTML/CSS and WebView2 launcher uses the artwork and icon shown here. It checks for a supported Steam 1.67 installation at startup, offers a file picker if discovery fails, and checks internet connectivity every 30 seconds. The first session prepares the installation. It follows the Windows language (English, Brazilian Portuguese, or Spanish); its text is editable in [`launcher/strings.txt`](launcher/strings.txt). It uses the shared Microsoft WebView2 Runtime on supported Windows 10/11 and installs Microsoft's Evergreen Runtime for the current user if missing. The existing Node.js tools still run the game and network session.

- **Play:** paste a private invitation code (or use **Paste**) and join. The button stays disabled until the code has valid syntax.
- **Host:** choose local Wi-Fi/LAN, an existing virtual network such as Hamachi, Radmin VPN or Tailscale, or Internet. For a virtual network, enter this PC's assigned VPN IPv4 address; the project does not install VPN software. Internet mode tries a temporary public HTTPS/WSS connection so a friend elsewhere can join. After the room is ready, copy its private code and click **Start Game**. Internet hosts can choose **Make room visible** after creation when the directory is configured.
- **Rooms:** a separate tab lists visible public rooms and offers **Join** when the Cloudflare directory is configured. That service is not deployed for players yet, so the tab currently reports unavailable.
- **Test with 2 windows:** the small debug button in the footer starts two game clients on this PC against an isolated local `/2` server. They use separate temporary profiles and the included world; the existing window helper places them side by side. The second instance starts about 20 seconds after the first. **End Game** closes both windows, with a five-second force fallback for a game process that ignores normal close.

The player name is shared across all tabs and limited to 2–24 Latin letters or digits with single spaces. The graphical launcher starts a disposable game profile in fullscreen with `-SimWhileMinimized:true`, then shows a game-running overlay with **End Game** until the process exits. The button requests a normal close and, after five seconds, terminates only the recorded game processes still running. This was verified with two local game instances; fullscreen focus behavior still needs a real-game check. Errors appear in a readable panel with **Copy Error**. Internet invitation codes conceal the HTTPS address in the interface but contain a private bridge credential; share them only with intended players. The public directory code and signed admission tickets are experimental and do not establish that untrusted game commands or imported packages are safe. Both players need their own supported game and the full project folder. See [launcher details](LAUNCHER.md) and [the direct-link guide](DIRECT-LINK-TEST.md).

## What happens when you join a session

- **You enter from a chosen save.** The server distributes a verified copy of its configured `.sims3` save to each player. The game loads that copy with `-worldFile`, skipping the main menu's save selection. Normal loading still takes place, and the original save is preserved.
- **Your personal content stays separate.** Each client gets a clean temporary Documents profile containing the multiplayer mod and controlled preferences. Personal mods, custom content, saves, and caches are not copied into the session.
- **Expansions are disabled for the session.** The native bridge makes the multiplayer game process see only base-game content. It does not uninstall packs or change their files. The mod verifies the actual base-game flags before continuing.
- **The neighborhood is reserved for players.** The mod removes non-player Sims from the running copy and suppresses systems that generate more NPCs, services, pets, and traffic. Empty households needed internally by the game may remain.
- **Session controls are restricted.** Buy and Build mode, public cheats, UI saving, Edit Town, and several menus are blocked. The session also controls game speed, autonomy, aging, story progression, and weather. Coverage of every internal game path still needs testing.
- **Players can chat in real time.** The in-game overlay displays messages and player presence through the session's chat relay, with supported speech bubbles above Sims.
- **Both loading screens use project artwork and music.** The included packages display TheSims3Online artwork and English captions. The current audio package assigns `Welcome to Your Adventure` to startup and `A Bright New Day` to shared-world loading. The [asset workshop](LOADING-ASSETS.md) lets contributors replace the image, captions, and tracks.

## Requirements

| Component | What you need |
| --- | --- |
| Game and PC | Your own Windows installation of The Sims 3. The current runtime supports the Steam `TS3W.exe` build `1.67.2.024037` (`Code:0.Steam-0.0.32`) with base-game content. Installed expansions are filtered inside the multiplayer process. EA App/1.69 and other editions need a tested port. |
| Project tools | Git to clone and update the repository; Node.js to run the launcher and server. The scripts use built-in `fetch` and `AbortSignal.timeout`; local validation used Node `v24.18.0`. There is no `npm install` step for the current launcher. |
| Game components | The first-party mod package, bridge, chat overlay, window tool, and interaction observer are included in [`release/`](release/README.md). The setup command downloads and verifies the pinned Win32 ASI loader and upstream S3MM release from their official sources, then installs the required native components. Neither third-party binary is committed here. |
| Starting world | The prepared [Sunset Valley save](BASELINE-SAVE.md) is included in Git and selected by the example configuration. The server sends a separate disposable copy to each client. You may choose another `.sims3` save with two free residential lots. |
| Connection | A reachable Node.js server and matching room, version, and component hashes for both clients. The default address `127.0.0.1` serves only the same PC. For another PC, configure `server.bind` and each client's `serverUrl`; allow the configured HTTP, event, and chat ports (defaults: `47649`, `47647`, `47648`). Use a trusted network or protected tunnel until event/chat transport encryption is implemented. |
| Initial setup | Windows PowerShell, permission to install native components beside `TS3W.exe` while the game is closed, and internet access for the pinned third-party downloads. Run `node .\tools\setup-multiplayer.js --game "C:\path\to\Game\Bin\TS3W.exe"` from the repository root. |
| Optional loading assets | To replace both loading tracks, both loading-screen backgrounds, or the English captions, use the [loading asset workshop](LOADING-ASSETS.md). Audio and non-PNG images need FFmpeg; package builds need s3pe/s3pi and the .NET Framework v4 compiler. The music encoder is downloaded and hash-checked by the script. |

To **rebuild from source**, you also need s3pe/s3pi, the Windows .NET Framework v4 C# compiler (`csc.exe`), and `ildasm.exe` for the S3MM IL check. Rebuilding the native bridge, overlay, and window tool requires Visual Studio 2022 C++ Build Tools with x86 support and CMake. These are contributor build tools; the included binaries make them unnecessary for initial player setup. REA and Ghidra are optional research tools. See [setup and build](SETUP-AND-BUILD.md).

The setup command creates [`multiplayer.config.json`](multiplayer.config.example.json) with the verified game path and the included save, stages the package, and checks installation before play. Use `--server-url`, `--room`, `--player-name`, and `--bind` when needed for separate PCs. [Start the server and one client per PC](NETWORK-AND-SERVER.md). `New-Multiplayer-Session.cmd` and `Start-TS3-Multiplayer.cmd` are shortcuts for testing **two clients on one PC** through the same network protocol.

After completing [setup](SETUP-AND-BUILD.md), start the server on its chosen machine and a client on each player's PC:

- On the server machine: `.\Start-Multiplayer-Server.cmd`
- On each player's PC: `.\Start-TS3-Online.cmd`

A dedicated server can run without The Sims 3 installed if it has a prepared copy of the baseline save and a compatibility manifest generated on a development machine. See [server setup](NETWORK-AND-SERVER.md).

## Current status

- The current protocol is `TS3-MULTIPLAYER/2`, with event relay `/10`. The server assigns identities, admits and orders actions, reserves resources, stores confirmed checkpoints, and coordinates reconnection. Each client still runs the EA engine.
- Specific `/2` cases passed in two processes on one PC, including `GoHome` with `flags=0` and a server decision. A separate two-process test carried one client through a temporary public HTTPS/WSS tunnel: introductions completed in both games, and a remote Chat cancellation followed by Gossip synchronized in both games. Two physical PCs, general gameplay, long sessions, and arbitrary in-progress recovery remain unvalidated.
- For a controlled internet experiment, [the direct-link session guide](DIRECT-LINK-TEST.md) explains the invitation used by the graphical launcher and its `host`/`join` commands. The public link rejects ordinary browser requests. This bridge should be shared only with a trusted player: a participant with valid credentials can still fabricate game messages or submit a package that another client imports. There is no general VPS or permanent room-code service yet.
- The initial save is an **immutable baseline**. Atomic live-world capture and late joining without interrupting live interactions are not implemented. A 16 November experiment transferred three resources from a private `MemoryDB` between processes without `SaveGame`; that establishes resource transport only. See [the research handoff](LIVE-STATE-RESUME.md) and [save research](SAVE-AND-RESUME.md).
- See [GitHub publication notes](GITHUB-PUBLICATION.md) for what the clone includes and excludes.

## Technical details of startup

1. The example `server.worldDirectory` points to the **included Sunset Valley baseline**. You may select another save with two free residential lots. Keep the chosen baseline unchanged during the session.
2. The server publishes a world manifest. Each client downloads and verifies the files by size and SHA-256, then creates its own `TS3MP-<sessionId>.sims3` copy in a temporary profile. The mod prepares Sims in that running copy.
3. The launcher passes `-worldFile:"TS3MP-<sessionId>.sims3"` to `TS3W.exe`, so the game loads the session save directly. The graphical path selects fullscreen in its temporary profile; command-line test paths continue to pass `-w`. Both pass `-disablestoryprogression`, `-SimWhileMinimized:true`, `-tutorial:off`, `-tutorialIntro:off`, `-enableLifeEvents:false`, and `-enableLifeEventSharing:false`. See [direct save startup evidence](DIRECT-SAVE-STARTUP.md) and `tools/game-startup.js`.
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
| `launcher/`, `release/TheSims3OnlineLauncher.exe`, `assets/launcher/` | HTML/CSS launcher in WebView2, prebuilt executable, and supplied artwork. |
| `scripts/`, other files in `tools/` and `native/` | Research tools and historical experiments. Old `install-v*` installers are excluded from Git. |
| `web-port/` | Separate browser experiment, excluded from Git; it does not run the game engine. |
| `artifacts/` | Generated references, logs, builds, diagnostics and local evidence. Ignored by Git except the exact [published baseline](BASELINE-SAVE.md) and its hash manifest. |

## How to contribute

Follow [setup and build](SETUP-AND-BUILD.md) to prepare game DLLs from your installation, build the mod, and connect clients to the server. Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [AI contributor guide](AI-CONTRIBUTOR-GUIDE.md). For REA/Ghidra research and other game editions, see the [engine research guide](ENGINE-RESEARCH-GUIDE.md). Historical `/1` or v35 results are not proof of the current `/2` protocol.

[Loading assets](LOADING-ASSETS.md) provides one command each to convert music, replace the artwork on both loading screens, and build new captions. It explains how the launcher selects the resulting packages. The default encoded music package is included; source MP3s and alternate builds remain local.

[Loading-screen text](LOADING-TEXT.md) is included as a small first-party package. The project captions appear during loading in English; the game chooses their display order. The artwork package is also included and places the project image behind the progress bars on both loading screens.

Do not upload additional saves, game DLLs or extracted IL, third-party packages, full user logs, or credentials in issues or pull requests. The [release directory](release/README.md) contains the first-party binaries; a full clean-clone multiplayer test on another machine is still needed. **The maintainer has chosen not to add a code license yet.** Ask the maintainer before reuse or redistribution beyond the platform's terms; see [GitHub's licensing guidance](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository).
