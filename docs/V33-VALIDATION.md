<!-- project-agility-rule -->
Permanent rule: act quickly, avoid overengineering, reuse what exists and validate in a focused way; deepen with REA/Ghidra only when necessary. See AGENTS.md at the project root and docs/NRAAS-REFERENCE.md.

# Validation v33

Package installed in both profiles: `6f3568a6a35bc02369ef45bc3380ebed4d93dafd40fb515534a2ba929be939dd`. Native bridge: `232af0fbe9a30b06241f3736086a4300865e87bd393a3c65b3308175cff9e14d`.

Execution session: [1793413355424-831d74ed-201b-431d-8287-1324e3b04831](../artifacts/player-sessions/1793413355424-831d74ed-201b-431d-8287-1324e3b04831/test.json). The original save remained preserved; both games used copies of Sunset Valley.

## Observed result

The two players were raised and selected, in separate families, with the effect of arriving in the common lot `650770286308919392`. The imported packages exactly match the exported ones.

The logs of both processes confirmed the TS3IW3 codec self-test, lot/land/phone references, Normal speed locked, autonomy and history disabled, aging disabled, purchase/building/cheats restrictions and world restricted to the two registered Sims. The monitor published status and visual policy recorded both players, without fatality during the conference.

## Changes

- The codec preserves local factory resources: stages, instance callbacks, routes, state machines, clothing and sound helpers. Parameters and choices remain in the payload.
- Batches use world and persistent LotId; terrain uses the local singleton. Personal phones use logical owner, type and uniqueness in the inventory.
- Cancellation follows linked groups and interactions. HigherPriorityNext is not treated as a cancel click. The completion of an object does not end a living continuation.
- The monitor sends position, direction, batch and clothing in three atomic frames, in sequence. Only the owner publishes; only replicas free of queue, route, transition and locks apply corrections. Old states are discarded.
- Random idles, facial controls, glances and spontaneous overlays are suppressed when the Sim is free. EA balloons are blocked; the necessary controls come back before the commands.
- Mod failures stop replication, log code/reason and request a Windows alert via independent IO channel. When confirming the alert, only the affected instance is terminated, without automatic saving.

## Automated verification

- factory: 40 real EA assertions
- world/phone references: 20 real EA assertions
- lifecycle/capture/replay/failure: 20 scenarios
- failure/pump/policy/UI loading: 35 scenarios
- idle state monitor: 29 scenarios
- presentation: production policy harness
- native: dedicated fatal mailbox, watchdog and file/log contracts with stubbed alert/exit
- relay: three-client commands, lifecycle, state frames and ownership

The suite compiles the production files and uses the actual types of the DLLs in structural tests. Monitor/policy scenarios use engine fixtures to exercise transitions and failures without manipulating the interface. The UI test extracts the actual registration methods: window still missing during loading does not fail and receives registration later. The Windows alert and shutdown path after confirmation was also observed in two instances, with confirmation in the native logs; this final session is the healthy loading conference.

## Current limits
Universal execution compatibility is not yet proven. The inventory examined 22,201 types of the three error-free DLLs, including 5,085 concrete interaction classes and 5,229 concrete definitions. There are still fields that require semantic treatment and choices made after the enqueue. For example, correcting the phone's identity does not, in itself, replicate the recipient's late choice in Phone.CallChat.

Monitor does not reconcile during actions. Cancellation covers GroupId and LinkedInteractionInstance; independent children created by AddNext without explicit linkage do not receive a speculative assignment. The TS3's neutral stance preserves your basic breathing. There is no universal interception of arbitrary animations from other mods.

[JSON receipt](../artifacts/v33-validation.json) · [Structural inventory](../artifacts/interaction-coverage-audit.json)
