<!-- project-agility-rule -->
Permanent rule: act quickly, avoid overengineering, reuse what exists and validate in a focused way; deepen with REA/Ghidra only when necessary. See AGENTS.md at the project root and docs/NRAAS-REFERENCE.md.

# Multiplayer v34 — sync, inventories and travel

Adjustments from 11/01/2026. No instances of TS3/TS3W were opened, controlled, or attached to debuggers in this round. Validation was done with the extracted DLLs and IL, compilation and isolated test executables. This does not prove the operation of importers, effects and routes within the game.

## Changes

- `RandomGen`/`RandomUtil` decisions within multiplayer actions with proven origin are produced by the owner of the command and consumed in replicas with the same bits and sequence. The global seed does not change. Continuations can be associated by the synchronous queue insertion callback, in addition to GroupId and links.
- The event journal records derived types, scalar fields and interaction root, and compares source and replica counters. It serves the diagnosis; the mod does not trigger the EA event again, which would double rewards and effects.
- `Phone.CallChat` waits for the chosen recipient during execution and transmits a copy of the definition with that choice. Temporary handsets are not serialized as input parameters.
- Personal inventories use EA export/import to preserve the persisted state of objects, stacks, hidden items and nested containers. Stable identities remain valid after changing ownership or local ObjectId. The installation uses staging, verification, and rollback; does not create other families.
- Each command fixes the inventory review prior to execution. A snapshot after consumption does not go beyond the action that requires the item. Pins are released on admission, cancellation and error.
- `Terrain.GoHere` from 80 meters uses teleportation with `repoTeleport` at departure and arrival. `VisitLot` and `VisitCommunityLot` to another lot also use teleportation. The source chooses a routable point per FGL and the replicas receive the same plan. The original Run continues to complete the visit approach and behaviors; the planning of these actions does not reintroduce cars/taxis.
- Remote trips wait for the plan before entering the queue. Conclusion received before admission does not eliminate the sole execution of the action. Cancellation during preparation prevents `Run` by EA's public entry guard.
- Success lifecycle awaits pending random decisions. Cancel/fail does not wait for this queue and eliminates old start/complete messages.
- Native bridge includes binary fingerprint of files (size + FNV-1a64), used to check inventory packages in the shared source and after copying.

## Validation performed

| Verification | Result |
| --- | --- |
| `native/build_ring_bridge.cmd test` | Compiled bridge and native contracts passed; dialogs/closures use stubs |
| `tools/test-network-inventory.js` | 60 codec, transaction, rollback and revision barrier checks |
| `tools/check-inventory-reference-codec.js` | 30 checks with real EA types and production codec bodies |
| `tools/test-interaction-decisions.js` | 47 authority checks, RNG, picker, causality and journal |
| `tools/test-network-travel.js` | 83 travel class/production route checks |
| `tools/test-wire-lifecycle.js` | 35 scenarios, 98 lifecycle checks, transport and production callbacks |
| `tools/test-session-failure.js` | 77 checks, including failure of each new module and interruption of subsequent steps |
| `tools/test-event-relay.js`, `test-action-lifecycle.js`, `test-owner-sync-relay.js` | Fanout, Possession, Cancellation, Review, Replay, Reconnection, and 64-Bit Integrity Passed |
| `tools/test-player-state-monitor.js` | 29 regression scenarios passed |
| `tools/check-factory-state-codec.js`, `check-world-reference-codec.js` | 40 and 20 checks with EA types passed |
| `tools/validate-player-presentation.js`, `scripts/check-player-autonomy-policy.js` | Compilation and presentation/autonomy regressions passed |
| `tools/session-policy.test.js`, `session-save.test.js` | 4 policy scenarios and 1 isolated save copy scenario passed |

Compilation checks for new modules use references extracted from EA and the game's corlib. The package is `artifacts/TS3MultiplayerObservation-v34.package`, the interaction codec is `TS3IW4` and the event relay uses protocol `/7`. The package and the new bridge were installed, with the two profiles hashed. `tools/verify-v34-installation.js` confirmed the game closed and the PING of both relays; full targets and hashes are in `artifacts/v34-installation-verification.json`.

- Package SHA-256: `11f3b67439022865bfede849dc8c2d5f0f21854fa94d988429f5911de3265783`.
- SHA-256 bridge: `1d02425018b2c4e62354d7c029d24efe83190c39130045132dee44fead4b2e6d`.
- Backup before installation: `artifacts/player-spawn-backups/1793543186993-57928d9a-b1df-47d6-9d32-be22430cd500`.

The code was already all outside the Git index. A previous copy of the probe sources and integration tools has been preserved in `artifacts/v34-baseline-1793540341163`, allowing you to compare these changes without creating a commit or deleting previous changes.

## Coverage limits

There is no proof of universal compatibility yet. Static analysis found 5,444 RandomUtil/RandomGen calls and 194 System.Random hits. The general mechanism does not intercept `System.Random` specific to each class, native randomness of animations or tasks without a proven causal root. Late pickers beyond the telephone still need specific adaptation. The journal tracks events; does not transform all events in the world into a replicated state.

Inventory can only mirror the data that each object exports under the EA contract. The exchange is conservative: wait for registered Sims and involved objects to become idle. Long concurrent actions can delay snapshots and commands dependent on a new revision. Immutable packages and copies in Library are retained so as not to delete resources still being read; There is no ACK collection in this version.

Teleportation covers the main actor of the above types. Group travel companions and wrappers who choose the destination after starting require validation of their own. FGL, effects, and actual native import remain pending in-game testing.

IL details and evidence: [inventories](MULTIPLAYER-INVENTORY.md) and [decisions/events](INTERACTION-DECISIONS-V34.md).
