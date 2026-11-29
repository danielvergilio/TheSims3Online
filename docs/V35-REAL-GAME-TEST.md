<!-- project-agility-rule -->
Permanent rule: agility without overengineering, direct solution and focused validation. Consult AGENTS.md and NRAAS-REFERENCE.md.

# Real test v35 — round result

Authorized by user on 11/01/2026. Two local instances in disposable copies of the save; no saving of the original.

## Faults found and fixes

1. Guest sent money snapshot before first D0 announcement. The relay correctly refused the owner not yet registered. Fixed in the publisher: owner-only frames only enter the FIFO after the local D0. Production body test passed 22 checks. Added explicit reason for rejection in the relay log.
2. Chat showed internal frame IDs and hid useful warnings. Fixed the filtering of technical snapshots; preserved messages, roster and presence.
3. An inventory import failed for Umbrella. Diagnosis confirmed the absence of the native object, not just delayed proxy. Fixed the life cycle of the original store created by HouseholdContents: it remains alive until the export/copy finishes. The fifth attempt applied Umbrella, Parasol and Laptop in both directions, including new generations. Waiting for proxy did not resolve the case and is not considered to be corrected.
4. Owner2/Finished stopped remote GoHere before reaching the destination. Success became a receipt; the replica completes naturally and only then releases locks. Fail3/cancel4 continue immediately, even after this receipt. Lifecycle testing has been expanded to 40 scenarios/142 checks.
5. Waiting for local planning RNG generated streams that the source did not produce. Local routing has been separated from shared RNG; two proven IdleManager animation selectors received the same separation.
6. BeachTowel executes different branches according to IsSelectable: owner manual returnsfalse in ShouldPutUpUmbrella/ShouldTurnOnStereo; replica of the other family falls into the NPC chance. A strict adapter replicates only these two proven manual results, without changing selection/families or generalizing to the entire posture.
7. The guest's B0 was sent, but the host wouldn't admit it while another Sim remained in towel pose. Inventory exchange security now applies to the owner/items involved; independent actions do not block all players. Locks include the current owner of targeted/selected items, including containers and items taken from the parent during Run.
8. Reading RNG metadata yielded between querying and inserting the stream into the Dictionary; another task could create the same key. Fixed requery and validation after IO, preserving existing values ​​and sequences.
9. The eighth test found `Attempting to yield in a non-yielding context` within the RNG synchronous hook. Fixed with TS3RNG2-SplitMix64: source and replica calculate equal sequences per session/root/actor/member/callpoint/index. There is no wait, network or file in the hook. The global function remains original outside proven contexts. Tests performed 2048 bit-identical results with Sleep/IO prohibited.

## Evidence already confirmed

- On the second attempt, host4380 imported the guest's Sim/inventory. Guest20896 imported the host Sim, but received fatal INVENTORY_SYNC when importing its inventory.
- Guest fatal: 12:01:20.012 local time. Host logged `player disconnected ... actor/description/household=disposed` at 12:01:20.766: about 754ms later. The later sweep remained `invariant=True` with one player. The chat showed the way out.
- The host continued publishing status until 12:03:59. There was no fatality from him in the logs from that period; the guest alert window was topmost and could appear over the host capture.
- Permanent name on the Sim and Windows failure alert were observed in the UI. The position relative to the chat bubble will still be tested with the message.

## Additional results confirmed

- Seventh attempt: GoHere Guest5038 and replicaHost5045 concluded at the same coordinates, without cancellation; then Host5046/Guest5039 and Guest5040/Host5047 as well. Completion differences of approximately 0.2–0.6s; the endings occurred via Run, without using the monitor to fake execution.
- SocialGuest5041 started A/B on both copies, but failed for the Dictionary race. Does not count as social completed.
- Actual relay crash: processNode21416 was terminated; host8416 registered `NATIVE_RELAY_TIMEOUT` at 12:36:28.944. AlertaWindows and its text/code were confirmed visually and by UIA. The button confirmation was outside the game window rectangle used by the controller; processes were explicitly killed to restart. Do not declare this closure as clickOK proven.
- Ctrl+S on the host did not open save or dialog; name remains visible with chat window hidden. Native player icon and hover with family/name were seen on the map. Do not generalize this to all shortcuts/icons or all two instances without corresponding testing.

## Pending scope

Social completed after fixes, manual cancellation in both directions, other mouse/shortcut locks, Sim chat, and manual disconnection from a healthy instance. Do not treat bootstrap or transport as full run validation.

## Ninth attempt — final validation and delivery

Session `artifacts/player-sessions/1793549721148-89a5097b-f991-4176-8f7d-816a624dc0f1`, host8324/guest24388. Both loaded TS3RNG2-SplitMix64. Package installed in both profiles: SHA-256 `542b9313d55f75471a86adee318fdf9af3ae5150c29d7c46044c48a586e8500a`.

- Social initiated by guest5038: A/B completed at origin13:17:33.713/.714 and replicas13:17:34.440/.451; same final positions and without cancellation.
- Social initiated by host5051: A/B completed at origin13:17:48.158/.169 and replicas13:17:48.201/.203; same positions and without cancellation.
- BeachTowel5053 completed both copies without RNG error; local positioning differed approximately 0.24m.
- Guest WaterFight5047 ran Wait/Throw/Catch and continues on both instances. Cancellation of the host participant at 13:19:00.751 reached the guest at 13:19:00.856 (105ms), with stop-group of 17 members and cleanup of both.
- VisitCommunityLot from host5069 teleported origin/replica to the same point and completed; guest5071's command did the same in reverse. Guest's CallOver5076 also completed A/B.
- Inventories were applied and there were no new fatalities in these flows. The user confirmed that it worked and asked the launcher to record; both instances were kept open. No additional manual disconnection was performed in this session to preserve the recording.
The above streams passed; This does not universally validate all possible interactions, UI choices, relationship states, CAS outfits, savings, or locks. Closing due to relay failure and removal after a fall were confirmed in previous attempts. Other shortcuts/buttons have not yet received a full controlled test sequence. The manual launcher is `Start-TS3-Multiplayer.cmd`, which opens the second game after 20s and uses session copies of the save.

## Later adjustment — flashing icons

Removed `RefreshTag` from each pump when the player tag already exists. The IL confirms that this call triggers `MapTagWin.Update`, which hides/rebuilds/shows the icon and rebinds it to the object. The position continues to be tracked natively by `WinAttachToObj`; the mod recreates the tag only when necessary.

Full EA compilation and launcher syntax passed. SHA-256 prepared package `a336cfc5a0d052f5a704de58c4f7dd5fc3f3ad53581ed191a2b0fac0cf9b362c`. Recording instances have been preserved; the launcher will install this package, with backup, on the next launch after closing the games. Visual validation of the fix depends on this reset.

## Tiled windows with maximize

The `native/window_layout.cpp` positioner now enables resizing borders and the Maximize button, and applies the layout only once per window. Further manual size/position changes are under the player's control. Native compilation passed; the previous helper was replaced without ending the games and the UIA confirmed the Maximize button is enabled in the current two windows. The start file remains `Start-TS3-Multiplayer.cmd`.

## Later failure — visit right after canceling fishing

When manually running host23744/guest24164, the guest log records FishHere5054 canceled at 13:42:53.003, cleanup at 13:42:57.144, and VisitCommunityLot5056 rejected at 13:42:57.337: `NETWORK_TRAVEL / travel actor is not free of another route/posture`. The guard was before the Run of the visit and did not identify which condition failed; there is no proof in the log of which stance/route remained active.

Fixed the preparation of the three covered displacement commands: `ChildUtils.SetPosturePrecondition(...Standing...)` before queue evaluation lets the engine complete the actual exit from the posture, including leaving the water. The guard continues to prevent teleportation during incompatible posture/route/vehicle; if it still blocks, it sends failure3 and to the group on all instances, without terminating the session. The log now discriminates posture, Standing, routing, routingParent, RunningInteraction and TransitionInteraction.

Isolated validation: 105 trip and 142 lifecycle checks passed; compilation against the EA DLLs passed. No games were opened or closed in this fix. The new package is prepared for automatic installation by the launcher after closing the instances; The fishing → cancel → visit batch scenario still requires real validation.
