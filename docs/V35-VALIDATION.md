<!-- project-agility-rule -->
Permanent rule: act quickly, avoid overengineering, reuse what exists and validate in a focused way; deepen with REA/Ghidra only when necessary. See AGENTS.md at the project root and docs/NRAAS-REFERENCE.md.

# Multiplayer v35 — result and limits

Later update: user has authorized in-game testing. Bootstrap, inventory, lifecycle and RNG regressions were found and corrected; the ninth round confirmed social actions, displacements, trips and cancellations in two instances. The current result and the installed hash are in [V35-REAL-GAME-TEST.md](V35-REAL-GAME-TEST.md). The offline checks below describe the first delivery, prior to these actual tests.

Permanent rule: agility without overengineering, reuse of existing code and focused validation. Plan: [PLAN-V35.md](V35-PLAN.md). Reference: [NRAAS-REFERENCE.md](NRAAS-REFERENCE.md).

## Result per order

| Order | Implementation |
| --- | --- |
| Detect unresponsive server/connection | Heartbeat with nonce every 1s, response deadline of 3s; TCP open without response also fails. Reuses Windows alert and shutdown. The relay is local; VPS is for the future. |
| Remove disconnected player | Relay `/8` announces priority output, immediately upon socket closure or after 5s of silence. Replicas cancel involved groups and remove actor, description, and family. Retired slot does not reappear for old frames. There is no automatic Sim reconnection mid-session. |
| Warn others | Console/chat publishes the name followed by “was disconnected/left”; removes the name from the visual list. |
| Save/main menu/Edit City | `UIDisableSave` blocks the EA task before IO. Puck button, option inputs, option dropdown and Edit City are disabled. Native overlay consumes Ctrl+S, Ctrl+Shift+S, F5 and ESC, in addition to previous cheat/buy/build shortcuts. ESC still reaches the chat to release focus. |
| Cell phones/smartphones | Interactions from the Phone/PhoneCell/PhoneSmart families and IPhoneCell targets are rejected at capture, before Run, and at replica. Existing phones receive deactivation token; are not destroyed, as their IDs belong to the inventory mirror. Call service is terminated. |
| Outfits | Existing A0/A1/A2 Monitor already streams category and index and reconciles when Sim is idle. It was not replaced. New CAS content or editing an outfit's data is not covered. |
| Random Events | Maintains previous dead world/services/autonomy/story progression. Adds random call blocking, spontaneous opportunities, and meteor alarms/chances. The previous journal remains diagnostic; it is not a universal veto of events. |
| Aging | Already disabled globally; enforced by `SimDescription.AgingEnabled=false` for all players on every pump. |
| Money | Frame B2 with balance/revision, published only by the Sim owner/family and authenticated in the relay. Replica uses EA absolute setter without re-issuing the money event. |
| Interaction protector | Actual failure or cancellation of a public replica publishes failure3 and cancels the group on all copies, including after an early success2. `HigherPriorityNext` continuations and `Finished` cleanup do not cause false cancellation. Structural failure of the mod maintains the previous secure closure. |
| Name above Sim | Separate projection per player on the bridge, name received from the chat roster and drawn below the anchor point; chat bubble grows upward. Name remains visible even with the chat window hidden. Before the roster, use “Player N”. |
| Icons on the map | Own `MapTag` EA per player, AlwaysShow and native filters; accompanies replacement of manager/actor and disappears after destruction. It doesn't change families or make another player controllable. |
| Dialogs/modals | Flag EA `EnableModalDialogs=false` prevents Show that consults it before creating the UI/pause. Known active modes are cancelled; PopupMenu has its own locks because it does not consult this flag. Fatal Windows alert remains available. |
| Needs | Real needs at maximum with decay turned off; avoids maximizing domestic commodities whose healthy range is another. State reapplied on each pump and previous decay restored on teardown. |
| Relationships | Host publishes LTR and scalar fields of the relationship between players by authenticated B3. Replicas A/B remap and update UI without repeating ChangeState/SetLiking effects. |

## Validation

The game has not been opened, attached, or controlled. Compilation uses the actual extracted DLLs and corlib from TS3. Tests run production sources with fixtures or EA flavors without running native game APIs.

- Native bridge: previous contracts, responsive heartbeat/incorrect nonce/unresponsive TCP and fatal treatment. Loopback test proves that the relay already receives EOF before the Windows alert waits for confirmation, including in a managed failure with a healthy connection.
- Relay: fanout/possession/revisions, immediate and silent exits, priority without breaking DELACK in flight, B2/B3 cache, forged control frame and respawn prevention.
- UI/events: 27 checks of real modules.
- State of the Sims: 24 checks for schema, authority, reviews and relationship orientation, plus 30 for the reference codec.
- Lifecycle/callbacks/capture: 38 scenarios, 113 checks.
- Handler/pump/failure policy: 99 checks, including interruption when failing each new module.
- Chat: names, initial roster and for late connections, UTF-8, presence and balloons.
- Overlay: native compilation; Visual position within a real session was not checked in this round.

Package `artifacts/TS3MultiplayerObservation-v35.package`; bridge and overlay must have the same version in both profiles. The installer preserves backups and checks hashes. The final check is in `artifacts/v35-installation-verification.json`.

Installation completed and checked on both profiles; PING confirmed relay `/8` and chat `/1`, with the game closed. Package SHA-256: `061bf780dde883cc58a99e330f78c6a07429490a778e78b666bef7860ed2395d`. Previous backup: `artifacts/player-spawn-backups/1793544594954-5d8e9045-969b-41bc-8ed2-4d2207b484e4`.

## Concrete limits

- There is still no universal veto for every random EA event, Store or external mods. You cannot cancel all alarms/EventTracker indiscriminately: the multiplayer actions themselves depend on them. Additional producers require identifying the point before the effect.
- Modals built directly by classes/custom mods that do not consult the flag and do not expose one of the known dialogs still need adaptation. The flag does not prove universal absence of pause.
- Money and relations are applied in idleness to avoid doubling debt or changing an action during its Run. Long actions can postpone convergence.
- Relations synchronize LTR and scalars; STC, genealogy, partner, trait knowledge and external references are not mirrored by this snapshot.
- Native removal of Sim/family, importers, icons and graphical projection can only be confirmed in an actual game test, which has been expressly excluded from this round.
- The network remains local and the session packages are in the computer's shared directory. Heartbeat does not transform the project into a multi-PC/VPS solution.
