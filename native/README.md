<!-- project-agility-rule -->
Permanent rule: act quickly, avoid overengineering, reuse what exists and validate in a focused way; deepen with REA/Ghidra only when necessary. See AGENTS.md in the project root and docs/NRAAS-REFERENCE.md.

# Native network probe

Historical 28 October 2026 probe. The current game uses `native/ring_bridge.cpp` and the `/2` server described in [NETWORK-AND-SERVER.md](../docs/NETWORK-AND-SERVER.md); this probe is not an installation or multiplayer entry point.

This test loads an x86 library into The Sims 3 process and does a local TCP handshake. It doesn't synchronize the game, doesn't receive simulation commands and doesn't offer multiplayer yet.

The actual test on 10/28/2026 loaded `TS3NetworkProbe.asi` into `TS3W.exe`, PID 4920, and logged `HANDSHAKE_OK`. Windows confirmed that the process loaded both `wininet.dll` from the game folder and the probe.

To repeat the test, close the game first and, in the project folder, run:
```powershell
node .\native\test_game.js
```
The script opens a TCP server only at `127.0.0.1:47633`, installs the probe if it does not exist, starts `TS3W.exe` and waits up to 90 seconds. Does not replace an installed probe with different content. The game remains open. The DLL log is in `%TEMP%\TS3NetworkProbe.log`. Connection is made once at startup; the server needs to be open before the game starts.

To build again, run `.\native\build.cmd`. If the new build has a different hash than the installed copy, close the game and remove only the old probe before repeating the test; the script does not automatically overwrite this copy.

To test without opening the game, use `node .\native\test.js` to directly load the library into a test process or `node .\native\test_loader.js` to test an isolated copy of the existing loader. To remove the game probe, close the game and remove only `Game\Bin\TS3NetworkProbe.asi`; do not remove `wininet.dll` or the other files.

The current protocol is a proof exchange: `TS3NET/1 HELLO` and `TS3NET/1 WELCOME`, each terminated by a line break. There is no authentication, external connection, state serialization, or reconnection handling; Do not use this test as a public server.

## Observe simulator accountant candidate

With the game open, identify its PID with `Get-Process TS3W` and run `node .\native\inspect_simulator.js PID`. The program reads memory from another process without writing to it, identifies the object, and records five samples of a candidate counter field. In Sunset Valley, the value rose at normal speed, remained constant when paused and rose again when resumed. The observer does not send these samples over the network, and correspondence between instances has not yet been tested.

## Test counter transmission

With the game open, run `node .\native\test_telemetry.js PID`. The test starts a server at `127.0.0.1:47634`, a Node bridge and the external read observer; sends five samples with sequence and receives confirmation for each. The 64-bit value is transported as decimal text to avoid loss of precision in JavaScript. The helper process terminates after testing. Use `.\native\build_observer.cmd` to recompile only the observer, without rebuilding the DLL loaded in the game.

This demo sends data through an **external process**, not the installed DLL. It is limited to the PC itself and has no authentication or world synchronization. Do not expose this server to the network.

## Telemetry sent by the DLL within the game

Run `.\native\build_game_telemetry.cmd` and, with the game open, `node .\native\test_native_telemetry.js PID`. The test checks the hash of the executable on disk, starts the local receiver, loads the DLL into the game process and asks it to send five samples. The DLL checks the process path and bytes of the investigated functions before reading the counter; no internal game functions are called and no game data is written. Each message receives confirmation from the server.
In the Sunset Valley test, DLL sent `1201` five times with the game paused and `1324, 1354, 1384, 1414, 1444` at normal speed. The module remains loaded until you close the game; avoid repeating the test unnecessarily, as each load adds a reference. The hash comparison is made on the file on disk, and does not alone guarantee the identity of the image already mapped in the process. 64-bit reading does not guarantee atomicity. The server only serves loopback and has no authentication, reconnection, or world synchronization.

## Reconnection experiment

Run `.\native\build_persistent.cmd` and `node .\native\test_reconnect.js PID`. The test runs for approximately 12 seconds: starts the receiver at `127.0.0.1:47635`, injects an experimental DLL, closes the first connection after two samples and checks if the DLL connects and sends data again. The sequence restarts with each connection; the sample that is in transit during the fall may be lost. There is a lock to prevent two simultaneous workers on the same DLL. The loaded module remains in the process until the game closes, and repeated executions add references.

It is not a permanent service: it does not retain lost samples, it does not guarantee exactly once delivery, and it does not authenticate connections. It is limited to the local computer and reads the same tick candidate; does not synchronize state between games.

## Bridge between mod and DLL

`.\native\build_mod_bridge.cmd` compiles an x86 DLL with a limited FIFO queue of events; `node .\tools\test-mod-bridge.js` checks C# interface and queue behavior. `node .\tools\build-probe.js` compiles the probe mod with bridge calls. The mod tracks selection and interactions already exposed by the game and passes IDs to the DLL without performing network operations in the callback.

The interoperability test runs in an auxiliary process. ID values ​​and event semantics need to be validated on match and between clients before using them for synchronization.

Update: The bridge has a test local TCP consumer, checked with synthetic events by `node .\tools\test-mod-bridge-network.js`. The mod package and DLL have been installed and the game has recognized the package, but the bootstrap has not yet been committed and no real events have reached the DLL. The queue holds the event until ACK; after a fall there may be doubling. The connection is local and the worker lasts five seconds.
