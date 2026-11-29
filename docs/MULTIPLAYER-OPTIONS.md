<!-- project-agility-rule -->
Permanent rule: act quickly, avoid overengineering, reuse what exists and validate in a focused way; deepen with REA/Ghidra only when necessary. See AGENTS.md at the project root and docs/NRAAS-REFERENCE.md.

# Useful options for The Sims 3 multiplayer

Historical argument survey from 30 October 2026. Sections below describe what was applied or pending at that date; they are not the current launch command or profile architecture. See [README.md](../README.md) and `tools/game-startup.js` for the active `/2` startup.

Revision 10/30/2026 from [ARGUMENTS-TS3W.md](TS3W-ARGUMENTS.md), IL extracted from the game and current implementation of the mod. Arguments help prepare the session; Transport and state enforcement remain the responsibility of multiplayer.

## What has already been applied

The [tools/game-startup.js](../tools/game-startup.js) helper now produces:
```text
TS3W.exe -w -disablestoryprogression -worldFile:"Sunset Valley.sims3"
```
The main launcher, alternative guest launcher, and testing an instance use this helper. Change enters the next boot through these paths. There was no re-run of the game in this review; argument selection, save quotes and consumer binding have been verified in the code and by existing tests.

Both `Options.ini` were also read. Both already had these values before the change:

| Option | Host | Guest | Role in current test |
|---|---:|---:|---|
| `enablestoryprogression` | 0 | 0 | Prevents EA story progression by setting. |
| `enableaging` | 0 | 0 | Aging separate from story progression. |
| `autonomylevel` | 0 | 0 | Autonomy turned off in the options. |
| `petautonomylevel` | 0 | 0 | Pet autonomy turned off in options. |
| `disableautonomyforselectedsim` | 1 | 1 | Control the autonomy of the selected Sim. |
| `enabletutorial` | 1 | 1 | Tutorials still enabled in the options. |
| `enableintrotutorial` | 1 | 1 | Initial tutorial still enabled in the options. |

None of these files were rewritten in this revision. The mod already calls `AutonomyRestrictions.SetLevel(OffForAllSims)` and `SetPetLevel(OffForAllSims)` in `Bootstrap.OnWorldLoad`. Therefore, autonomy deactivation already exists in the mod; the story argument covers another system.

The two installed copies of `TS3MultiplayerObservation.package` had the same SHA-256: `cbd316944a23935b05961dfca8b7e432ecab65a5408dcbf2290808237cebc0aa`. The package was not recompiled or reinstalled in this revision.

## Story progression: exact behavior

In `Sims3GameplaySystems.dll`, `StoryProgressionService.Initialize` (MethodDef `0x060120DF`) does:
```text
V_2 = 0
GetOptionSetting("EnableStoryProgression", out V_2)
se V_2 == 0: retornar
se FindSwitch("disablestoryprogression") != null: retornar
se HasEditInGameModeSwitch: retornar
SetMode(Enabled)
```
Key test is in `IL_009C`–`IL_00A6`; activation is in `IL_00AF`–`IL_00B0`. `StaticInitialize` (`0x060120D8`) creates a new instance; its constructor (`0x060120F1`) only calls `Object::.ctor`. The `mMode` field starts at zero, and the enum declares `Disabled = 0`, `Enabled = 1`, `Accelerated = 2`. Thus, the option saved to zero or the argument present prevents the initial activation of this service.

It's a **presence** test: use `-disablestoryprogression`, no value. `-disablestoryprogression:false` also leaves the key present and continues to prevent activation.

### Limits affecting multiplayer

The argument is looked up in `Initialize`. It does not install a permanent lock:

- `OptionsModel.set_StoryProgressionEnabled` (`0x0600C6D7`) calls `SetMode(Enabled/Disabled)` directly according to the chosen option, without consulting the argument.
- `Commands.OnStoryProgression` (`0x0600D20B`) can also call `SetMode` after initialization.
- `SetModeInternal` (`0x060120EE`) writes the mode and calls `Schedule` (`0x060120E3`). `Schedule` removes the previous alarm; Disabled mode returns without scheduling the next daily/accelerated alarm.
- The existence of a service in Disabled does not imply that all methods of that class are blocked. `FixUpAfterTravel` (`0x060120DE`) forwards to `DoTravelActions` (`0x060120E6`), whose body does not test `mMode`: there are calls to generate descendants, deaths and attempts at travel actions. It has not been proven that these paths can be achieved with any configuration; argument alone does not demonstrate protection against them.

For a session-wide mandatory policy, the next job is to make the mod control option changes and travel flows, with verifiable state and defined authority. A timer that simply writes Disabled repeatedly does not prove that no action occurred in the interval. This revision implemented the boot configuration without asserting this full lock.

## Useful options for the next step

These options were separated from the already active set. The decision considers the current mod, which replicates part of the events, interactions, positions and construction and already turns off autonomy. Complete synchronization of the simulation is not assumed.

| Option | Utility for multiplayer | Decision on this review/condition |
|---|---|---|
| `-worldFile:"save.sims3"` | Enter the same match without manual selection. | Already active and previously validated in execution. The same folder name does not verify the equality of the save contents. |
| `-w` | Keep both windows visible and facilitate testing. | Already active and previously validated. |
| `-disablestoryprogression` | Avoid independent decisions by EA's history service at launch of each copy. | Added to common helper. Static analysis and launcher tests approved; without re-execution. |
| `-tutorial:off` | Avoid local cues that interrupt or divert the test flow. | Simple candidate for the multiplayer profile. `Tutorialette.AreTutorialTipsEnabled`, `0x0601060E`, interprets `on/off`. Not yet applied. |
| `-tutorialIntro:off` | Treat the initial tutorial as completed and avoid its entry sequence. | Candidate next to the previous one. `IntroTutorial.get_Completed`, `0x06011454`, returns true for `off`. There is an option to remove opening videos. Not yet applied. |
| `-SimWhileMinimized:true` | Avoid clock blocking caused by the examined minimization event. | Confirmed static string: `IsIconic` → event `0x1EE1008` → blocking mask 2. The value true prevents adding this mask. Other reasons for pause remain valid. Prioritize tick/queue testing with a minimized window; not yet applied or validated in execution. |

| `-autonomy:off` | Reduce autonomous decisions before/after certain startup branches. | Redundant as main solution: the mod already turns off Sims and pets when loading. The argument interferes with more branches of AutonomyManager; Maintain current explicit control until distinguishing player Sims, NPCs, and host. |
| `-SimulatorRandomSeed:N` | Reproduce certain test sequences and investigate divergence. | Diagnostic tool. The same seed does not guarantee the same number/order of random calls, clock or task schedule. Do not use as a synchronization substitute. Reader `0xD7766D`. |
| `-nosound` or `-nomusic` | Avoid duplicate audio when testing with two windows on the same PC. | Local option per instance. It is not a network requirement; was not imposed on the two players. Readers `0x867184` / `0x865BD2`. |
| `-r:1280x720` | Standardize captures and reduce rendering costs in local tests. | Visual adjustment by machine. The native parser uses `%ux%u` in `0xECB1AA`. The window organizer and overlay projection must remain consistent with the actual size. |
| `-hideTNS` | Reduce local notifications in debug captures. | Optional for diagnosis. It also suppresses useful warnings; It's not standard multiplayer. `NotificationManager::.ctor`, `0x06000B6F`. |
| `-ForceShowSaveDialog` | Observe/control the explicit choice of name in a save test. | Diagnosis. It does not resolve which instance is authorized to save. `OptionsModel.SaveGameSynchronous`, `0x0600C6FC`. |

The graphical WebView2 launcher requests fullscreen through the disposable profile and omits `-w`; command-line test launchers retain `-w`. Both paths pass `-SimWhileMinimized:true`. This is wired and covered by argument/profile tests, but an in-game test is still required to establish that changing focus never pauses the simulation.

## Options that get in the way if they are turned on indiscriminately

| Option / family | Relevant effect or limitation | Decision |
|---|---|---|
| `speed` | Its presence prevents speed changes in `SetGameSpeed` specifically in the Gameplay=1 context and skips a speed 1 request in PlayFlow. | Does not generically block the User=2 context or all unpause paths; it is not a universal barrier of entry paused or shared clock. Keep non-standard. Sources `0x06001CB2`, `0x06009148`, `0x0600E650`. |
| `nodialogs` | Turns off `ModalDialog.EnableModalDialogs` by presence test in `GameflowOnPostInit` (`0x06001CBB`). | Do not use to bypass game confirmations: this may alter operations that depend on the outcome of a dialogue. For autoload, `worldFile` has already resolved the path. |
| `NoGameEntry`, `NoPlayFlow`, `defaultWorld` | Change the input/playflow layer or the default menu world. | They do not replace loading the correct save. Not added to the already functional autoload. |
| `editInGameMode`, `saveInGameMode`, `eigpauseoverride` | Change edit mode conditions and its pause/save controls. | They are not equivalent to multiplayer; Do not use as a shortcut to control the normal simulation. |
| `ResetScriptState`, `LoadScriptStacks`, `SaveScriptStacks`, `DisableIncompleteScripts` | Affect script execution/loading configuration and stacks. | Do not change the behavior of a real save without evaluating the continuity of interactions and persistence. The presence of names does not prove that it is safe to turn them off. |
| `nopathplan*`, `nopathplanning*` | Participate in enabling route planning in native code (`0xEC9967` and following queries). | Do not use to prevent Sims from acting: current replication also needs working routes/interactions. |
| `NoRender`, `RenderNoFill` | Queries in the renderer configuration (`0xEC9E47` / `0xEC9E2E`). | Candidates for future investigation of designless simulation instance. A server without Direct3D/UI has not been proven, nor whether the mod's current callbacks continue to work. |
| `MT`, `ST`, `SP` | Select multithreading/affinity conditions; `SP` selects a CPU bit. | They do not mean multiplayer/singleplayer mode nor do they disable story progression. Do not force as a divergence correction. |
| `ScriptErrorAction` | The helper recognizes `reset`, `resetall`, `delete`, `disable` and the default behavior. | Do not apply automatic responses that can modify objects/Sims in a local and non-replicated way. Source `ScriptErrorWindow.SetDefaultAction`, `0x0601206B`. |
| `soaknsave` | Creates a local AutoSave, including accepting zero as a valid integer in the consumer. | Do not enable on each client. Rescue needs explicit authority. |
| `soaktest`, `DebugCrapUi`, `DebugLoadScreen`, DnP checks and opportunities | Tests, special UI or additional checks. | Use only when the fault being investigated requires this path. These are not general load or network accelerations. |
| `ccinstall`, `ccuninstall`, `ccenable` | Custom content operations. | They do not belong to normal session initialization. Content must be compatible before starting the match. |
| `ignoreMods`, `nocc`, scripts/assets paths | They change which resources and scripts are available. | Do not use it to “clean up” differences between clients: they may remove necessary components or change the loaded world. |
| Shader flags, LOD, shadows, texture and cache | Adjust graphics/resources; the current analysis demonstrated no synchronization effect. | Local quality separate from protocol. Avoid imposing the same graphics cost on all PCs. |

## Other direct arguments of interest for the mod

All below are passed to `TS3W.exe`. They are options for different tasks: they do not form a single recommended command. Presence and consumers are in the code; The new effects of this revision have not been tested in execution. No additional arguments from this section are applied to the launcher.

| Argument/form | Possible use in multiplayer development | What was established / limit |
|---|---|---|
| `-gameflow:"Namespace.Tipo,Assembly"` | A dedicated entry point to control session preparation and initialization cycle. | The value overrides the default type `Sims3.Gameplay.Gameflow,Sims3GameplaySystems`, passes through the task object and arrives at the script host at `0x76AE80`. Type, assembly and contract must be compatible; It is not a ready-made multiplayer server. |
| `-allscripts:"directory"` | Choosing a script root for a development environment. | Fallback root of the two sets below; does not mean loading any separate DLL. Queryed from `0x7695F0`. |
| `-systemscripts:"directory"` | Separate the set of system scripts used in testing. | The root is given the original names `scripts.package` and `simcore.package`, at `0x769695`/`0x7696DC`. Must contain a compatible set. |
| `-gameplayscripts:"directory"` | Select a test gameplay/jazz set. | The loader mounts paths to `gameplay.package`, `Gameplay/GameplayData.package` and another consumer mounts `Jazz/JazzData.package`. These are original features sought by the executable, not a new autoload mod. |
| `-simtest` | Investigate the test harness already on the engine. | The `0xECBECE` query activates the `0x11FFBDC` indicator. A specific test scenario using this route has not yet been validated. |
| `-script:Namespace.Classe` | Choose the target class of the test path, potentially for automated scenarios. | Query `0xECBEEB`, default `TestObjects.SimulationTest`; the name feeds the subsequent assembly of the script object. The combination with its own class needs to be implemented/validated. |
| `-NoRender` | Investigate a simulation instance with less graphical work. | Bypasses the renderer configuration, passing through the `0x6E8410` and `0x6E8430` helpers. It has not been demonstrated to work without Direct3D, without windowing or without UI callbacks. |
| `-RenderNoFill` | Diagnosis of the cost of filling/designing the scene. | Presence writes true to the +0x276 field of the renderer. Final effect and gain need measurement. |
| `-enableLifeEvents:false` | Turn off the life event manager flag in a reduced test profile. | `LifeEventManager.CheckCommandLineSwitches` (`0x06009996`) converts the value with ParseBool and writes `sIsLifeEventManagerEnabled`. Changes gameplay/recording behavior; it is not a proven neutral optimization. |
| `-enableLifeEventSharing:false` | Turn off the sharing flag of the original life event system. | Writes `sIsLifeEventSharingEnabled`; This sharing is not the transport of our multiplayer. |
| `-enableLifeEventLightweightMode:true` | Try the light mode of the life event system. | Writes `sIsLifeEventLightweightModeOn`. CPU/memory benefit has not been measured. It doesn't make sense to treat it as a requirement alongside the complete shutdown of the system. |
| `-disableInGameAds:true` | Remove ads/Impressions integration from session testing. | In `0xECB9B9`/`0xECB9CB`, `Impressions/Disable` or this switch changes the +0x4C0 field of the service returned by `0x9E5310`. It does not prove the absence of any online connection. |
| `-speed:0` or `-speed:1` | Request Pause/Normal starting speed in a controlled test. | It is not a universal lobby barrier nor does it synchronize clocks. The later constraint is specific to Gameplay=1, as described above. |
| `-soaknsave:300` | Try native AutoSave on your chosen save instance. | **Unit now confirmed in IL:** `AutoSave.Simulate` chooses `StopWatch.TickStyles.Seconds = 5`. Interval 300 is compared to time in seconds; the routine also changes SaveName and calls SaveGame. Effective cadence, pause, and authority rules still require testing. |
| `-ForceShowSaveDialog` | Force explicit name choice in a persistence test. | Affects synchronous saving; does not decide who can save in a network session. |
| `-MT`, `-ST` | Compare internal conditions with the multithreading on/off indicator when investigating a divergence. | They do not establish determinism nor control all competition in the process. Out of production standard. |
| `-SP` | Investigate behavior with affinity on a single processor. | The code chooses a bit from the affinity mask. There is no singleplayer mode or story progression; may reduce capacity. |
| `-campos:x,y,z`, `-camtarget:x,y,z` | Play a frame to compare customer captures. | There are effects on camera reset and the LiveMode input branch; are not necessary for each player's camera to be independent. |
| `-RenderShadowsEnabled:false`, `-RenderReflectionsEnabled:false`, `-RenderPostProcessEnabled:false`, `-FSAALevel:0` | Compare graphics load in multi-instance tests. | Specific native readers confirmed. Gain and precedence before subsequent adjustments need testing; there is no synchronization effect demonstrated. |
| `-DBCacheSubdirName:MultiplayerDCCache` | Try a separate content cache subfolder. | The default is `DCCache`. Does not automatically separate saves, options or the entire profile. |
| `-InstalledWorldsSubdirName:MultiplayerInstalledWorlds` | Select another subfolder of worlds installed in a test environment. | The default is `InstalledWorlds`. Don't choose the save and the folder must contain the necessary worlds. |

The most strategic candidates to delve deeper into are **gameflow**, **script root selection**, **simtest/script**, and **NoRender**. They can help build your own startup/harness or study an instance dedicated to simulation. This is an engineering direction, not a confirmation that there is already a ready-made multiplayer server in the executable.

The new evidence is in [cli-details.json](../artifacts/multiplayer-options/cli-details.json), with identities of the binaries and hashes of the disassemblies. The autosave unit is preserved in [AutoSave-Simulate.il](../artifacts/multiplayer-options/AutoSave-Simulate.il) and [StopWatch-TickStyles.il](../artifacts/multiplayer-options/StopWatch-TickStyles.il). Reproduction: `node .\scripts\cli-multiplayer-details.js`.

## Technical priority after this configuration

1. **Time and pause:** choose who controls the clock/speed and how the others follow. The current relay transmits events, but this does not establish a common clock.
2. **Decision authority:** define which Sims/NPCs/systems only decide on the host. Disconnecting history and autonomy reduces sources of disagreement; does not replicate motifs, careers, weather, services or timers.
3. **Same starting state and content:** compare data/versions in addition to the save name. The current selection checks the folder, without synchronizing the files.
4. **Save and Resume:** Decide who saves, when clients receive status, and how to re-enter. Avoid independent autosaves as a network solution.
5. **Running check:** observe the real mode of StoryProgressionService, tick advancement with the window minimized and stability when switching options/traveling. Separate open process, present key and observed effect.

These priorities come from the consumers examined and the limitations of the current code; do not mean that these subsystems are already implemented or synchronized.

### Why minimization and pausing deserve priority
Reader `0x76B3E6` writes the option to `obj+0x2C`. The handler `0x76B410` receives an interface in `obj+0x10`, so its reading of `+0x1C` reaches the same field. The event producer queries `USER32!IsIconic` at `0x4113F7`. For the minimization event `0x1EE1008`, the false option leads to the addition of mask 2 by the helper `0x594300`; true skips this addition. The restore event `0x1EE1010` removes mask 2 via `0x594330`. Clock advancement at `0x594230` stops when the aggregate mask is not zero.

This establishes a real consumer of the argument beyond reading the name. It does not require it to ignore manual pauses or all focus loss events.

In the mod, `ProcessInbound` is scheduled by `AlarmManager` in game minutes; the `OnUiTick` callback doesn't call it, it just publishes counters. Therefore, the TCP connection remaining open does not prove that messages are being applied with the clock blocked. The minimization/pause test must measure transport, clock advancement and application of commands separately, respecting the thread required by the simulator.

The chain and sorting of all 239 keys/24 families are in [review-nonstory.md](../artifacts/multiplayer-options/review-nonstory.md); The script `scripts/mp-options-review.js triage` produces the classification by key. This coverage is screening, not complete decompilation of all consumers.

The structured result is in [triage.json](../artifacts/multiplayer-options/triage.json): 1 initial protection applied; 5 operational priorities (including existing window/save arguments); 1 complement to autonomy control; 11 laboratory options; 49 non-standard due to effect on mode/policy; 83 local preferences; 89 with no demonstrated multiplayer benefit or no fully vetted consumer. The 24 indexed families are resource paths/configurations.

## Evidence and reproduction

- [Complete StoryProgressionService class in IL](../artifacts/multiplayer-options/StoryProgressionService.il), extracted by streaming, without keeping the entire assembly in RAM.
- [DLL identity, dump hash, and extraction limits](../artifacts/multiplayer-options/story-extraction.json).
- [Package options and hashes before change](../artifacts/multiplayer-options/profiles-before.json).
- [Current options and hashes](../artifacts/multiplayer-options/profiles-current.json).
- [REA: exported evidence](../artifacts/multiplayer-options/rea-story-evidence.json). REA's inspection of DLL members reached the 64 MiB representation limit and returned partial coverage, with no method bodies. It confirms identity/type; the flow was examined in the already extracted and validated IL, not inferred from the empty REA collections.
- [Managed arguments notes](../artifacts/cli-arguments/managed-notes.md) and [structured catalog](../artifacts/cli-arguments/catalog.json).
- [Review of other options, minimization chain and clock fonts](../artifacts/multiplayer-options/review-nonstory.md).
```powershell
node .\scripts\multiplayer-options-analysis.js extract
node .\scripts\multiplayer-options-analysis.js profiles
node --test .\tools\game-startup.test.js
node --check .\tools\start-two-games.js
node --check .\tools\launch-second-game.js
node .\scripts\cli-catalog.js validate
```
The `profiles` collection reads the options and writes a report; does not modify `Options.ini`. The first snapshot is preserved. This review did not open instances of the game, did not change saves, and did not install dependencies.
