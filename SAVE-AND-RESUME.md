# Save EA and resume interactions

Investigation of 03/11/2026 with REA, NRaas, local IL, Ghidra and evidence in the real game. Scope: discover how to transfer execution in progress without updating the save. Managed contexts (including suspended in the gate inserted in the real EA method) and an unplanned native route were transferred between processes. Late entry with continued Sims/real interactions has not yet been implemented.

Explicit user restriction: the save is a dead base and will never be saved during the session. The server must provide the live state for late entry. The EA save/load mechanism and search reference; generating or transferring new saves is not the desired architecture.

## Conclusion

TS3 has persistence of the task execution context. The load can resume a task at the saved point, with its native frames, values, references and persistable waits. This explains the continuity of ongoing interactions. It is not necessary to assume that every interaction must end or be canceled to generate a snapshot: multiplayer's previous proposal to require this for all actions was premature.

There is no universal guarantee of restoration: the implementation contains serialization failures, method/reference verification and reset paths. Validation should cover these generic contracts and their failure cases, without relying on a manual list of interaction names. Every interaction remains subject to interception and decision by the server.

## Evidence and identity

- ScriptCore.dll SHA-256 `d819df03e3e6d28c5c79334f7a69d92cef80fe6a98411d1f98f21b6169677f68`, MVID `3af857ee-565f-4f38-9ede-12b34a086c39`.
- REA LoadSaveManager/Simulator: `ev_8fef74ce0cc6578783c969b62914cf8211c28e6d69540b25f6c05da628c49324`.
- REA SavedTaskContext/TaskStateCollection/TaskControl/NativeYieldingCall: `ev_76f39675a9576d1d0e5264c25530fedee689938954e9371c2511deed59f99207`. CIL and calls examined, without executing assembly.
- Sims3GameplaySystems.dll SHA-256 `1e323c53399b18cc1fadb1b4a737534904f5eefd97c4b75cdff31dbfe8bb9ac5`. REA `ev_0bc891996d95e8c4731546f10387507197e61a6066bdf65c1f2d2b7cf63ca559` committed types but exceeded the 64 MiB representation limit before members. The conclusion about InteractionQueue comes from the existing local IL, not from a complete decoding of that assembly by REA in this round.
- Reproducible snip: `node .\tools\inspect-save-resume-il.js`. Files and selected evidence in `artifacts/save-resume-investigation/`. JSON is an identified clipping, not a complete REA bundle.

## What is recorded

`LoadSaveManager.SaveObjectStack` registers the task in `TaskStateCollection`. `EndSaveObjects` adds this collection to `PersistWriter` before finishing writing the group of objects.

`TaskStateCollection.WriteTask` calls `TaskControl.GetTaskContext` and writes:

- wait on ticks and yield callback;
- native wait object, if `CanBeSaved` allows, through `SaveNativeYieldObject`;
- identification of the suspended method and the methods of each frame;
- `mIPOffset` (execution point), stack offsets, arguments and return;
- `this` object, values/references of the frame fields and evaluation stack.

References are not simply memory addresses copied between processes. The writing uses the persistence system, method references and stack representations; reading resolves these elements again. The methods table includes checksums.
Sources: `managed-flow-ScriptCore-all.il:1189` (WriteTask), `:51299` (SaveObjectStack), `:51370` (EndSaveObjects). The full paths are under `artifacts/autoload-managed/`.

## What happens in the load

Important precision found in the full flow: restoring the interaction does not mean reproducing literally every native transient state. RoutingComponent.PostWorldLoad calls ForceRouteReplan(true), which recalculates the route from the restored position before rearming FollowRouteAction.OnLoad. The desired contract is to preserve the logical progress of the interaction and execute the necessary fixups; do not cancel/recreate the entire interaction due to late entry. Detailed static evidence in `artifacts/save-resume-investigation/native-yield/ROUTE-RESUME.md`.

1. `LoadSaveManager.BeginLoadObjects` loads the graph managed with `PersistReader.Load` and gets the `TaskStateCollection` restored.
2. `TaskStateCollection.Read` resolves methods and compares checksums. `ReadTask` reconstructs native frames, values, references and waits for `LoadNativeYieldObject`.
3. `LoadObjectStack` associates the loaded context with the object's `ScriptProxy`.
4. `RestoreObjectStack` calls `SavedTaskContext.Restore`. This resolves stack references and calls `TaskControl.SetTaskContext`, followed by restoring frame values ​​and references.
5. There is also the deferred path `ScriptProxy.RestoreSavedTaskContext` -> `LoadSaveManager.RequestTaskRestore` -> `LoadSaveManagerTask.Simulate` -> `SavedTaskContext.Restore`.
6. `InteractionQueue.OnLoadFixup` traverses both the queue and `mRunningInteractions`, removes invalid entries, preserves the order of valid entries and calls `OnLoadFixup` on the interactions. Failures may mark the actor for reset.

ScriptCore IL sources: `:481`, `:689`, `:57`, `:50809`, `:50881`, `:50929`, `:7387`, `:7428`, `:51524`. GameplaySystems IL: `:1965069`; `InteractionInstance.OnLoadFixup` at `:8937` forwards to InteractionObjectPair.

`TaskControl_GetTaskContext`, `TaskControl_SetTaskContext`, `TaskControl_SaveNativeYieldObject` and `TaskControl_LoadNativeYieldObject` are native borders declared for `Sims3Common.dll`, but the icall records and implementations of this build are in TS3W.exe itself. The table at 0x108c608 links Get/Set to 0xd83dd0/0xd84360. REA confirmed strings, references and bytes; Targeted Ghidra completed the disassembly of the functions that the automatic analysis did not define. Artifacts: `rea-native-bundle.json`, `native-task-candidates.json` and `native-targeted/`. Pseudocode has call convention and flow limitations; also use the `.asm` instructions.

## Consequence for multiplayer

The user-defined direction is to capture and restore live state via server protocol, keeping the initial save immutable. The previous suggestion to generate an updated save has been removed. The EA engine identifies the necessary data: object graph, queues, task contexts, references and native waits, associated with a server revision. Copying only families or interaction queues does not reproduce this mechanism.
There are two distinct synchronizations to preserve: the EA world instant and the MP protocol state. `NetworkLifecycle.ResetWireLifecycle` clears share and member maps; `InteractionDecisionSync` clears decision logs. Therefore, loading just the EA save is not enough to relink a restored task to its commit, author, reserved resources and decisions already consumed. These links need to be persisted/restored with the snapshot, before resuming tasks.

A restored task can continue within `RunInteractionWithoutCleanup`, without going through the method entry again. Therefore, the entry hook is not, alone, a restoration barrier; bootstrap needs to keep the simulation suspended until it validates and reconnects the loaded actions. This is a consequence of the observed mechanism, not yet tested with our hook.

The current server cancels actions in `stopLiveActionsForJoin` and distributes a fixed baseline. The entry must receive a snapshot of the live state confirmed by the server and reach the current revision before executing. This snapshot is a network state; It's not a new save. The capture must produce a consistent instant without indiscriminately canceling interactions. During new client preparation, subsequent changes need to be ordered and incorporated. Replay of commands alone has not been demonstrated sufficient.

A process's pointers and handles cannot be sent as portable identities. The memory-managed path was validated between processes, with reference remapping. The native part continues to require graph transport and handle reconstruction. The Node server does not have the EA engine: capturing contexts requires cooperation from a game instance, while the server validates authorship/review, preserves the confirmed state and coordinates its delivery.

## Tests carried out without saving the world

The tests used the official /2 launcher, isolated server and disposable profiles. They didn't call SaveGame. The diagnostic components were removed after each test; Normal components have been preserved or updated by the fix documented below.

1. **Resumption within the process:** capture of suspended task in 345 bytes and restoration in another task; location 137 continued to 160, with one entry on each task. Log `runtime/1793744498621/s3mm-first-attempt.log:529-535`. The first controller repeated after success; the next version fixed its lifecycle with explicit destruction, following NRaas Common.FunctionTask.
2. **Inter-process resumption:** export process 20224 captured task `25018156231872416` and was terminated. New process 19700 received the bytes and restored in task `42136650609144570`: `local=160 sourceEntries=0 targetEntries=1 fieldSource=False passed=True`. The source task was not created on the target; your method did not restart. Logs `runtime/1793744919819/s3mm.log:529-535` and `runtime/1793745070940/s3mm.log:550-569`. The suspended method has identical IL in both modes. The experimental transport was hex in the log, not the MP protocol.
3. **Save integrity:** `save-integrity.json` in both directories records SHA-256 per file before/after; `baselineUnchanged=true` and `copyUnchanged=true` in both.
4. **Identity collision in hooks:** in the same second instance, a baked type hook kept hook and original body suspended on the stack. The capture showed two different handles for the same token/method `SuspendingBody`; reading the buffer converted both to the same handle. `aliasObserved=True`, with equal checksums. Log `runtime/1793745070940/s3mm.log:552-565`. No restoration of this stack has been attempted.
5. **Wrapper with stable methods:** 433 bytes and two frames transferred between processes; body continued from 137 to 160, guard did not reenter, guard location restored from -911 to 911 and finally executed once. Logs `runtime/1793745560439` and `runtime/1793745707226`.
6. **Typed gate and reflection defect:** `MethodInfo.Invoke` changed `CheckYieldingContext` from true to false within the same task and `Simulator.Sleep` threw `NotSupportedException`. With delegate typed, the task suspended; 937 bytes/three frames were transferred to another process and resumed inside the gate, with body/finally executed once. Logs `runtime/1793746505980` and `runtime/1793746628268`. The first reflection test without explicit treatment repeated the task; revision 4r2 registered the exception and closed correctly.
7. **NOBJ in memory:** native writer/reader roundtripted empty graph of 28 bytes, count zero, without SaveGame. Log `runtime/1793746505980/s3mm.log:552-555`; limits and ABI in `native-persist/EMPTY-PROOF.md`. Still doesn't prove non-empty native objects/routes.
8. **Non-empty native route:** 164 bytes, a route without planning/execution. After capture, origin options were inverted and the origin was removed; the writer was destroyed before reading. Factory EA created a new route and preserved owner, AGS and all captured options bits, without registering handle on the destination. Log `runtime/1793747659724/s3mm.log:530-534` and `native-proof.log`; check in `native-route-validation.json`. The owner was the Sim selected from the base before the MP bootstrap, not an active player route. Proof within the same process, without owner remapping or native yield.
9. **Native route between processes:** exporter12264 closed, importer10416 read the same 164bytes (SHA256 `233af83f05eda157ff5e42b899ce6827caff946784c5af060c9a315c106a1063`) and rebuilt the route preserving owner/AGS/opcoes, without creating a source route. Logs `runtime/1793748196647` and `runtime/1793748370656`, native in `native-proof.log`. Owner identity and gross number; without planning, execution or remapping. `native-persist/cross-process/` preserves builds, input and validation.
10. **Durable EA method between processes:** isolated preload selected the EA image by SHA and inserted the typed gate before its load, without modifying the EA executable/DLL on disk. Token `0x060000BE` preserved; Derived MVID `75ca71b5-0176-c227-bbb2-0df6bd518a1c`, runtime checksum `3852884465`. Exported 964bytes/fourframes in 12264; imported em10416 with exactly one frame of `RunInteractionWithoutCleanup`, resumed the gate with local160, origin did not reenter, target remapped, wrapperLocal911, finally once and original body zero times (gate refused). Same pair of logs as above, native receipt in `durable-preload.log`. The baked observer was temporarily removed and restored by runnerfinally with identical SHA; preloader/probes removed. This is a gate resumption test, not a mid-body EA interaction.
`tools/validate-task-resume-evidence.js` checks these logs, process identities, buffers, save hashes and removes diagnostics.

## Concrete correction of the gate in production

The callback published by `NetworkInteractions.cs` and consumed by `S3MMInteractionObserver.cs` is now `Predicate<InteractionInstance>` with key v2; the installation check uses the same version. Removes the reflection transition that prevented cooperative waiting. No flag filters have been relaxed. Errors log the complete exception and continue to deny execution.

Compilation against EA DLLs and 98 decision checks passed. In the real game, `RunInteractionWithoutCleanup` went through the installed hook, suspended inside the Predicate, resumed and was refused: `entered=True resumed=True body=0 passed=True`; original record restored. Log `runtime/1793746931343`, manifest `artifacts/gate-yield-fix/validation.json`, validator `tools/validate-production-gate-evidence.js`. The original save and its copy remained identical. This isolated test does not eliminate the baked frame collision.

GoHome also passed the game with an isolated client/server: the diagnosis positioned the idle Sim at the entrance of another empty lot and queued the EA interaction with flags=0. Capture1074bytes, send, server commit, start, return to home batch, status2 without cancellation, drain and finish C4 appeared in that order. End state `failed=False cancelled=False atHome=True queueCount=0 current=none`. Logs `runtime/1793747481927`; `tools/validate-gohome-runtime.js` checks the order, result, immutable save and removal of the diagnosis. The previous attempt at home was rejected by the EA queue before execution (`runtime/1793747299323`); was not counted as a success. Replication in two clients remains outside this test.

A later test covered **two instances by /2**: player2 started on player1's lot, without diagnostic teleport. GoHome flags=0 was confirmed on the server and applied to the replica; both concluded status2 without cancellation, position `(701.8107, 32.7297, 899.0479)`, drainage receipts and C4/order47. The journey took around 97s; automatic observation at 40s still showed the action in progress and was not treated as a conclusion. Logs `artifacts/gate-yield-fix/pair-runtime/1793747853508/player-{1,2}.log`; validator `tools/validate-gohome-pair-runtime.js`, manifest `gohome-pair-validation.json`. Saves preserved and diagnosis removed. There are two processes on the same PC, without testing late entry.

The fourth test confirms that success in deserializing/equal checksum does not guarantee correct resumption of S3MM frames. The native code reinforces the cause: Get le `RTM+8` and write the method to the TaskFrame; Set resolves this method to a canonical RTM. Furthermore, the capture query layout via method. Correcting only the receiving side would be insufficient if the data is already captured with the wrong layout. Details in `hook-persistence/FINDINGS.md`.

Task tests do not yet contain native waiting. The transferred and passive route; There is still no route restoration running, social interaction, animation or complete world. The preloader is an isolated research artifact, not the production interceptor; your case of non-null v2 record with incorrect type needs to be hardened before integration.

## Native path identified, without save file
Targeted investigation found the graph writer at `0x7d44e0` and the corresponding reader at `0x7d47b0`. The writer receives a stream adapter, loops through pending objects (including dependencies added by callbacks) and outputs the format `NOBJ` (`0x4a424f4e`, version `0x101`): table of classes/offsets, resource references and data. The reader validates this format, creates objects by factories and invokes their readers. The body of these methods does not require a save file. Detailed evidence in `artifacts/save-resume-investigation/native-persist/`; functional names and recovered prototypes are interpretations of the disassembly, not official symbols.

This closes the channel separation: the managed stream takes frames, managed objects and indexes; the native stream takes the objects that these indexes point to. `NativeHandleWrapper` resolves the index by the target's native reader. The internal test `TestTaskSave` creates native writer, but does not return this second stream: it is not in itself a complete portable snapshot.

Identities require explicit reconciliation: `native-persist/OWNER-IDENTITY.md` demonstrates that the Route reader restores two owners as uint64 without global remapping. The API publishes `Route.Follower` forwards to `Route_SetFollower` and updates both copies under mutex. This mechanism is a legitimate primitive to reconnect the owner; does not yet cover other path/yield/object references in the graph.

Native rebinding validated later in process21972, run1793749139221: the 164bytes of exporter12264 were read, converted by the EA factory to a registered handle and associated with the local Sim MP17026703868485272144, different from the owner7787005365755722464 of the source. Both the native owner copies and the options survived the reader's destruction. DestroyRoute removed the handle normally. The 12 `native-persist/rebinding/runtime-validation.json` checks passed, saves intact and diagnostics removed. The route remained passive; There was no managed Route wrapper or route execution.

The investigated mechanism indicates the following implementation for late entry:

1. Use durable methods for the gate that can suspend waiting for the server. The current baked hook loses frame identity/layout; weaving before loading can maintain the same intercept point and the same veto, including for zero flags, with persistent MethodDefs.
2. The server establishes a capture review. An instance captures the managed, native graph and protocol context in the same simulation boundary, without saving the world and without indiscriminately canceling interactions. The complete native barrier still requires proof.
3. The server maintains buffers with version manifest, identities, and revisions using its artifact store; later changes belong to subsequent revisions. The logs/hex used in the tests are laboratory transport only.
4. The receiver reconciles objects from the immutable base, loads the two graphs, resolves references and associates proxies/actions/commits before releasing tasks. `PersistReader.Load` can now modify live groups: the barrier must precede the reading, not just the final callbacks.
5. The receiver confirms applied status and achieves current review before participating in the simulation. The current `stopLiveActionsForJoin` cannot simply be removed before this path works.
The managed details, including SACS callbacks, external groups that would be written as null and the association of proxies, are in `managed-state/WORLD-GRAPH-REQUIREMENTS.md`. The task test is not equivalent to a test of the complete world; The native part needs to be exercised, the barrier is a real end-to-end interaction.

Reference to the barrier: `OptionsModel::SaveGameSynchronous` saves speed/lock, calls `LockGameSpeed(0)` only if still unlocked, does `Simulator.Sleep(0)`, revalidates locks and calls the native save load; finally restore speed/lock. Cut `OptionsModel-SaveGameSynchronous.il`, IL 0316-0362/04e7/064d-0675. This doesn't prove that just pausing the speed freezes all native state; Do not run SaveGame in multiplayer.

## Delimited pending issues

Actual route update: `yield-census/runtime-validation.json` passed with 77 contexts from a GoHome flags=0 that ended at home. During FollowRouteAction.PerformRoute, the NativeYieldCall field remained zero, even during long wait; the IL confirms Sleep(uint.MaxValue) and mSleepingThread. OnLoad reconnects the adapters and calls RouteStart, or wakes up the task depending on the state. Therefore, restoring only an optional native wait does not cover the route. Report in `artifacts/save-resume-investigation/yield-census/FINDINGS.md`; the exact progress of the restored route still requires proof.

Native load update: EA does not apply the graph as a simple update to live objects in the base. The C6CF80 path disassembles the world loaded by C6B780 before recreating batches/layers and objects; Existing IDs can be rejected by the native creator. MP import needs to respect this cycle or implement full explicit reconciliation. The data source remains in the server's memory, without generating a save. Details in `native-world/` and `capture-barrier/`.

Additional evidence for the no-save path: `ScriptCore.CacheManager.Serialize(object, object)` returns `byte[]`, creating `FastStreamWriter` and using `ToArray`; the internal overload uses `PersistWriter.AddGroup/Begin/AddObject/End`. IL ScriptCore `:22456` and `:22494`; evidences REA in `artifacts/save-resume-investigation/rea-memory-serialization.json`. This confirms the use of the memory-managed serializer. It does not prove capturing the entire world or native waits: `TaskStateCollection.WriteTask` also depends on `LoadSaveManager.CurrentNativeWriter`, whose context needs to be resolved separately. The REA reader/writer investigation has ID `ev_ec9373ee63b1bad341ff8ddb938317eef0aabf53669c6eae147b1670cd780476`.

- Validate capture/restoration of a long and social interaction by the live state mechanism, in disposable instances; check progress, counterparts, effects and absence of repetition, without generating saves.
- Check compatibility of methods changed by S3MM with checksums and frame restoration.
- Mapping the suspend/resume point and consistent capture of objects/tasks in memory; investigate native readers/writers without burning the world to disk.
- Restore MP metadata, object identities and active actions before releasing tasks; preserve the local identity of those who enter.
- Extend the proven transfer between processes to the graph of a real interaction, including native references and waits. The synchronization of the live state by the server still depends on this integration.
