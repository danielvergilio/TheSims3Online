<!-- project-agility-rule -->
Permanent rule: agility without overengineering, reuse what exists and validate in a focused way. Consult AGENTS.md and NRAAS-REFERENCE.md.

# Real test of the flow through the server — 11/01/2026

Test authorized by the user, with two real instances of TS3 on the same PC, exclusive caches and transfers via the HTTP/TCP server. Tested session `6f3541de-7e1e-4459-bf94-2fa358797073`; players1/2 in processes4628/15964. Package `ccafea066d7a6303463a79bcd538e05d5ca41cfa1110811a3883dde99e2cafdc`, bridge `5a2f87092912b34b9c83513d485d5f25a17cb9be84bfc064999ba047982e362b`, overlay `eaa6885fb73e26cd2ac399d23c11f77d9e4e5d58950ee864aa05cc2834797061`.

## Adjustment found in opening

The server correctly refused the second JOIN due to different content between the profiles. The main profile had `NoBuildSparkles.package` and `teste01.package`, absent in the secondary. The local launcher now adds missing content to the test profile, preserving the main one and rejecting conflicting files before copying. The second start confirmed the idempotent preparation. The isolated test of this preparation passed 8 checks.

## Confirmed results

| Scenario | Evidence |
| --- | --- |
| GoHere player2 → player1 | Root5038; origin committed commit15:06:45.396 before Run45.540; both naturally concluded in `(969.3359,60.5277,1207.2710)` |
| GoHere player1 → player2 | Root5046; commit15:07:13.915 before Run14.058; both concluded in `(965.6442,60.5277,1212.5120)` |
| Friendly introduction player1 → player2 | Root5047; SocialA/B completed at origin15:08:40.805/.818 and replicas41.163/.164, without cancellation |
| Conversation player2 → player1 | Root5046; SocialA/B completed in replicas15:09:48.399 and origin49.205/.206, without cancellation |
| Cancellation by author player1 | WaterFight5058 ran Wait/Throw/Catch on both copies; cancellation15:11:22.861 reached the other game22.975:114ms. Group of 10 members and subsequent continuations were closed |
| Cancellation by participant player1 of action created by player2 | WaterFight5070 ran Wait/Throw/Catch on both copies; cancellation15:13:36.795 reached author37.177:382ms. Group of 30 members and continuations closed until 39,588 |
| Abrupt disconnection of player1 | Command to terminate process4628 started at 15:15:25.5778666; another game removed Yes, description and family at 25,963: approximately 0.39s after the command. Tag disappeared and chat showed the exit |
| Survivor without a player host | Player2 remained healthy, with invariant 1player/1family/0NPC=True. New GoHere5104 received commit15:16:05.217, started05.358 and completed08.759 |

No FATAL in the tested session. 24 relationship commits were recorded, with both players acting as reporters chosen by the server. At the end of the collection there were 1472 artifacts on the server, totaling 1,034,082 bytes; native operations9/10 without errors. Fetch counts include cache hits and do not represent distinct HTTP downloads.

Frozen receipt, no credentials: `artifacts/network-runtime-6f3541de-7e1e-4459-bf94-2fa358797073.json`. The visual manifestation of the actions, the exit notice and the disappearance of the tag were observed by the UI; the logs confirm Run/cleanup, without just using position snapshots as proof of execution.

## Delivered status and limits
After the drop test, the survivor was terminated and a new clean pair was opened: processes21680/24196, session `d5ccebcc-84ad-459d-8714-4d1882d01caa`. The user confirmed that everything worked. The original saves have been preserved; The games use copies received from the server.

The test validates the above scenarios in two real processes with separate caches, on the same PC. It is not equivalent to testing on two physical machines, internet with latency/loss, all existing interactions, persistence after server restart or full simulation of the EA engine on the VPS. Events/chat continue to require transportation protection before public exposure.
