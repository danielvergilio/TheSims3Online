# Live-state research handoff — 16 November 2026

At the user's request, a test on 16 November transferred three resources from one private `MemoryDB` between two processes, without `SaveGame` or save changes. See `artifacts/save-resume-investigation/memory-resource-db/RESOURCE-TRANSPORT.md` and `runtime/1794869687527/transport-validation.json`. The diagnostic hooks were removed. There is still no atomic lot/world snapshot or late join that preserves a real ongoing interaction.

The user paused that investigation after the evidence was recorded. This is a historical note, not a restriction on new requested work. No commits or pushes had been made at that time; the project was subsequently published.

## Requirements that continue to apply

- Immutable initial save. Never call `SaveGame` to update the session. Live state must be coordinated by the server.
- All interactions, including flags=0, must go through interception and server decision: replicate or cancel. Do not rely on a manual list of interactions.
- Late entry needs to preserve continuations and logical progress. Do not cancel all actions to admit a player.
- Use the official `/2` path, server identities and commits, and clean temporary profiles. Preserve existing changes.
- Consult NRAAS-REFERENCE.md before reinvestigating APIs. REA and local Ghidra were used; NRaas sources are references, not proof of the Steam build.

## Production correction completed

The gate by MethodInfo.Invoke prevented Simulator.Sleep: reflection turned the context into non-yielding. Replaced with Predicate<InteractionInstance>, key v2, in probe/NetworkInteractions.cs and probe/S3MMInteractionObserver.cs; Updated readiness/fixture in InteractionDecisionSync.cs and tools/tests/InteractionDecisionHarness.cs. No flag filters have been relaxed. Previous backups in artifacts/gate-yield-fix/before; Do not rerun the backup script.

Builds passed; 98 decision checks. Real hook probe suspended/resumed and denied body. GoHome flags=0 passed with a client and then two /2 instances, both ended at the same destination and server ended C4. Validator and evidence in artifacts/gate-yield-fix/{validation,gohome-validation,gohome-pair-validation}.json. Installed production remains S3MM observer with typed gate; The preloader is durable and research only.

## Learned and proven mechanism

1. EA serializes frames/execution point/locations/references/tasks. Managed continuation transferred between processes without restarting the method.
2. Hook baked S3MM collides on the persisted identity between wrapper and original body. Capture/read canonicalize the same token; do not restore these frames. Isolated preload by inserting gate in MethodDef EA before the load passed between processes (964 bytes, four frames, real method RunInteractionWithoutCleanup). Need to harden v2 record of incorrect type before eventual production; do not change MVID/checksum without new identity and preserve proof v1.
3. NOBJ native graph works in memory; 164byte passive route traversed processes. Reconnection by native setter updated both owners and survived the destruction of the reader; DestroyRoute removed handle normally.
4. Real GoHome had 77 observed contexts, all NativeYieldCall=0; sleep uses mSleepingThread and Sleep(uint.MaxValue). XML extracted from the game confirms PostWorldLoad -> ForceRouteReplan(true) -> OnLoad: preserves interaction, recalculates route from restored position, rearms callbacks. Not to be confused with literal preservation of the entire native/animation phase.
5. Native roots are Lots/Layers + global Layer, with shared context/writer. Normal load dismantles previous world; generically overriding the baseline collides IDs and accumulates members. Can recreate captured ObjectGuid/groupIDs exactly after teardown; local handles/pointers are recreated.
6. PersistReader.Load already executes callbacks/Init and changes statics. EndLoadObjects restores tasks during post-load phases. Object exceptions can be swallowed; a normal return does not prove complete restoration.
7. Current Bootstrap has no PersistableStatic; protocol, identity, transport, and UI statics need explicit restoration. Multiplayer instances, delegates, and local variables can still be reachable from the graph. Current WorldQuit resets multiplayer systems; coordinate the world-switch cycle.
8. Native MemoryDB was confirmed in memory by implementation and runtime. A private instance wrote and read 24 bytes, closed wrappers, and released references without global registration or changes to the live database.
9. Runtime confirmed icall in thread Simulator15044, distinct from Render16760. Normal Async SaveGame also enters per simulator task. Steering and animation phases precede cooperative execution of tasks; this provides synchronous capture candidate without yield. There is still NO proof of a universal barrier for workers/render/jobs.

## New evidence of this continuation

All runtime directories below are located in artifacts/save-resume-investigation/runtime. All processes closed and original saves/copies identical by SHA.

- 1793748967800, PID3092: GoHome yield census;77 samples, native0, arrived home. yield-census/runtime-validation.json passed 7 checks. Diagnostic census removed.
- 1793749139221, PID21972: route rebinding of bytes exported in process12264; owner7787005365755722464 ->17026703868485272144, survived reader, normal cleanup. native-persist/rebinding/runtime-validation.json passed 12 checks. DLL/ASI/log removed with receipts.
- 1793750013399, PID21300: MemoryDB24bytes, PASS. memory-resource-db/runtime-validation.json checks builds, save hashes, removals and archive. ASI SHA b9e789a2e368abbab360e40613efcce56ac9e6ef8e63049b012aee31fd4d5fab; DLL47878b2f07618e63a46588b1d1ea80dbeaeb74cc93d69b7672f132a1a07b041b. Archived nativedb-build.json, binaries, native-proof.log, installation receipts. Diagnostics removed.
- Same PID21300: listener/world inventory via REA Frida, read-ONLY script, without hooks/engine calls. Evidence ev_f7ab4b4995aa74b08eea09fd8519cde8b8547f8605d570245b51c291b4f04202. Bundle and live-persistence-inventory.json at runtime. Limited operation cleared session; later close confirmed no open session. Game ended later. Non-atomic observation, REA identity limitations preserved; build linked separately by the SHA-pinned native probe.

## Main reports

- SAVE-AND-RESUME.md: general index, previous tests, limits and architecture.
- artifacts/save-resume-investigation/capture-barrier/RESTORE-ORDER.md: managed order/IDs/MP statics.
- artifacts/save-resume-investigation/native-world/FINDINGS.md: roots, teardown, MemoryDB, threads, callbacks.
- artifacts/save-resume-investigation/native-yield/ROUTE-RESUME.md: Full route stream and log extracted from the game.
- artifacts/save-resume-investigation/scheduler-envelope/FINDINGS.md: vtable and simulator phases, fence limits.
- artifacts/save-resume-investigation/memory-resource-db/README.md and RESOURCE-TRANSPORT.md: memory-only contract and enumeration.
- artifacts/save-resume-investigation/LIVE-STATE-CUTOVER.md: proposal, not implemented. Managed capture+native+resources+protocol at the same time; rebuild before releasing tasks. Do not remove stopLiveActionsForJoin alone.

## Work in preparation when user asked to stop

Chronological note of the work in preparation before the 11/16 test: EXPORT was compiled, but had not yet been executed. **This specific backlog was overcome** by the cross-process export/import test described at the beginning of this document and in `artifacts/save-resume-investigation/memory-resource-db/RESOURCE-TRANSPORT.md`. The proof remains limited to a three-resource private `MemoryDB`; the atomic snapshot of the world, rebinding to the live graph, and late entry remain pending. Before reusing diagnostic variants, check current files, receipts and manager.

Latest findings from the native_world agent, perhaps not yet incorporated into FINDINGS:

- Inventory has 7 listeners. Root callback+1C and no-op9E7310 for6; remainder5F0390 only works if begin=false AND world+45=false AND root=globalLayer. In sharedmode required+45=1, all rootcallbacks are no-ops. They are not fences.
- Outer post5F0360 calls5EFD60 when sharedmode=true; was the next callee to analyze. Outer pre5ED380 clears flags for input+14 and manager+114. Others pre9B1B70/9DC310/D4EDA0 copy resources andC62220 write metadata.
- ScriptIO context +FC769CB0 calls managed function name string1007830 via simulator+138; +108769F80 uses string1007860. Resolve names/lifecycle to close SACS preparation/finalization.
- C61DC0 and C62860 are bool __thiscall(world,ownerDB,byteOrder), RET8. Don't call yet: requires shared mode, external callbacks, changed resources from world+84 and flushes. Only MemoryDB does not guarantee complete/secure capture.
- SACS PreSave does not have guaranteed symmetric rollback/PostSave. NRaas IPostSave and delayed alarm; do not import behavior automatically.

## Parent and cleaning tools

tools/run-task-resume-probe.js: isolated /2 launcher, ports49649/49647/49648, before/after savehashes, archives. --stable installs preloader AFTER normal preflight and restores observer in finally.
tools/manage-task-resume-probe.js: added variants census,routerebind/routerebindasi,nativedb/nativedbasi; gamesclosed guard, SHA receipts and removal only.
tools/archive-native-probe-log.js: added kinds routerebind and nativedb; archive/verify/remove exact log with receipt.
tools/build-gohome-yield-census.js and validate-gohome-yield-census.js: test already completed.
tools/read-live-persistence-inventory.frida.js and extract-live-persistence-inventory.js: REA inventory completed, limited to the mentioned runtime.

At the close of 11/16, there were no open games; the production observer was installed and matching, and no new diagnostics remained installed. These observations describe that date and should be double-checked before any requested testing.
