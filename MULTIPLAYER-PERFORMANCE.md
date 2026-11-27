<!-- project-agility-rule -->
Permanent rule: agility without overengineering, reuse what exists and validate in a focused way. Consult AGENTS.md and NRAAS-REFERENCE.md.

# Multiplayer performance

Round of 01/11/2026. The queue/interaction paths, inventory, recovery, simulation monitors, relays, network files and native logs were reviewed. Verification cadences, security guards and protocol were maintained. No games were opened in this round: the measurements below are from CLR fixtures, Node and real Windows files, with no conclusion about FPS or total time of a match.

## Changes applied

| Front | Change | Evidence before → after |
| --- | --- | --- |
| Interactions | `NetworkLifecycle.IsWireMemberPresent` queries Running/Transition and the live queue directly, without creating/deduplicating a list on each query. | 10 thousand queries/64 entries: running member, 640 thousand visits → 0; queued member, 20.8 million comparisons → 640 thousand. Queued case: 96.659 → 9.525 ms. |
| Inventory | Reuses `FieldInfo[]` metadata by type; continues reading current values ​​and collections with each check. Clear cache on shutdown. | 100 thousand queries, median of 3 rounds: 43.238 → 24.778 ms. |
| Recovery | Checks pending commit/timer before inspecting queues, postures and inventory when no checkpoint is due. | 10 thousand pumps with pending confirmation or hot timer: 20 thousand inspections → 0 in each case. Immediate readiness and guards before/after export preserved. |
| Network integrity | FNV-1a64 uses 32-bit arithmetic in the loop, maintaining exactly the UTF-16 code units of the protocol. | 2 Mi ASCII units: 9.502 → 5.915 ms; UTF-16: 10.161 → 5.697 ms. 2,033 parity checks. |
| Chat/presence | Encodes the broadcast once per message; reuses the label table and the PLAYER package as long as Sim/name are the same. | 20 thousand events/2 destinations: 60 thousand encodings → 20 thousand, same 40 thousand deliveries; 41.127 → 13.573 ms. |
| Native Logs | Opens the file once per drain of up to 64 entries and reuses the UTF-8 buffer. Each entry continues to be recorded and confirmed individually. | 1,920 messages per sample: 1,920 opens → 30; median of 3 samples, 198.471 → 10.005 ms. |
| Download the world | Asynchronous file reading, with new identity/token/room verification after waiting and SHA/size before delivery. | 12 PONGs arrived during an artificially withheld reading; pending reading does not block the heartbeat. Revoked credential and changed file were rejected. |

The times depend on the machine and the load. Operation counts and equivalence tests support the changes; Acceleration factors do not represent overall game performance.

Autonomy, presentation, map icons, Sims status and world cleaning have been revised. The frequencies of these monitors were not reduced, nor was changeable inventory/queue values ​​reused. Keepalive of imported native resources and transactional checks are still present. Historical tombstone scanning and native TCP reading are future candidates that require additional lifecycle changes; were left out of this round.

## Validation

- Server: 586 synchronization, recovery, coordination, integrity and bootstrap checks.
- Lifecycle: 187 existing and 15 new presence/equivalence checks.
- Inventory: guards 33, codec 60, readiness 16, digestion 8, divergences 19; recovery 37.
- Hash: 2,033 parities, including all 65,536 UTF-16 code units, surrogates, 20 wires and 7 real graphs.
- Logs: 13 order/UTF-8 checks, recorded prefix, retry, opening failure, counter wrap and empty ring.
- Responsive download: 16 checks with real HTTP/TCP and retained disk read.
- Bridge compiled with contract tests and 28 isolated profile checks. Native transport: 83 checks; 54 heartbeats during slow upload.
- Clean profiles: 12 real JOIN/download checks; recovery launcher: 35. Actual baseline: 5 files/26,275,311 bytes delivered separately to each client, 12 scans.
- Complete package recompiled against EA DLLs. No TS3 processes were started by these tests.

Receipts: `artifacts/performance-native-logs.json`, `wire-presence-performance.json`, `performance-wire-hash.json`, `performance-chat-broadcast.json`, `performance-inventory-reference.txt`, `performance-player-recovery-before.txt`, `performance-player-recovery.txt` and `network-baseline-verification.json`. Previous copies for review are in `artifacts/performance-before-20261101`.

Focused commands to repeat measurements:
```powershell
node .\tools\test-wire-presence-performance.js
node .\tools\test-inventory-commit-safety.js --benchmark
node .\tools\test-player-recovery.js --benchmark
node .\tools\bench-wire-hash.js
node .\tools\bench-chat-broadcast.js
node .\tools\test-native-log-performance.js
node .\tools\test-world-download-responsiveness.js
```
## Prepared files

- Package: `d3025189852617f75f135912b941ec286d195ddd6554194fba516bfbf88115dd`.
- Bridge: `79bfcd53ce8ab4c54b1386e16e21bbf90f5a8893829f8b6ad39ea13e7aa9fa85`.
- Overlay: `eaa6885fb73e26cd2ac399d23c11f77d9e4e5d58950ee864aa05cc2834797061`.

`artifacts/player-package-update.pending` prepares the installation for the next official start. Testing two instances on the same PC continues using separate servers, temporary profiles, and caches. As the package/bridge has changed since the previous room, the first validation of this build must use `New-Multiplayer-Session.cmd`; the handshake refuses to recover checkpoints from incompatible components. Actual synchronization on TS3 with /2 protocol, base-only policy and these optimizations remains pending in-game testing.
