# Decisions and events — synchronous model v35

The RNG of multiplayer actions now uses the **TS3RNG2-SplitMix64 / seeded-synchronous** model. Source and replica calculate the same sequence in memory. There is no publishing of draws, .rng files, waiting for packets or Simulator.Sleep in the IRandom.NextDouble hook. This model replaces the previous authoritative tape, which failed the real test when an RNG call occurred in a context that does not allow yield.

## Current contract

- The command still belongs to the original player. For gameplay RNG within a proven root, all instances use a shared deterministic function; the original RandomGen is not used in this domain.
- Start requires sPlayerSessionName already initialized and calculates FNV-1a64 from `TS3RNG2-SplitMix64|sessionName`. No file or AppDomain is consulted to obtain the seed.
- The seed of each stream combines session identity, root logical Sim, original command ID, logical Sim executing member, member type/ordinal, and callsite. Local IDs of objects/interactions and the host/guest role do not enter the seed.
- Each draw only increments the counter for that stream. SplitMix64 does UInt64 operations with explicit modular overflow; the upper 53 bits are converted to double at [0,1).
- HasPendingInteractionDecisions always returns false. Poll maintains provider installation, causal tracking, and cleaning; does not send draws.
- Old A9/AA/AB packages are incompatible and cause explicit RNG_PROTOCOL_MISMATCH, without reading metadata or modifying the RNG. All instances must be updated together.
- The original provider is preserved for calls outside the proven multiplayer root, mod's own helpers, local route planning, and the two proven local animation selectors. The game's global seed remains intact.
- Wrapper installation/restoration uses exact provider reference. Substitution with another component during the session remains a compatibility error.

In terms of implementation:

`rootSeed = Mix64(sessionSeed XOR FNV64(rootSim + ":" + sourceCommand))`

`streamSeed = Mix64(rootSeed XOR FNV64(actor + tipo + memberOrdinal + callsite))`

`draw[n] = (Mix64(streamSeed + 0x9e3779b97f4a7c15 * n) >> 11) / 2^53`

The mixer multipliers are 0xbf58476d1ce4e5b9 and 0x94d049bb133111eb; n starts at 1. The full descriptor remains validated when reusing a key, without masking collisions, corruption, or record boundaries.

## Context, partitions and late decisions

The actor of the action is proven by Simulator.CurrentTask == Sim.ObjectId and by associating the CurrentInteraction with a registered root. The registry maintains root/command/actor/tipo/ordinal. Mod helpers are suppressed by task, not by a global flag that survives yield.

The callsite uses IL method and offset when available. No offset, uses method signature/stack and sequence in the member; with no usable stack, uses the sequence in the member and records this capacity reduction. These fallbacks define the deterministic key; they do not call for local randomness to replace a missing shared decision.

Route planning can follow different graphs per instance. The stack is scanned up to Sim.DoInteraction, including helpers above the component. RoutingComponent/SimRoutingComponent and derivatives/nested, Sims3.Gameplay.Routing.*, SimIFace.Route, and proven route wrappers in Sim use local RNG.
Only IdleManager.ChoosePostureIdle and ChooseIdleFromType were classified as presentation local selectors. Choose animation/Jazz/loops/facial/thoughtballoon; read traits/mood/buffs and write presentation fields. Other methods and postures are not generally excluded.

The BeachTowel adapter only handles ShouldPutUpUmbrella and ShouldTurnOnStereo of BeachTowelPosture.EnterBeachTowel, in manual replay whose actor is the root owner and is not selectable. The manual/selectable branch of the source returns false before the RNG. The adapter encodes this same false in the replica's NPC call with a valid double below 1 that GetFloat(0,100) rounds to exactly 100; RandomChance uses strict less than comparison. Don't invent an owner's draw. Tunings outside [0,100] cause an explicit error. Vampires return true before this call; other types, methods, autonomous actions and participants from foreign roots are not adapted. Family, selection and tunings are not changed.

Phone.CallChat continues waiting for the late recipient and sending a definition copy with Receiver populated. The menu singleton remains intact. The causal queue observer remains based on existing callbacks and members; This RNG migration does not change the sending of manual commands.

## Events and diagnosis

InteractionTrace records real IDs from EventTypeId and sends owner's journal AC with root, actor, type, target and scalar fields. A 128-key window compares local and received counters after releasing the group. Differences are diagnostic because EA emissions may depend on IsSelectable. The journal does not call EventTracker.SendEvent on the replica and does not duplicate rewards/buffs/situations.

## Evidence and limits

- SimIFace-all.il:58209–58256: IRandom.NextDouble and RandomGen.gRandomGen.
- ScriptCore-all.il:50001–50033: original provider and native Random_NextDoubleImpl.
- GameplaySystems-all.il:1737507–1739487: RandomUtil delegates to RandomGen; System.Random overloads use their own instances.
- GameplaySystems-all.il:231076–231140: Sim's task corresponds to its ObjectId.
- GameplaySystems-all.il:1134297–1134757: CheckAndUpdateRouteForStations local planning.
- GameplaySystems-all.il:1538337–1538395: selectable/NPC branches of BeachTowel.
- GameplaySystems-all.il:1737691–1737717: strict comparison of RandomChance helpers.
- GameplaySystems-all.il:212397–212427: IsSelectable is final and depends on ActiveActor/family.
- GameplaySystems-all.il:2795345–2795560 and 2795690–2796387: idle selectors; copy focused on artifacts/decision-idle-evidence.il.

The GameplaySystems/SimIFace/ScriptCore files above are the ILs extracted in artifacts/autoload-managed. Phone is documented at artifacts/cli-arguments/managed-Sims3GameplayObjects.il:487627–487875. The categorized static audit remains in artifacts/interaction-branch-audit-v34.json; static counts do not prove universal compatibility.
The model eliminates the structural need for yield/IO within RNG. It does not by itself synchronize all states of the world nor correct any call graph differences. For the same stream, peers need to consume draws in the same order. Legitimate route and idle differences were partitioned; other IsSelectable branches, rootless tasks, System.Random itself, and native/Jazz randomness continue to require specific analysis. Ordinals depend on the same causal order of registration. Normal cancellation aborts without native or module fatal fallback; EA cleanup may log ScriptError.

## Focused validation

`node .\tools\test-interaction-decisions.js`: **94 assertions** against production modules. Simulator.Sleep throws NotSupportedException on every call; IO is prohibited during draws. Source and replica generate 2048 bit-identical values ​​with different local IDs and original providers. Session, actor, command, callsite and ordinal separate streams. Includes known vector SplitMix64, normal cancel, OwnerComplete, limits, conflicting descriptor, explicit rejection of old protocol, route/idle partitions, BeachTowel, Phone and journal.

`node .\tools\check-interaction-decisions.js`: full production compiles against DLLs and corlib EA. `node .\tools\check-selectable-branch-ea.js`: **7 assertions** running actual RandomUtil/GetFloat from EA DLLs. These harnesses do not open TS3W.exe; the actual retest is driven by the main process.
