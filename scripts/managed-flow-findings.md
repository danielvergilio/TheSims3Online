<!-- project-agility-rule -->
Permanent rule: act quickly, avoid overengineering, reuse what exists and validate in a focused way; deepen with REA/Ghidra only when necessary. See AGENTS.md and NRAAS-REFERENCE.md in the project root.

Local static analysis: main menu -> save selection -> load

Final solution: use worldFile's built-in autoload, preserving the managed initialization flow.
```text
TS3W.exe -w -worldFile:"Sunset Valley.sims3"
```
Validation by the main agent: PID 21040 arrived at home, family and Live controls without clicks; the REA observer recorded EC1180 with the correct name and AB14B0 returning 1. A second run, PID 8772, repeated the result through the Node launcher, without Frida, without autoloading DLL and without mouse/keyboard input. Both were closed when validation was completed. The derived IL/RES dumps are in `artifacts/autoload-managed/`; the line numbers below remain valid within these files. The ancient paths in the dumps' opening comments record the historical origin of the extraction.

MainMenuState.Startup(), MethodDef 0x06009075, implements autoload on first entry (mCount == 0):

- IL_001e/IL_0023: CommandLine.FindSwitch("worldFile").
- IL_00ba/IL_00c0: requires first entry and non-null value.
- IL_00d4: remove quotes from the ends with Trim(char[]).
- IL_00de/IL_00e8: ToLower().EndsWith(".sims3").
- IL_00ef-IL_010a: creates SaveGameMetadata, assigns mSaveFile and calls IMainMenuModel.GetSaveFileDetails(ref metadata).
- IL_0116: calls GameStates.TransitionToGameStateToInWorld(name, metadata, LiveMode=0, force=true), token 0x0600920F. The return from GetSaveFileDetails is discarded in this inline path.
- IL_011b: jumps to IL_01ae, without creating the GameEntryMainMenu layout of the IL_018f branch.
- IL_01bc: calls GameUtils.RemoveStartupScreen(). The MainMenuState state performs its initialization even when the visual menu is dismissed.

Evidence: managed-flow-extracted-Sims3_Gameplay_MainMenuState.il:21, :49, :108, :130, :144 and :216. The chain supports autoload without click/Enter; User-supplied visual validation confirms this behavior for the tested save.

Screen initialization and closing have two distinct paths:

1. Gameflow.GameflowOnStartupApp(object, EventArgs), token 0x06001CBF, calls TransitionToGameStateStartupApp(), token 0x0600920E. This schedules ToMainMenu=1. ToMainMenuState.Startup(), token 0x06009059, registers OnEnterNotInWorld and calls TransitionToNotInWorld(). The OnEnterNotInWorld() callback, token 0x0600905B, schedules MainMenu=2 if there is no other pending state. MainMenuState.Startup() finally calls RemoveStartupScreen(). References: Gameflow.il:1021; GameStates.il:7394; ToMainMenuState.il:21 and :56; MainMenuState.il:216.
2. ToInWorldState.Startup(), token 0x0600907D, registers load events before native input and runs PreWorldInitializers. OnWorldLoadFinished(), token 0x06009082, schedule SceneReadyTask(0x200000, InWorld=4). The task waits for frame, detailed batches, and scene readiness before GotoState(4). InWorldState.Startup() runs PostWorldInitializers and moves on to substates/UI. The managed loading screen uses LoadingScreenController.Unload()/OnTick()/UnloadNow(), including HudModel.LoadingScreenDisposed(). References: ToInWorldState.il:132, :270 and :28; InWorldState.il:223 and :419; LoadingScreenController.il:333, :378 and :1985.

LoadingScreenController.LoadSaveGameLoadingScreen(SaveGameMetadata), token 0x060013F9, returns immediately if sLayout != null (IL_0005), before updating the metadata. This is distinct from removing the splash screen: GameUtils.RemoveStartupScreen(), token SimIFace 0x06000CBF, delegates to ScriptCore.GameUtils.RemoveStartupScreen(), token 0x06000B35, which calls P/Invoke GameUtils_RemoveStartupScreen(), token 0x06000ADE. A successful native load is not enough to prove that these managed steps occurred.
Syntax and parser binding, statically checked in the local executable:

- CommandLine.FindSwitch(string flag), token 0x060016F1, only forwards to GameUtils.GetCommandLineSwitch(string), token 0x06000C96; does not do managed parsing. ScriptCore.GetCommandLineSwitch(), token 0x06000B14, calls P/Invoke GameUtils_GetCommandLineSwitch(), token 0x06000ABD.
- The executable's {function,name} table confirms GameUtils_GetCommandLineSwitch at VA 0xEC2730 (entry VA 0x11961D8), GameUtils_TransitionToLoadWorldImpl at 0xEC1180 (entry 0x1196120), and GameUtils_RemoveStartupScreen at 0xEC0F10 (entry 0x11962E0).
- EC2730 forwards the query to 0x58A930, which queries the global object [0x11CDD00] for 0x58B880 and calls 0x58C380. This looks for value in option structures.
- The parser at 0x58CD70 assembles the separators '=' (0x3D) and ':' (0x3A) at 0x58CDA0/0x58CDA5, looks for both in the argument and divides into name/value by 0x4F4610. At 0x58CED5-0x58CEDB recognizes the leading '-'. At 0x58D06E registers the pair by 0x58C9D0, used by the same query structures.
- Thus, -worldFile:"Sunset Valley.sims3" matches the parser and has been validated by the user. '=' also appears as a separator in static analysis; was not tested on this task. No equivalence has been established with the value form in a separate argument.
- Local native evidence: managed-flow-native-ec2730-ec27e0.asm.txt, managed-flow-native-58a930-58aaa0.asm.txt, managed-flow-native-58c380-58c590.asm.txt and managed-flow-native-58cd70-58d0f0.asm.txt. Generated with dumpbin /disasm:bytes /range, without running TS3W.exe. scripts/managed-flow-native-table.js reproduces the three table entries.

The managed path identified in the DLLs is:
```text
Sims3.UI.GameEntry.MainMenu.OnSaveItemSelect(ItemGrid, ItemGridCellClickEvent)
  -> mSaveItem = itemClicked.mTag as SaveGameMetadata; mbSavedGameMode = true
  -> OnSavedGamesPlayButtonClick(WindowBase, UIButtonClickEventArgs)
  -> Simulator.AddObject(OneShotFunctionWithParams(SavedGameTask, sender))
  -> SavedGameTask(object)
  -> Sims3.Gameplay.UI.MainMenuModel.LoadAndTransitionToSaveGame(string, SaveGameMetadata)
  -> GameStates.TransitionToGameStateToInWorld(saveFile, metadata, LiveMode, false)
  -> GameStates.GotoState(GameState.ToInWorld = 3)
  -> StateMachine.SetNextState(3)
  -> ToInWorldState.Startup()
  -> Sims3.SimIFace.GameUtils.TransitionToLoadWorld(GameStates.LoadFileName)
  -> ScriptCore.GameUtils.TransitionToLoadWorld(string worldFile)
  -> GameUtils_TransitionToLoadWorldImpl(LPWStr worldFile)
```
This thread describes calls and the scheduled state in the IL. It is not an observation of execution. The state machine tick is required between SetNextState and Startup. The true value returned by the model indicates that metadata validation has passed and the transition has been requested; does not prove that the charge has finished.

The UI class has the full namespace **Sims3.UI.GameEntry.MainMenu**, in UI.dll. The concrete implementation of the model is **Sims3.Gameplay.UI.MainMenuModel**, in Sims3GameplaySystems.dll. The load entry found is GameUtils.TransitionToLoadWorld; There is no call to LoadSaveManager.CreateLoadSaveFileInfo/LoadGame on this managed thread. The later native chunk can make other calls that are not established by this IL.

The registration of handlers is explicit in MainMenu.il:829-844: ItemClicked -> OnSaveItemSelect (IL_05ab), ItemDoubleClicked -> OnSaveSelectAndPlay (IL_05c2).

Subscriptions and calling points:

| Method | Token MethodDef | Local evidence / IL |
|---|---|---|
| private void MainMenu.OnSaveItemSelect(ItemGrid sender, ItemGridCellClickEvent itemClicked) | 0x06001070 | managed-flow-extracted-Sims3_UI_GameEntry_MainMenu.il:6026; IL_0025 mbSavedGameMode arrow; IL_0040 writes mSaveItem |
| private void MainMenu.OnSavedGamesPlayButtonClick(WindowBase sender, UIButtonClickEventArgs eventArgs) | 0x0600105E | same IL:5427; IL_0037 mounts SavedGameTask; IL_0048 calls Simulator.AddObject |
| private void MainMenu.SavedGameTask(object obj) | 0x0600105D | same IL:5286; IL_0109 arrow OptionsModel.SaveName; IL_0125 calls LoadAndTransitionToSaveGame(mSaveItem.mSaveFile, mSaveItem) |
| private void MainMenu.OnSaveSelectAndPlay(ItemGrid sender, ItemGridCellClickEvent itemClicked) | 0x06001072 | same IL:6183; IL_006e writes mSaveItem; IL_008e arrow SaveName; IL_00aa calls the same model |
| public final virtual bool MainMenuModel.LoadAndTransitionToSaveGame(string saveFile, SaveGameMetadata metadata) | 0x0600646D | managed-flow-extracted-Sims3_Gameplay_UI_MainMenuModel.il:81; IL_0017 validates GetSaveGameMetadata; IL_0024 calls GameStates |
| public static void GameStates.TransitionToGameStateToInWorld(string filename, SaveGameMetadata metadata, InWorldState.SubState startupState, bool force) | 0x0600920F | managed-flow-extracted-Sims3_Gameplay_GameStates.il:7404; IL_003a calls GotoState(3) when !IsTravelling |
| internal static void GameStates.GotoState(GameState gameState) | 0x06009208 | same IL:7284; IL_000b calls sSingleton.mStateMachine.SetNextState(gameState) |
| public virtual void ToInWorldState.Startup() | 0x0600907D | managed-flow-extracted-Sims3_Gameplay_ToInWorldState.il:132; IL_006f reads LoadFileName; IL_0074 calls GameUtils.TransitionToLoadWorld |
| public static void SimIFace.GameUtils.TransitionToLoadWorld(string worldFile) | 0x06000C86 | managed-flow-extracted-Sims3_SimIFace_GameUtils.il:519; IL_0006 calls gGameUtils.TransitionToLoadWorld(worldFile) |
| public final virtual void ScriptCore.GameUtils.TransitionToLoadWorld(string worldFile) | 0x06000AEF | managed-flow-extracted-ScriptCore_GameUtils.il:439; IL_0001 calls P/Invoke 0x06000AA4 |
| private static extern void ScriptCore.GameUtils.GameUtils_TransitionToLoadWorldImpl(string worldFile) | 0x06000AA4 | same IL:79; pinvokeimpl("Sims3Common.dll" winapi), marshal(lpwstr), preservesig |

The paths in the table are relative to the folder for this report. These are lines of IL derived from the DLLs, not lines of original source code.

Preconditions observed:
- Simple selection: sender.SelectedItem >= 0; mTag needs to be valid SaveGameMetadata for the later path. Simple selection does not start charging.
- Play button: mDiskChecking == false and mPopupNotLoggedIn == false. In the save path, mbSavedGameMode == true and SavedGameTask requires mSaveItem != null. The event is marked Handled when a disk check is in progress.
- SavedGameTask may display login warning; allows to continue if already logged in, service unavailable, RequireLoginBeforeLoad option not zero, or choice to continue in the dialog. The choice to return aborts.
- OnSaveSelectAndPlay requires itemClicked.mWin.Enabled, !mDiskChecking and sender.SelectedItem >= 0. If not logged in and the option does not suppress the warning, schedules ShowNotLoggedInWindowTask(false); this continuation uses the already selected mSaveItem. The direct branch assumes valid mTag and does not test mSaveItem against null before reading mSaveFile.
- Model: saveFile.Length > 0 and UIManager.GetSaveGameMetadata(saveFile, out string, out UIImage, out UIImage) == true. saveFile null is not handled: reading Length requires non-null string. The model does not validate metadata against null.
- GameStates.TransitionToGameStateToInWorld does not repeat save validation or test the current state. Requires sSingleton and mStateMachine initialized to GotoState; SetNextState only schedules a state that FindStateById finds. The registered state and cycle of the machine are necessary to reach Startup.
- Startup registers the four load events, pauses via Gameflow.SetGameSpeed(0, 0), runs PreWorldInitializers and then calls GameUtils.TransitionToLoadWorld. gGameUtils needs to be initialized. The Gameflow function observed in this excerpt controls speed, it does not select the save.

Arguments and fields before native input:
```csharp
// C# representation of the MainMenuModel IL_0024 call site, not executed code.
GameStates.TransitionToGameStateToInWorld(
    saveFile, metadata, InWorldState.SubState.LiveMode /* 0 */, false);
```
| GameStates static field | FieldDef Token | Value in menu path | Write IL at 0x0600920F |
|---|---|---|---|
| sLoadFileName | 0x04005A35 | filename = mSaveItem.mSaveFile | IL_0001 |
| sIsNewGame | 0x04005A36 | false | IL_0007 |
| sForceStateChange | 0x04005A38 | false | IL_000d |
| sSaveGameMetadata | 0x04005A39 | metadata = mSaveItem | IL_0013 |
| sWorldFileMetadata | 0x04005A3A | null | IL_0019 |
| sStartupState | 0x04005A3B | LiveMode = 0 | IL_001f |
| sIsAFreshGame | 0x04005A44 | false | IL_0025 |

get_IsTravelling (0x0600919D) reads sIsChangingWorlds (0x04005A41), as per GameStates.il:761. If true, the method schedules TravelArrival=10 in IL_0033; otherwise, ToInWorld=3 in IL_003a. The ToInWorldState constructor uses 3/3 IDs, as per ToInWorldState.il:100. The GameState and InWorldState.SubState values are contained in the full Sims3GameplaySystems dump, lines 1475189 and 1483051.

Origin and type of name/strid:

- MainMenu.InitSaveGameMetadata (0x0600104D) enumerates WorldFileSearch(1) and copies the returned string to SaveGameMetadata.mSaveFile, without transformation: MainMenu.il:3075-3093, IL_0036. The string goes through mSaveItem.mSaveFile -> saveFile -> sLoadFileName -> GameUtils.worldFile without concatenation or conversion at these callsites.
- In this route, the native input receives worldFile as LPWStr (zero-terminated UTF-16). There is no managed conversion of this argument to integer ID or to LoadSaveFileInfo.NativeHandle.
- The name **strid** belongs to the separate API ScriptCore.LoadSaveManager.CreateLoadSaveFileInfo(string strid), token 0x06000F34. IL_0001 calls LoadSaveManager_CreateLoadSaveFileInfo_Impl(string marshal(lpwstr) strid), token 0x06000F0F, which returns uint32; IL_0006 encapsulates this handle in LoadSaveFileInfo. Evidence: managed-flow-extracted-ScriptCore_LoadSaveManager.il:110 and :495.
- ScriptCore.LoadSaveManager.LoadGame(LoadSaveFileInfo info), token 0x06000F38, reads info.NativeHandle in IL_0001 and calls LoadSaveManager_LoadGame_Impl(uint32 h), token 0x06000F12, in IL_0006. Return bool marshal(int8). Evidence: same file:124 and :546.
- The strid value passed to the separate CreateLoadSaveFileInfo API was not observed in this analysis. There is no evidence to replace worldFile with the UI caption or to calculate a numeric ID.

Corroboration with REA evidence already saved, without consulting the shared session:

- artifacts/managed-boundary.json:37991-38000 confirms ScriptCore.GameUtils.TransitionToLoadWorld, caller token 0x06000AEF, calling GameUtils_TransitionToLoadWorldImpl, token 0x06000AA4, in IL offset 1.
- artifacts/load-evidence-functions.json:8-10 contains MOV EAX,[0x011d4bbc]; RET to 0x7692b0. Your pseudocode at :93635 reads this global; no TLS access appears in this getter. Evidence ID ev_1b9360e13ad38eec8dbb99f294265b48ff2d3c963ac5fb0eb7fc758c5bff666d. This does not, by itself, bind any native address to the transition P/Invoke.

User-supplied runtime information, not reproduced or verified live in this analysis:

- Table {function,name} in VA 0x11601d8: Create=0x743050; LoadGame=0x742ac0; the old addresses were SaveGame/SaveWorld.
- Manual load: name Sunset Valley.sims3, AACCE0 and sequence EC7216 -> AB14B0 / EC7226 within EC7140.
- Wrapper EC1180 receives runtime string, uses host vt+58, gets wchar* in return+8, reads machine at [0x11ff7ac] and calls EC7540. This builds GameStateInWorld (vt=0x10f4738, +0x10 name, +0x0c machine) and EC5110 schedule ID 0x28d6958.
- The Sunset Valley.sims3 value is compatible with the worldFile argument that the IL passes intact. The association of EC1180 with GameUtils_TransitionToLoadWorldImpl was then confirmed by the user and also statically reproduced in the local executable table. The native ID 0x28d6958 is not the managed enum GameState.ToInWorld=3.

Identity of analyzed assemblies (SHA-256):

| Assembly in artifacts/references | Extracted corresponding | SHA-256 |
|---|---|---|
| UI.dll | artifacts/gameplay/F7C3ADE896D4E765.dll | 212c119ecb7e57d72e4340975fd2cc17e6a6c9ae06d4a4e6aa9a63bdfe90c1f5 |
| Sims3GameplaySystems.dll | artifacts/gameplay/03D6C8D903CE868C.dll | 1e323c53399b18cc1fadb1b4a737534904f5eefd97c4b75cdff31dbfe8bb9ac5 |
| SimIFace.dll | local reference | f810e3c2e8bed69c70eb8467b0e579fac7e06034d6002acab845a03c309922e8 |
| ScriptCore.dll | local reference | d819df03e3e6d28c5c79334f7a69d92cef80fe6a98411d1f98f21b6169677f68 |

Tool: ildasm.exe 3.5.30729.1 existing in the environment, /text /utf8 /tokens /noca /nobar. scripts/managed-flow-inspect.js produces the dumps and clippings while preserving tokens and offsets. There was no MCP REA call, game execution, launcher/hook change, commit, push or installation of dependencies.

For the native snippets, dumpbin 14.44.35228.0 existing in BuildTools was used. TS3W.exe read from disk: SHA-256 10b2423e2368e161774462b0ef1960231ad0af298d564a7bb6a6e78c5e880609, ImageBase 0x400000. Native addresses in this report are VAs in this image, not RVAs.
