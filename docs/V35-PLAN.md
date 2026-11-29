<!-- project-agility-rule -->
Permanent rule: act quickly, avoid overengineering, reuse what exists and validate in a focused way; deepen with REA/Ghidra only when necessary. See AGENTS.md at the project root and docs/NRAAS-REFERENCE.md.

# Execution order — protection and multiplayer status

Working rule: agility without overengineering; direct solution, reuse of existing code and validation proportional to the change.

Game closed. Local current network; the user clarified that VPS will be configured in the future.

## Grouped orders

| Order | Front | Related requests | Initial situation / action |
| --- | --- | --- | --- |
| 1 | Reference and organization | Permanent rule, download/map NRaas, reference guide and memory | Register in AGENTS/documentation/memory; full local tree and analysis of relevant paths |
| 2 | Session Health | Ping, server unresponsive, connection broken | Heartbeat with response and deadline; reuse existing Windows/shutdown alert |
| 2 | Presence | Disconnected player must disappear and be destroyed; message to others | Reliable Exit Notification, Remove Sim/Family and Associated State, Prevent Recreate by Old Ad |
| 3 | UI Protection | Save, Save As, Main Menu, Edit City, and World-Swapping Options | Lock entry points before action |
| 3 | UI Protection | Cell phones/smartphones and dialogs/modals that pause | Remove/reject phone interactions and prevent modal UI during session |
| 3 | Controlled world | Random Events | Disable concrete producers without blocking manual multiplayer actions; register the limits |
| 3 | State of the Sims | Aging and needs at 100% | Confirm aging already deactivated; keep motifs and decay locked |
| 4 | Replicated status | Money | Mirror each player's unique family funds with defined authority |
| 4 | Replicated status | Relationships | Single authority for each relationship and update without replay cycles |
| 4 | Replicated status | Outfits | Review existing monitor; correct proven gaps |
| 4 | Action integrity | Failure/cancellation in any instance must stop in all | Review existing lifecycle and correct participant/replica cancellations |
| 5 | Visual identification | Permanent name above the Sim without colliding with chat | Same name as presence/chat; own region below the balloon |
| 5 | Visual identification | Native icons on the map | Player tags retained while logged in and removed upon exit |
| 6 | Delivery | Integration and validation | Compile against EA DLLs, focused testing, package/install with backup, without opening the game |

Fronts 2, 3 and 4 can advance in parallel after the reference map. Visual identification depends on the link between name, session and Sim. Final integration depends on the APIs on these fronts.

## Closing criteria

- Each request will have concrete result or limitation, without claiming universal support based on compilation alone.
- No test starts TS3/TS3W.
- The NRaas guide stores paths and reusable evidence; the external copy is not modified.

## Closing
Fronts integrated into v35, compiled and installed in both profiles, with hashes and relay checked and without opening the game. The results of each order, tests and coverage limits are in [V35-VALIDATION.md](V35-VALIDATION.md). The NRaas guide maps the entire tree and identifies the relevant sources read; does not declare a line-by-line audit of the entire repository.
