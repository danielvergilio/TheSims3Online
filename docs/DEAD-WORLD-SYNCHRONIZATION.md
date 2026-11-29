<!-- project-agility-rule -->
Permanent rule: act quickly, avoid overengineering, reuse what exists and validate in a focused way; deepen with REA/Ghidra only when necessary. See AGENTS.md at the project root and docs/NRAAS-REFERENCE.md.

# Synchronization and world without NPCs — v33

Historical v33 record. Its shared-folder transport and `/6` relay are not the current architecture. For the active `/2` server and `/10` relay, use [NETWORK-AND-SERVER.md](NETWORK-AND-SERVER.md) and [SYNCHRONIZATION-AND-RECOVERY.md](SYNCHRONIZATION-AND-RECOVERY.md).

v33 maintains a central relay and receives actions from any registered player, distributing each command to other connected players. The game host remains unique; connecting first does not give exclusivity to send actions. Each player controls their own Sim, in an individual household, and remote selection does not switch the active household from another window. Everyone arrives on the same lot, maintaining families and individual residences. The current launcher opens two local players; relay tests exercise three clients.

## In-game commands and application

The event relay responds `TS3-EVENT-RELAY/6` to `PING`. The native bridge receives and sends events in both directions; the mod applies them to serialized simulator tasks, scheduled by the interface and by a contingency alarm. The application no longer relies solely on a one-minute game alarm. A Sim's owner publishes their commands and positions; the relay delivers it to other clients, without echo to the sender. ACK of the transport confirms receipt, while the `rich command applied` and `rich command rejected` logs record the result of the application.

The command uses a versioned ASCII payload (`TS3IW3`) in `actions/<logical-sim>-<interaction-id>.wire`, inside the session's shared folder. The advertisement in the relay identifies the payload and its 64-bit FNV-1a checksum, checked before application. [InteractionWireCodec.cs](../probe/InteractionWireCodec.cs) preserves definition and fingerprint, priority, flags, target, click hit, destination, chosen objects and interaction fields supported by the codec. CLR types, EA structs, and eligible passive classes are reconstructed from the installed metadata; Sim references, descriptions, objects, and relationships are mapped to local instances. The typed graph preserves shared references and cycles. Limits include 1 MiB per payload, depth 12, 4,096 elements per collection, and 32,768 nodes; Unsupported types, fields, or values ​​generate an explicit reason in the log.

Only the original command marked `UserDirected` crosses the network. `SocialInteractionB` and engine-generated continuations are filtered on capture and reception, as each instance produces its counterpart when executing the original action. This avoids treating a conversation's secondary response as another player command. The application compares the definition with the captured data and records resolution or queuing failures; There is no guarantee of universal compatibility with every interaction, expansion or mod without specific testing.

## Local state of execution and cancellation
The TS3IW3 schema distinguishes player choice data from resources created by the TS3 factory. The full definition, SelectedObjects, bait, target, hit and other supported values ​​remain in command. Stage, instance delegates, routes, state machines, postures, effects and other execution resources remain belonging to the local factory; Copying these resources overwrote local steps and even prevented the capture of fishing and classes in rabbit holes. The filter is by field type and applies to the interaction hierarchy; there is no exclusive list of these two actions. An alias of the main definition, such as mDef, preserves the reconstructed value locally. Distinct definition references still require explicit support, without silently discarding choices.

The lifecycle tracks the local group and members linked by LinkedInteractionInstance. Completion of a member does not terminate the command while there are continuations queued, running, or in transition. QueueChanged identifies the click by the UserCanceled flag, without confusing HigherPriorityNext with player cancellation. The receiver for proven group members and maintains the record for late descendants. The /6 relay allows explicit cancellation to prevail over an already published conclusion. The owner's completion also ends the remaining playback of that group with Finished, without producing a new user cancellation.

During a manual action, position snapshots do not replace executing the interaction with position jumps. An unsupported capture is recorded as a rejection in the log and tracks local termination. This protection avoids masking a compatibility failure as reproduced motion.

## World and common settings

[PlayerStateMonitor.cs](../probe/PlayerStateMonitor.cs) checks position, direction, lot and clothing when the Sim is free. The owner publishes three frames A0/A1/A2 with the same sequence; the replica applies only the full envelope. Queues, execution, transition, route, vehicles and active groups block corrections. New actions and TTL invalidate old envelopes. Clothing category and index must exist in the local package, and the switch uses SwitchToOutfitWithoutSpin. The publication is periodic every 20 pumps; There is no promise of fixed wall time under any game load.

[PlayerPresentationPolicy.cs](../probe/PlayerPresentationPolicy.cs) blocks EA balloons and suppresses single/facial idles, glances, and spontaneous overlays when players are free. Necessary controls are restored before commands/routes and released on termination. The neutral breathing of the EA posture is preserved; politics does not freeze the actor or destroy its state machine. Mod chat text remains available.

References to lots use world and persistent LotId; terrain uses the local singleton. A personal telephone uses the logical owner and concrete type, requiring uniqueness in the inventory. Temporary IDs of these objects are not assumed to be the same across processes. An absent object cannot be resolved just by proximity.

Actual mod failures trigger [SessionFailure.cs](../probe/SessionFailure.cs): reason log, replication stop, Windows alert, and instance termination after confirmation. The scene window still missing during loading is a normal wait: the simulator continues and repeats the UI inscription when it exists. Fatal notification uses a native channel independent of file IO.
[DeadWorld.cs](../probe/DeadWorld.cs) only keeps the descriptions present in the player record. Babies, pets or NPCs that appear later do not inherit permission because they are in the same family. The sweep removes unauthorized descriptions and actors in batches, terminates services and roles, cancels pet sources, NPC parties, aliens, holidays and generated traffic, and rescans the world. Empty special families can remain as technical structures referenced by the engine, without inhabitants; the logs separate them from player families and unauthorized families. `Situation.Exit()` is not applied indiscriminately, as situations also support players' social interactions.

Preflight and [SessionPolicy.cs](../probe/SessionPolicy.cs) apply the same gameplay values: Sims and pets autonomy in `OffForAllSims`, EA story disabled, aging disabled, pet/celebrity population disabled, rain/snow/hail/fog off, summer only and fixed new moon, phase 4, no automatic lunar cycle. `SimWhileMinimized=1` and the native argument `-SimWhileMinimized:true` keep the simulation running in the background. [SessionClock.cs](../probe/SessionClock.cs) locks the Normal speed and prevents changes to the player's controls, respecting transient engine blocks during loading or dialogues. This lock does not realign all of the TS3's internal clocks and alarms.

[SessionRestrictions.cs](../probe/SessionRestrictions.cs) disables building/buying in the HUD and lots, testing cheats and MovieMaker cheats, reapplies the policy after option changes, and cancels a residual console opening. The native layer also consumes F2/F3 and Ctrl+Shift+C before they reach the engine. Internal commands used by the mod remain available for the game flow itself. These controls do not demonstrate complete determinism of all engine systems nor overall synchronization of building, walls, and floors.

## Save preservation and operation

[launcher](../tools/start-two-games.js) preflights both profiles, with unique backups of `Options.ini` before changes and later validation. By default, [session-save.js](../tools/session-save.js) clones the same base save for each profile, generates a session name and writes `save-manifest.json`; the original save is preserved. The world is cleared on running copies and the mod does not auto-save. The [installer](../tools/install-player-spawn.js) requires closed games, preserves previous package/cache/bridge/overlay and checks the hashes of the copies. The shortcut remains [Start-TS3-Multiplayer.cmd](../Start-TS3-Multiplayer.cmd).

With the games closed, from the project root:
```powershell
.\native\build_ring_bridge.cmd test
.\native\build_chat_overlay.cmd
node .\tools\build-player-spawn-package.js
node .\tools\install-player-spawn.js
node .\tools\session-policy.test.js
node .\tools\session-save.test.js
node .\tools\game-startup.test.js
node .\tools\test-event-relay.js
node .\tools\test-chat-relay.js
node .\tools\check-interaction-wire-codec.js
node .\tools\check-factory-state-codec.js
node .\tools\test-action-lifecycle.js
node .\tools\test-wire-lifecycle.js
node .\tools\test-session-failure.js
node .\tools\test-player-state-monitor.js
node .\tools\validate-player-presentation.js
node .\tools\check-world-reference-codec.js
node .\scripts\test-player-spawn.js --pair
```
## Validation history v31

The receipt and limits of the current version are in [V33-VALIDATION.md](V33-VALIDATION.md), generated after checking the installed session. The text below preserves the initial evidence of v31.

In the first real test of v31, on 10/30/2026, the session [1793408336261-842f9a92-4c41-4dd1-9b90-f102f7eb2e3a](../artifacts/player-sessions/1793408336261-842f9a92-4c41-4dd1-9b90-f102f7eb2e3a/test.json) registered two players, no rogue Sims/descriptions, 25 services disconnected, and `invariant=True` in both instances. The logs also confirmed autonomy, history, aging, climate/moon phase and Normal speed locked. Codec self-test passed for primitives, floats, Unicode, EA structs, typed collections, shared references, cycles, and passive class allocation. `SocialInteractionA` and `GoHere` originated on the host were applied to the guest. This test exposed an attempt to replicate social counterpart B; the original command filtering is being corrected and verified. **The final bidirectional validation is still pending registration:** this first test does not alone prove the application of all guest actions on the host.

Receipt of final validation: **pending**. It must identify the installed session/version, record command and application in both directions, cancellations, absence of echo and sweep counters after interactions. Operational logs: `TS3MultiplayerObservation.log` in each profile, `relay.log` in the test session, and `%TEMP%/TS3RingBridge-<PID>.log`. See also [PLAYER-SPAWN.md](PLAYER-SPAWN.md) and [SESSION-POLICY.md](SESSION-POLICY.md).
