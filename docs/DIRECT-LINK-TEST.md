# Direct link experiment

`tools/direct-link.js` is an isolated connectivity test. It opens a temporary HTTP page, not the multiplayer server or The Sims 3. The page requires a random URL path and reads no local files. The game stays closed.

Run from this repository on the Windows PC that would host:

```powershell
node .\tools\direct-link.js
```

The tool selects a free TCP port, tries a temporary Windows Firewall rule, discovers default gateways, and attempts PCP, NAT-PMP, then UPnP port mapping. It prints local/virtual-network URLs and, if a gateway reports a public IPv4 mapping, an **unverified** public URL. If direct mapping fails, it tries a temporary HTTPS tunnel through [localhost.run](https://localhost.run/docs), using Windows' existing SSH client without an account or installation. That fallback exposes only the test page, not the game. Use `--no-tunnel` to skip this external service.

Keep the command running. On an iPhone, turn Wi-Fi off, use 5G, and open the printed public link in Safari. The PC must print `Conexão externa recebida` before the link can be considered verified. A timeout or failed page means the candidate did not work; check the firewall, second router, carrier NAT, and mobile connection. Testing the public URL from the host's own Wi-Fi is not an external reachability test.

Press Ctrl+C to stop. The tool then requests deletion of the mapping and its temporary firewall rule. It requests a 20-minute gateway lease and renews an active lease while running; the gateway may grant a different lifetime. A firewall rule may remain after an abrupt process or PC shutdown; its unique name starts with `TheSims3Online-DirectLink-` and includes the process ID and port.

Options: `--port 50000` for a chosen local port, `--gateway 192.168.0.1` when automatic discovery misses the router, `--method pcp|pmp|upnp` to isolate one method, `--no-firewall` to skip the firewall rule, `--no-tunnel` to skip the third-party tunnel, and `--local-only` to test only the local page. Windows administrator permission is needed for the automatic firewall rule; otherwise the tool continues and Windows may ask to allow Node.js.

## Three-channel bridge experiment

`tools/direct-link-session.js` connects the existing multiplayer server through one temporary HTTPS link. The host keeps the HTTP, event and chat ports bound to `127.0.0.1`; the bridge carries HTTP and wraps the two raw TCP channels in WSS. The game-side protocol is unchanged. The lightweight graphical launcher in `release/TheSims3OnlineLauncher.exe` uses this same path for its Host and Play buttons. These commands remain available for diagnostics.

On the host PC, after multiplayer setup:

```powershell
node .\tools\direct-link-session.js host
```

Share the printed invitation only with the intended second player. Pasting it into a browser is denied with HTTP 403; there is no public page. On the other PC, check the link, then start the game:

```powershell
node .\tools\direct-link-session.js join "<invitation>"
node .\tools\direct-link-session.js join "<invitation>" --play
```

The host still starts their own game through the existing local client command. Keep the host command running. The temporary link expires when the tunnel closes and changes when restarted. The second player needs a prepared installation and a compatible game/mod build. `--play` opens the game and should only be used when you intend to play.

For the graphical path, open the launcher on both PCs. Host creates an Internet room and displays a private `TS3-...` code; the host clicks **Start Game** after sharing it. Play accepts that code and starts the other game. The launcher reconstructs the HTTPS invitation internally. The code contains the bridge's shared secret, so hiding `https://` is a presentation choice, not a security boundary. The host path assigns free local HTTP/event/chat ports and a new room identity, so occupied ports from another process do not block room creation. On startup, the launcher checks the installed game and exact Steam 1.67 SKU, offers to locate `TS3W.exe` if needed, and checks internet connectivity every 30 seconds. On first use, it calls the existing setup command. Keep the launcher open while playing: its running overlay clears when the game process exits and **End Game** requests a normal close of the recorded game process, then terminates that process after five seconds if it remains running. Closing two local game instances from this button was tested on 29 November 2026. The graphical path requests fullscreen in its disposable profile and passes `-SimWhileMinimized:true`; fullscreen focus behavior still needs in-game validation. The UI selects English, Brazilian Portuguese, or Spanish from the Windows language, with all UI text in `launcher/strings.txt`. It does not make the temporary tunnel a permanent service.

Host also offers **Local network** and **Virtual network**. Virtual network uses the user's existing VPN setup; the project does not download one. Enter the IPv4 address assigned to the host PC by Hamachi, Radmin, Tailscale or another compatible private network. The launcher rejects an address that is not assigned to this PC, binds the server to that address and produces a `TS3VPN-...` code. Friends on the same virtual network paste that complete code into Play. Local network similarly produces a `TS3LAN-...` code, with automatic private-LAN address selection. Both direct modes require the relevant network and Windows firewall to permit connections; they do not use the public tunnel or room directory. The manual-IP bind and join path passed a same-PC test on a private adapter; two physical PCs on a VPN remain untested.

The bridge accepts only documented room routes and an invitation secret, rejects ordinary browser requests, caps concurrent requests and channels, rejects oversized HTTP bodies, and limits event/chat traffic. The underlying server also checks player identity, ownership, file paths, artifact size and hashes. These controls stop unauthenticated access and some spam. They do not authenticate the original game binary: a participant who controls their client and has a valid token can fabricate game messages. The server checks several action rules, but cannot prove every action is safe to execute in EA's engine. It also accepts player state `.package` files, which another game imports. A correct hash only proves transfer integrity, not that the contents are safe. Do not invite untrusted strangers with this build. The free tunnel operator terminates HTTPS and can see traffic. A public release needs stricter action and package validation, denial-of-service review, and gameplay testing on two physical PCs.

A public room directory must not publish private codes. The experimental Cloudflare Worker in `cloudflare/room-directory.mjs` lists room metadata and issues short-lived room tickets. `tools/public-room-directory.js` obtains a ticket when a player clicks Join in the Rooms tab; the bridge verifies it and gives that guest a separate bridge credential. Host visibility is a separate button after room creation and can be revoked. The code has local tests but no deployed player directory. Ticket checks and the structural DBPF guard do not make untrusted `.package` resources or protocol-valid client commands safe; semantic validation, admission abuse review and two-PC tests remain before open public rooms.

The graphical client checks the server manifest against the bundled initial world and copies that local baseline; other network clients can still fetch the world from the server. `tools/test-public-transport.js` exercises join, one small world fixture, and real event/chat handshakes without opening the game or exposing the included save.

`node .\tools\test-two-games-public-link.js` starts two disposable game profiles on one PC, with the second client traversing the temporary public HTTPS/WSS tunnel. In the 2026-11-29 tests, an introduction completed and was finalized on both games; remote Chat cancellation propagated, and Gossip completed afterward on both. A later run loaded both games at Normal speed without manual unpause and completed another introduction. One transient tunnel reset during an artifact PUT recovered on retry. These tests establish this same-PC public route for those actions; they do not establish reliability over long sessions or gameplay between two physical PCs.

`node .\tools\test-launcher-host.js` occupies the three ports in the test configuration and places incompatible room state in its configured server directory, then tests the graphical launcher's host/join invitation contract with an isolated room and temporary tunnel. It closes both sides without starting TS3. The WebView2 launcher build and all three UI languages are checked by `node .\scripts\build-launcher.js`.
