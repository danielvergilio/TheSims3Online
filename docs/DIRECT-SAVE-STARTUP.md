<!-- project-agility-rule -->
Permanent rule: act quickly, avoid overengineering, reuse what exists and validate in a focused way; deepen with REA/Ghidra only when necessary. See AGENTS.md at the project root and docs/NRAAS-REFERENCE.md.

# The Sims 3 — open directly in a save

Technical and operational record of the discovery validated on **10/30/2026**. The launcher and profiles sections describe that historical stage; the current `/2` flow downloads the server baseline to a clean temporary profile, as described in [README.md](../README.md) and [NETWORK-E-SERVER.md](NETWORK-AND-SERVER.md).

The subsequent survey of the other arguments is in [TS3W-ARGUMENTS.md](TS3W-ARGUMENTS.md): 239 names recovered and 24 families indexed, with consumers, reading types and coverage limits. Only `worldFile` and `w` have previous validation running in this investigation.

## 1. The solution that worked

The game already contains a command line launch path to load a save without opening the visual menu:
~~~text
TS3W.exe -w -worldFile:"Sunset Valley.sims3"
~~~
The clincher is `-worldFile:"Sunset Valley.sims3"`. `-w` keeps the game windowed.

The value is **the name of the save folder, including the `.sims3`** extension:
~~~text
%USERPROFILE%\Documents\Electronic Arts\The Sims 3\Saves\
└── Sunset Valley.sims3\
    ├── Meta.data
    ├── Sunset Valley_0x0859db3c.nhd
    ├── Sunset Valley_0x0859db3cExportDB.package
    └── outros arquivos do save
~~~
For this save, the validated argument was `Sunset Valley.sims3`, not `Sunset Valley_0x0859db3c` nor the `.nhd` file.

The solution uses the autoload that already exists in the game. It does not rely on click automation, changing `TS3W.exe` on disk or a `.package` mod created for autoload. The final launcher also does not inject `TS3AutoLoadHook.dll`.

The mods and components that multiplayer already used are a separate issue: they were not removed or replaced by this discovery.

### What was skipped and what remains

| Step | Observed result |
|---|---|
| Engine Resource Initialization | It keeps happening. |
| Main menu to choose a match | Dismissed. |
| Manual save selection | Dismissed. |
| Click the play button | Dismissed. |
| Confirmation of continuing without login, in the save opening flow | It was not required in tests by `worldFile`. |
| Loading world data, lots, Sims and interface | It keeps happening. |
| Home entry, family and Live mode controls | Confirmed in two executions. |

Not all loadings were eliminated. Intervention in the menus between startup and boot load has been eliminated. A way to skip reading resources needed by the engine or save data has not been demonstrated.

## 2. How to run now

### 2.1. Recommended test: single instance

In PowerShell, from the project root:
~~~powershell
node .\scripts\start-one-autoload-test.js
~~~
The script:

1. Query `tasklist.exe` and refuse to open another instance if `TS3W.exe` already exists.
2. Locate the save in the main profile.
3. Run the game with `-w` and `-worldFile:"nome.sims3"`.
4. Print PID, save and arguments used.
5. Follow the game process until it ends.

Validated execution record:
~~~json
{"pid":8772,"save":"Sunset Valley.sims3","args":["-w","-worldFile:\"Sunset Valley.sims3\""],"injection":false,"uiInput":false}
~~~
The terminal remaining open while the game is open is expected. It is not necessary to click on save for the test to pass.

### 2.2. Direct command in PowerShell

This form was also used in the successful test:
~~~powershell
Start-Process -FilePath 'C:\Program Files (x86)\Steam\steamapps\common\The Sims 3\Game\Bin\TS3W.exe' -ArgumentList '-w','-worldFile:"Sunset Valley.sims3"' -WorkingDirectory 'C:\Program Files (x86)\Steam\steamapps\common\The Sims 3\Game\Bin'
~~~
The quotes around the value are important for names with spaces. The example above is PowerShell.

### 2.3. Choose another save via the launcher

The variable `TS3_AUTOLOAD_SAVE` is now a setting for our launcher:
~~~powershell
$env:TS3_AUTOLOAD_SAVE = 'Minha Partida.sims3'
node .\scripts\start-one-autoload-test.js
Remove-Item Env:\TS3_AUTOLOAD_SAVE
~~~
Replace `Minha Partida.sims3` with the exact name of an existing folder in `Saves`. Removing the variable just undoes the terminal session configuration; does not remove any saves.

Current behavior of `resolveSave()`:

- Searches for directories ending in `.sims3` in the chosen profile.
- If the variable was defined, it uses its final name, even when given a legacy full path.
- No configuration, prefers `Sunset Valley.sims3` when that folder exists.
- Otherwise, use the first candidate returned by the enumeration. **Does not automatically select the most recent save.**
- Refuse non-existent names among candidates, quotation marks and line breaks.

The legacy full path is shortened to the folder name. This does not make the game switch profiles or load an arbitrary save from another folder.

The variable is read by the launcher and removed from the environment sent to the game. This avoids reactivating the old autoload experiment that exists in the observation package.

### 2.4. Through multiplayer

The existing shortcut is:

[Start-TS3-Multiplayer.cmd](../Start-TS3-Multiplayer.cmd)

It calls `tools/start-two-games.js`. The launcher has been updated to use `worldFile` in both instances, preserving its relay and window organizer.

In the revision of multiplayer options on 10/30/2026, the common helper now also includes `-disablestoryprogression`. This prevents the initial activation of EA story progression; both profiles already had `enablestoryprogression = 0`. The new change was verified by consumer analysis and launcher testing, without re-running the game. The evaluation of the other options is in [MULTIPLAYER-OPTIONS.md](MULTIPLAYER-OPTIONS.md).

| Instance | Document Root Configured |
|---|---|
| Home | `%USERPROFILE%\Documents` |
| Guest | `artifacts\second-game\Documents` |

Both profiles must contain the save in:
~~~text
Electronic Arts\The Sims 3\Saves\Sunset Valley.sims3
~~~
The launcher validates the existence of the folder in each profile. It does not copy or sync save data as part of this selection.

`TS3_TEST_DOCUMENTS` is a mechanism already existing in the project for the second instance profile; it is not the native option that resolved the autoload.

**Validation threshold:** automatic entry was confirmed in two individual runs. The simultaneous host/guest opening was not repeated in this investigation, meeting the request to work with one instance at a time.

## 3. Implementation in Node.js and details of the quotes

Common logic:

[tools/game-startup.js](../tools/game-startup.js)

Consumers:

- [tools/start-two-games.js](../tools/start-two-games.js)
- [tools/launch-second-game.js](../tools/launch-second-game.js)
- [scripts/start-one-autoload-test.js](../scripts/start-one-autoload-test.js)

Example equivalent to project initialization, for code inside `tools/`:
~~~javascript
const { spawn } = require('node:child_process');
const {
  resolveSave,
  gameArguments,
  gameEnvironment,
} = require('./game-startup');

const bin = 'C:/Program Files (x86)/Steam/steamapps/common/The Sims 3/Game/Bin';
const exe = bin + '/TS3W.exe';
const save = resolveSave(process.env.USERPROFILE + '/Documents');

const game = spawn(exe, gameArguments(save), {
  cwd: bin,
  detached: true,
  stdio: 'ignore',
  windowsVerbatimArguments: true,
  argv0: '"' + exe + '"',
  env: gameEnvironment(),
});

game.once('error', error => console.error(error.message));
~~~
The test script in `scripts/` imports `../tools/game-startup`.

### Why do `windowsVerbatimArguments` and `argv0` appear together

`gameArguments()` returns:
~~~javascript
['-w', '-disablestoryprogression', '-worldFile:"Sunset Valley.sims3"']
~~~
`windowsVerbatimArguments: true` preserves literal quotes for the game parser. However, the path of the executable itself also contains spaces.

During replay by Node, a version without `argv0` explicitly in quotes started processes that quickly terminated with code `0`, without producing the expected execution. By adding `argv0: '"' + exe + '"'` the game remained running and the full test passed.

The validated set was:
~~~text
cwd = pasta Game\Bin
windowsVerbatimArguments = true
argv0 = quoted path to TS3W.exe
argumentos = -w -worldFile:"Sunset Valley.sims3"
~~~
A printed PID or exit code `0`, alone, does not prove that the save opened.

### Legacy environment

`gameEnvironment()` preserves the other variables and removes them from the child environment:
~~~text
TS3_AUTOLOAD_SAVE
TS3_TRACE_ONLY
~~~
The first can still choose the save in the launcher, but it is not sent to the game. This prevents old autoload strategies from acting together with the native path.

An alternative injection has not been added as a fallback.

## 4. Decisive breakthrough in managed code

The discovery was at:
~~~text
Sims3.Gameplay.MainMenuState.Startup()
Assembly: Sims3GameplaySystems.dll
MethodDef: 0x06009075
~~~
The method queries:
~~~csharp
CommandLine.FindSwitch("worldFile")
~~~
In the first entry, if the value exists and ends in `.sims3`, a separate branch prepares the metadata and schedules the transition without creating the `GameEntryMainMenu` visual layout.

Simplified representation of the relevant branch, **not transcribed from the original source code**:
~~~csharp
string file = CommandLine.FindSwitch("worldFile");

if (primeiraEntrada && file != null)
{
    file = file.Trim('"');

    if (file.ToLower().EndsWith(".sims3"))
    {
        var metadata = new SaveGameMetadata();
        metadata.mSaveFile = file;
        mainMenuModel.GetSaveFileDetails(ref metadata);

        GameStates.TransitionToGameStateToInWorld(
            file,
            metadata,
            InWorldState.SubState.LiveMode,
            true);
    }
}
else
{
    // Ramo que cria o layout visual do menu.
}

GameUtils.RemoveStartupScreen();
~~~
The actual method also contains branches for world files, content options, and CAS. The example only shows the decision relevant to the tested save.

### Exact IL points

Source:

`artifacts/autoload-managed/managed-flow-extracted-Sims3_Gameplay_MainMenuState.il` (local extraction, outside of Git)

| Offset IL | Operation |
|---|---|
| `IL_001e / IL_0023` | Loads `"worldFile"` and calls `CommandLine.FindSwitch`. |
| `IL_00ba / IL_00c0` | Checks first entry and non-null value. |
| `IL_00d4` | Remove quotation marks from the ends. |
| `IL_00de / IL_00e8` | Checks for `.sims3` suffix after `ToLower()`. |
| `IL_00ef–IL_010a` | Creates and populates `SaveGameMetadata` and calls `GetSaveFileDetails`. |
| `IL_0116` | Calls `TransitionToGameStateToInWorld` with `force = true`. |
| `IL_011b` | Skips the visual menu branch. |
| `IL_018f` | `GameEntryMainMenu` creation branch, avoided in testing. |
| `IL_01bc` | Calls `GameUtils.RemoveStartupScreen()`. |

The return from `GetSaveFileDetails` is discarded in this branch of the game. The launcher previously validates the existence of the folder; This does not guarantee the integrity of all internal files.

The **logical state** `MainMenuState` still performs its initialization. This does not require creating or displaying the **visual canvas** of the menu.

Skipping this entire initialization was a cause of the experiment that loaded native data but left the home screen with the bar at 100%. `worldFile` allows you to perform the necessary preparation and eliminate visual selection.

## 5. Manual and inline flows

### Manual path identified
~~~text
MainMenu.OnSaveItemSelect
  -> grava o SaveGameMetadata selecionado
  -> OnSavedGamesPlayButtonClick
  -> agenda SavedGameTask no simulador
  -> MainMenuModel.LoadAndTransitionToSaveGame
  -> GameStates.TransitionToGameStateToInWorld(..., force=false)
  -> StateMachine.SetNextState(ToInWorld = 3)
  -> ToInWorldState.Startup
  -> GameUtils.TransitionToLoadWorld
  -> native transition
~~~
The simple selection updates the save used by the button; does not necessarily initiate charging. The login warning belongs to this interface flow and can interrupt it.

### Validated built-in path
~~~text
TS3W.exe -worldFile:"Sunset Valley.sims3"
  -> normal resource initialization
  -> MainMenuState.Startup
  -> FindSwitch("worldFile")
  -> SaveGameMetadata + GetSaveFileDetails
  -> TransitionToGameStateToInWorld(..., force=true)
  -> RemoveStartupScreen
  -> ToInWorldState.Startup
  -> preparation and load events
  -> GameUtils.TransitionToLoadWorld
  -> carga nativa do save
  -> scene ready
  -> InWorldState / interface Live
~~~
### Managed preparation

`GameStates.TransitionToGameStateToInWorld` configures:

| Field | Value in this path |
|---|---|
| `sLoadFileName` | `Sunset Valley.sims3` |
| `sIsNewGame` | `false` |
| `sForceStateChange` | `true` in embedded branch; `false` in the noted manual path. |
| `sSaveGameMetadata` | Save metadata. |
| `sWorldFileMetadata` | `null` in overload for save. |
| `sStartupState` | `LiveMode = 0` |
| `sIsAFreshGame` | `false` |

`ToInWorldState.Startup()` records load start, status, end and failure events, pauses the simulation, runs `PreWorldInitializers` and requests the native transition. It also prepares the loading screen.

Then, `SceneReadyTask` waits for frame evaluation, detailed batching, and scene readiness before scheduling `InWorld = 4`. The world state runs the later initializers and heads to the playable interface.

A positive return to the native routine does not alone prove that this entire cycle is over.

## 6. Connection with TS3W.exe

### Target identity
~~~text
C:\Program Files (x86)\Steam\steamapps\common\The Sims 3\Game\Bin\TS3W.exe

Arquitetura: PE x86
Base preferida: 0x400000

SHA-256:
10b2423e2368e161774462b0ef1960231ad0af298d564a7bb6a6e78c5e880609
~~~
The hash was checked again during the preparation of this document.

The addresses below belong to this image. They are not a universal API for other builds. The final launcher does not depend on them.

| VA | RVA | Identification |
|---|---|---|
| `0xEC2730` | `0xAC2730` | `GameUtils_GetCommandLineSwitch` |
| `0xEC1180` | `0xAC1180` | `GameUtils_TransitionToLoadWorldImpl` |
| `0xEC0F10` | `0xAC0F10` | `GameUtils_RemoveStartupScreen` |
| `0xEC7540` | `0xAC7540` | Builds/schedules the native world state with the file name. |
| `0xAACCE0` | `0x6ACCE0` | Resolves/creates the native save information in the captured stream. |
| `0xAB14B0` | `0x6B14B0` | Internal loading routine observed. |
| `0x743050` | `0x343050` | `LoadSaveManager_CreateLoadSaveFileInfo_Impl` |
| `0x742AC0` | `0x342AC0` | `LoadSaveManager_LoadGame_Impl` |
| `0x742A50` | `0x342A50` | `LoadSaveManager_SaveGame_Impl` |
| `0x743680` | `0x343680` | `LoadSaveManager_SaveWorld` |

For this image:
~~~text
RVA = VA - 0x400000
runtime address = actual module base + RVA
~~~
PE file offset is another coordinate, resolved by the section table. It should not be confused with VA or RVA, even when values ​​coincide.

### The table that corrected the identifications

Pairs are two 32-bit words:
~~~text
[function pointer][name pointer]
~~~
| Table entry | Function | Name |
|---|---|---|
| `0x11601D8` | `0x743050` | `LoadSaveManager_CreateLoadSaveFileInfo_Impl` |
| `0x11601E0` | `0x742A50` | `LoadSaveManager_SaveGame_Impl` |
| `0x11601E8` | `0x742AA0` | `LoadSaveManager_ResetSaveLocation_Impl` |
| `0x11601F0` | `0x742AC0` | `LoadSaveManager_LoadGame_Impl` |
| `0x11601F8` | `0x743680` | `LoadSaveManager_SaveWorld` |
| `0x1196120` | `0xEC1180` | `GameUtils_TransitionToLoadWorldImpl` |

The old reading associated the name with the following function. Thus, `SaveGame` and `SaveWorld` were called as if they were `CreateLoadSaveFileInfo` and `LoadGame`. The returns from these tests did not validate the autoload.

### Option parser
~~~text
CommandLine.FindSwitch("worldFile")
  -> GameUtils.GetCommandLineSwitch
  -> ScriptCore / GameUtils_GetCommandLineSwitch
  -> consulta ao parser nativo
~~~
The parser in `0x58CD70` recognizes `:` and `=` separators in static parsing. The query goes through `0x58A930`, `0x58B880` and `0x58C380`.

**Running tested syntax:** `-worldFile:"Sunset Valley.sims3"`.

The form with `=` has not been tested. It was also not validated as equivalent to the form `-worldFile "Sunset Valley.sims3"` with a value in a separate argument.

### String representation in the native border

Managed metadata declares `marshal(lpwstr)`. On the observed host, the conversion of these entries goes through a vtable method at `+0x58`. The implementation in `0xD71000` returns the argument shifted by eight bytes.

This explains why manually passing a regular UTF-16 pointer did not reproduce the expected representation: adding eight bytes to this text would start reading four UTF-16 characters forward.

The complete layout of the string object has not been established. You should not generalize the offset to all P/Invoke nor automatically assign it to Mono or standard CLR.

The final solution lets the parser and game runtime provide the argument.

## 7. What failed and what we learned

### 7.1. Logical name is not the name of the save folder

`Sunset Valley_0x0859db3c` identifies the world file within the save. The actual value captured for the payload was `Sunset Valley.sims3`.

### 7.2. Low-level API is not a replacement for full transition

The button's managed path arrives at `GameUtils.TransitionToLoadWorld` after preparing `GameStates` and `ToInWorldState`. `LoadSaveManager` is part of the system, not the entire operation.

### 7.3. The table was being read offset

The wrong association between function and name caused the first attempts to use save routines. A string next to a function is not proof that that function implements the name.

### 7.4. Non-zero handle does not prove that the save opened

A handle can only indicate that a structure or reference has been created. It doesn't prove that the right world and Live interface are usable.

### 7.5. Zero return was not proof of async success

There was a previous incorrect conclusion that `0` would support async success. The execution used as evidence had received clicks and was not a clean demonstration. This conclusion was withdrawn.

The current result is based on two reruns without clicks; one of them also registered the correct load routine returning `1`.

### 7.6. Loading native state too soon left splash screen stuck

An experiment redirected the menu request to the native world state. The load returned `1`, but the home screen remained with a full bar.

This showed that accepting save in native code is no substitute for managed preparation, home screen exit, and readiness callbacks.

`native/autoload_transition_hook.cpp` and Frida scripts from this attempt are experimental. They are not used by the final launcher. Compiling this hook is not necessary to open the save.

### 7.7. Initialization is not necessarily the click handler

A write to global state during initialization was interpreted as the button action. A subsequent test did not confirm this link.

The useful trace happened to observe few functions from the real flow, such as `0xAACCE0`, `0xAB14B0` and their callers.

### 7.8. Instrumenting too many calls contaminated the test

Instrumentation of hundreds of read instructions contaminated an execution. Focused collection produced more useful evidence.
The manual chain led from `0xEC7140` to calls `0xAACCE0` and `0xAB14B0`. Investigation of the callers revealed the state transition and guided the search in IL.

### 7.9. Additional memory is no substitute for finding the correct entry

The observed Ghidra had `-Xmx6144M`, 6GB heap ceiling. The full analysis was cumbersome; canceling the import repeatedly discarded the temporary base job.

JVM heap, Node heap, and heap of an REA regex worker are different limits. Increasing the regex worker does not increase Ghidra's memory.

The solution came from a combination of managed IL, correct native table and observation by REA/Frida. It did not depend on a complete analysis of the entire executable in Ghidra.

Temporary changes to REA regex and decompilation limits have been reverted.

## 8. Tools and function of each

| Tool | Role |
|---|---|
| REA MCP 6.8.0 | Target identity, sessions and instrumentation Frida with structured evidence. |
| Ghidra 12.1.4 | Native static analysis; complete importation remained costly and was not a requirement for the final result. |
| Frida via REA | Arguments, returns, backtraces and observation of the actual transition. |
| `ildasm.exe` 3.5.30729.1 already installed | Reading the IL of assemblies, including `MainMenuState.Startup`. |
| `dumpbin` 14.44.35228.0 already installed | Focused disassembly of parser and native routines. |
| Node Scripts | PE reading, name/address association and launcher implementation. |
| Computer Use | Manual reference loading and visual inspection; no clicks in the final two runs. |

Static analysis establishes the existing branches in the code. The Live mode run and image confirmed the behavior for this target and save.

## 9. Final validation

| Execution of 10/30/2026 | Startup | Instrumentation | Manual input to open save | Result |
|---|---|---|---|---|
| PID `21040` | Direct command with `worldFile` | Frida saw REA as an observer; no autoload DLL. | Zero clicks or keystrokes. | Home, Andrews family, and Live controls visible. |
| PID `8772` | `node .\scripts\start-one-autoload-test.js` | No Frida and no autoload DLL. | Zero clicks or keystrokes. | Same save and Live interface visible. |

On first run:
~~~text
built-in-worldFile-transition
    save = Sunset Valley.sims3
    tid  = 19632

builtin-native-load-start

builtin-native-load-result
    result = 1
~~~
The visual captures were recorded in the tools conversation. An independent screenshot file was not created as part of this evidence.

Structured registration:

`artifacts/autoload-worldfile-proof.json` (local evidence, outside of Git)

Evidence ID: `ev_0b808aeac781efef56ad03133c94c65289e9d68d96479eeb8528c2139767b374`.

The isolated Frida record does not contain the hash of the artifact or inform the architecture. The identity of `TS3W.exe` was verified separately. These limitations must remain in the original JSON.

PIDs are historical. They should not be used to terminate processes in future tests.

The instances were closed at the end; Frida sessions and Ghidra's heavy analysis were closed, with verification of game/analysis processes in the cleanup.

## 10. Acceptance Criteria for Repeat

1. Confirm that there is no other `TS3W.exe` open.
2. Confirm the save folder in the chosen profile.
3. Run the script from an instance.
4. Check the actual process command, including quotes and `worldFile`.
5. Do not click on save or confirm dialogues to “help” the test.
6. Wait for initialization and loading of the world.
7. Confirm home/family and Live controls in the correct window.
8. End the test run after recording the result.

Reaching the menu while waiting for selection is an autoload failure in this execution. A subsequent click does not turn this into launcher success.

Staying indefinitely on the home screen with the bar full is also not a success, even with positive native feedback.

The strongest confirmation is to retry through the final launcher without research instruments and get the save playable without intervention.

## 11. Files for maintenance

| File/folder | Role |
|---|---|
| `tools/game-startup.js` | Save resolution, arguments and common environment. |
| `tools/start-two-games.js` | Multiplayer launcher using `worldFile`. |
| `scripts/start-one-autoload-test.js` | Controlled repetition of an instance. |
| `Start-TS3-Multiplayer.cmd` | Existing multiplayer shortcut. |
| `tools/game-startup.test.js` | Testing arguments, environment and save resolution. |
| `INVESTIGATION.md` | General index and current result. |
| `scripts/managed-flow-findings.md` | Detailed signatures, tokens and references. |
| `scripts/managed-flow-inspect.js` | Reproduction of IL dumps and clippings. |
| `scripts/managed-flow-native-table.js` | Native GameUtils inputs. |
| `scripts/map-native-loadsave.js` | LoadSaveManager table. |
| `artifacts/autoload-managed/` | Derived IL/RES dumps. |
| `artifacts/autoload-worldfile-proof.json` | Evidence of the first final execution. |
| `native/autoload_hook.cpp` and `native/autoload_transition_hook.cpp` | Historical experiments, outside the final flow. |

IL/RES dumps have been moved to `artifacts/autoload-managed/`, a folder ignored by Git. They remain available locally, but are not automatically versioned.

`managed-flow-inspect.js` has been adjusted to generate new dumps in this folder. Some comments from old dumps still record the previous source path. IL offsets and line numbers of extracted content were preserved.

Additional technical report:

[scripts/managed-flow-findings.md](../scripts/managed-flow-findings.md)

## 12. Code checks

From the root:
~~~powershell
node --test .\tools\game-startup.test.js
node --check .\tools\game-startup.js
node --check .\tools\start-two-games.js
node --check .\scripts\start-one-autoload-test.js
git diff --check
git status --short
git diff
~~~
The three tests check:

1. The exact `-worldFile:"Sunset Valley.sims3"` argument.
2. Deleting old variables in the child environment, preserving the test profile.
3. Resolution of the folder in the chosen profile and rejection of non-existent saves.

These tests do not open the game. Protect the launcher assembly; the full behavior was validated at runtime.

The checkout had many files not yet tracked by Git. Therefore, `git diff` and `git diff --check` alone do not demonstrate validation of all new files.

## 13. Limits of the result

- Validated on this executable hash and save `Sunset Valley.sims3`.
- Not validated on other versions, distributions, executables or macOS.
- Does not eliminate all loadings.
- Does not revalidate the simultaneous host/guest opening in this round.
- The folder check is not a complete check of the integrity of the save.
- Autoload does not implement multiplayer synchronization nor does it create a network session within the save.
- The final solution did not require reinstalling dependencies, changing Windows policies, or changing the executable.
- There was no commit or push as part of this implementation.

## 14. How to find the solution in another build

1. Identify the executable and record its hash.
2. Inspect `MainMenuState.Startup`, `GameStates` and `ToInWorldState` in the startup assemblies.
3. Search for `CommandLine.FindSwitch` and check the `worldFile` branch.
4. Check suffix, metadata, scheduled status and removal from the home screen.
5. Check native parser and quote/separator syntax if necessary.
6. If you need instrumentation, observe few entries and distinguish VA, RVA and file offset.
7. Test with one instance and without manual intervention.
8. Repeat for the final launcher without Frida before completing.

The central discovery is: **the game already knows how to directly open a save folder via the `worldFile` option, performing the managed preparation that the interface needs.**
