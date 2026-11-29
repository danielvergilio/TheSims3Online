<!-- project-agility-rule -->
Permanent rule: act quickly, avoid overengineering, reuse what exists and validate in a focused way; deepen with REA/Ghidra only when necessary. See AGENTS.md at the project root and docs/NRAAS-REFERENCE.md.

# TS3W.exe arguments — catalog extracted from the game

Analysis of 10/30/2026. **239 distinct names**, bringing together native and managed queries, and **24 families of indexed names**. Spellings that differ only in case are grouped together.

**Scope:** This is the list of names retrieved from the local executable and the ten extracted assemblies. Managed coverage has been fully verified; the native one includes direct queries and revised tables, with gaps explained at the end. It is not a claim that all options work in this installation nor that there are no other dynamic names.

Practical application and decisions for the mod: [MULTIPLAYER-OPTIONS.md](MULTIPLAYER-OPTIONS.md).

## Use that has already worked
```text
TS3W.exe -w -worldFile:"Sunset Valley.sims3"
```
Only `worldFile` with an existing save and `w` have previous validation in real execution. The other results below are static; were not activated en masse. The complete autoload is in [DIRECT-SAVE-STARTUP.md](DIRECT-SAVE-STARTUP.md).

## How the parser works

- `0x58B65B` calls `0x58CD70` with the `Config` section, after loading the `.ini` files. Command line values ​​go into this section.
- The parser separates key and value by `:` or `=` and removes a leading `-`. The proven form with spaces is `-worldFile:"Sunset Valley.sims3"`. It has not been demonstrated that `-chave valor`, `/chave` or `--chave` are equivalent.
- Accessors normalize section/key names to `0x455930`, which calls `tolower` imported from MSVCR80.dll. ASCII spellings that differ only in case refer to the same key. Values ​​can have their own case-sensitive comparisons.
- The boolean getter `0x58AAD0` recognizes `true`, `1` and empty value as true; `false` and `0` as false. Other consumers just test that FindSwitch returns non-null: in these, writing `:false` still leaves the key present.
- There is no closed enumeration of names in the parser: it writes key/value pairs. A name only produces behavior if some component queries it. Mods and other assemblies can add consumers.

## Options with examined purpose

“Presence” means that the consumer tests the existence of the key. The description is limited to the branch examined; conditions of other modes and resources continue to apply.

| Argument | Value / form | Behavior found |
|---|---|---|
| `-allscripts` | directory | Fallback root of script sets. systemscripts and gameplayscripts can replace it per set. |
| `-AssertOnRetestingDnPNodes` | presence | Enables sAssertWhenRetestingRemovesNodes in DreamsAndPromisesManager. |
| `-autonomy` | text; off is used by the game itself | Passed on to SetAutonomy; when not empty also avoids restoring the option saved in AutonomyManager.Startup. |
| `-camfly` | text | Queried in the native startup fly-through branch. |
| `-campos` | x,y,z | Position vector; cross between native code and managed camera restore. |
| `-camtarget` | x,y,z | Target vector; used with fields for SetPositionAndTarget. |
| `-cas` | presence | Without worldFile, MainMenuState uses buildMode_test_venkat.world. This query alone does not prove a direct entry into the CAS editor; the existence of the test world has not been confirmed. |
| `-CASRenderTargetSize` | whole | Texture size used in CASLogic.SetDefaultBuilderValues. |
| `-ccenable` | content flow text | Select content enable/disable. |
| `-ccinstall` | content flow text/list | Selects content installation and the corresponding interface. The full value protocol has not been tested. |
| `-ccinstautoclose` | presence | Calls IContentManagerModel.Exit when the installation finishes. |
| `-ccuninstall` | content flow text/list | Select content uninstall. The full value protocol has not been tested. |
| `-createObjectDefault` | comma separated list | Configures the sMedatorInstances list of the terrain object creation command. |
| `-DebugCrapUi` | presence | Selects the CASPetCreationDEBUG interface on CAS branches. |
| `-DebugLoadScreen` | presence | Enables interactive screen debug fields when interactive screen conditions are met. It does not eliminate the burden of the world. |
| `-DefaultResolution` | resolution text | Standard resolution shared config; also consulted by the UI. |
| `-defaultWorld` | name of the world | Changes the default world choice in menus; It is not equivalent to autoloading a save. |
| `-disableInGameAds` | boolean | Next to Impressions/Disable, it controls a field for enabling the ad service at startup. It does not prove blocking of all online services. |
| `-disablestoryprogression` | presence | Prevents Initialize from calling SetMode(Enabled). The new instance starts in 0/Disabled mode. Does not block subsequent UI or command calls to SetMode. |
| `-editInGameMode` | boolean/presence according to consumer | Select the editing mode in the game; It is also consulted when registering commands and enabling testing cheats. |
| `-eigpauseoverride` | presence | Allows you to bypass the pause restriction of editInGameMode in SetGameSpeed. |
| `-enableCABEditing` | presence | Selects a Sim part debug branch in CAS. |
| `-enableLifeEventLightweightMode` | boolean in text | ParseBool sets sIsLifeEventLightweightModeOn when the value is non-empty. |
| `-enableLifeEvents` | boolean in text | ParseBool sets sIsLifeEventManagerEnabled when the value is non-empty. |
| `-enableLifeEventSharing` | boolean in text | ParseBool sets sIsLifeEventSharingEnabled when the value is non-empty. |
| `-enablespawnerwarnings` | presence | Enables ObjectSpawner.EnableSpawnerWarnings. |
| `-f` | presence | Requests full screen; is consulted before w. |
| `-ForceShowSaveDialog` | presence | Force name pick branch on synchronous save. |
| `-gameflow` | managed type,assembly | Overrides the gameflow type; native default Sims3.Gameplay.Gameflow,Sims3GameplaySystems. |
| `-gameplay` | path/text | Override of the gameplay path consulted by Environment and the native engine. |
| `-gameplayscripts` | directory | Root used for gameplay.package and Gameplay/GameplayData.package. Another consumer also uses it for Jazz/JazzData.package. |
| `-hideTNS` | presence or text | Defines NotificationManager.mSuppress; only the exact text false disables suppression when the key is present. |
| `-ignoreMods` | presence | Avoid Mods Resource.cfg include branch. |
| `-l` | language identifier | Override of language consulted in localization and audio; Accepted values ​​depend on installed features. |
| `-localChallengeTest` | presence | Changes branches of reconciliation and manifesto of local challenges. |
| `-MT` | boolean | Forces the multithreading indicator queried at 0xec9c8e to be true. |
| `-nocc` | presence | Referred to in the configuration of the installed content service. |
| `-nodialogs` | presence | Sets ModalDialog.EnableModalDialogs to the absence of the option. Changes all modal dialogs reached by this mechanism. |
| `-NoGameEntry` | presence | Causes GameEntryLive to return false, subject to the method's other conditions. Does not select a save. |
| `-nomusic` | boolean | Clears the music channel during audio setup. |
| `-NoPlayFlow` | presence | Causes PlayFlowEnabled to return false, subject to the method's other conditions. |
| `-NoRender` | presence | Selects a branch that changes renderer configuration via 0x6E8410/0x6E8430. A server without UI or Direct3D has not been proven. |
| `-nosound` | boolean | Disables audio in the boot branch that queries this option. |
| `-opportunitiesvalidation` | on | Activates OpportunityManager.sDoValidation when the value is on, ignoring box in the comparison. |
| `-r` | widthxheight | Resolution; native parser uses %ux%u, for example 1280x720. |
| `-RenderNoFill` | presence | Writes true to the +0x276 field of the renderer. The full visual effect and performance gain were not measured. |
| `-resetOptions` | presence | Select reset options in display/device setup. |
| `-SaveDnPHistory` | presence | Enables DreamsAndPromisesManager.sSaveHistory. |
| `-saveInGameMode` | boolean | Save branch in edit mode, used by native code. |
| `-script` | class name | Selects the name of the test path script; TestObjects.SimulationTest pattern. The execution of its own class has not been validated. |
| `-ScriptErrorAction` | text | Passed on to ScriptErrorWindow.SetDefaultAction; the set of actions was not validated in execution. |
| `-season` | enum name Season | If the conversion is valid and differs from the current season, call ForceStartSeason. Requires the station system. |
| `-showVacationWorlds` | presence | Consulted when filtering vacation worlds in the menu list. |
| `-simtest` | presence | Enables the native test indicator at 0x11FFBDC. It does not support a multiplayer server mode. |
| `-SimulatorRandomSeed` | whole | Numeric seed consulted at simulator initialization. |
| `-SimWhileMinimized` | boolean | Avoids adding clock blocking mask 2 by the examined minimization event; local default false. Do not ignore all reasons for pause. |
| `-soaknsave` | optional uint in seconds | Creates AutoSave after loading. Empty or invalid uses 3600. Simulate chooses StopWatch.TickStyles.Seconds=5, changes SaveName and calls SaveGame; Actual cadence and pauses have not yet been tested. |
| `-soaktest` | presence | Queried from the Sims instantiation log. |
| `-SP` | boolean | Selects process affinity with a single CPU bit at 0xec9c2d. |
| `-speed` | integer or GameSpeed ​​name | InWorldState tries to convert integer or enum. Its presence prevents speed changes in SetGameSpeed ​​in the context Gameplay=1; does not generically block User=2 or all contexts. |
| `-ST` | boolean | Forces the multithreading indicator referred to in 0xec9cab to be false. |
| `-systemscripts` | directory | Root used for scripts.package and simcore.package; no value of its own, uses allscripts or the root received by the loader. |
| `-tutorial` | on or off | Force tutorial tips. If not, consult the EnableTutorial option. |
| `-tutorialIntro` | on or off | on makes Completed return false; off returns true. If not, query EnableIntroTutorial. Does not control opening videos. |
| `-verifyDnPUI` | presence | Enables UI checking on DreamsAndPromisesModel changes. |
| `-w` | presence | Requests windowed mode. Validated on autoload. **Validated in execution.** |
| `-worldFile` | name.sims3 or world file | Load the save through the internal flow of MainMenuState.Startup; the save form was validated during execution. **Validated in execution.** |

## Complete inventory of retrieved names
The type below is the **reader type in the code**, not a promise about the final form of use. A string reader can only test for presence. “No interpretation” means the name/query was retrieved, but its full effect was not decompiled; a description was not invented based on the name. JSON preserves all locations, while this table shows the first from each source.

### Content

| Name / spellings | Reading | Evidence |
|---|---|---|
| `ccenable` | string | native `0xeca1a3`; Sims3GameplaySystems `0x06009075` IL_0046 |
| `ccinstall` | string | native `0x588f69`; Sims3GameplaySystems `0x06009075` IL_0030 |
| `ccinstautoclose` | FindSwitch / configuration | UI `0x06000819` IL_0020 |
| `ccuninstall` | string | native `0x588f7b`; Sims3GameplaySystems `0x06009075` IL_003B |
| `disableInGameAds` | boolean | native `0xecb9cb` |
| `ignoreMods` | string | native `0x597621` |
| `nocc` | string | native `0x98cab8` |

### Camera

| Name / spellings | Reading | Evidence |
|---|---|---|
| `CameraSpeedThreshold` | float | native `0xc60c88` |
| `camfly` | string | native `0xec99dc` |
| `campos` | float3 | native `0xec99fb`; Sims3GameplaySystems `0x060090CB` IL_00A3 |
| `camtarget` | float3 | native `0xec9a1d`; Sims3GameplaySystems `0x060090CB` IL_00AF |
| `EdgeScrolling` | boolean | native `0x96b79b` |
| `InvertHorizontalRotation` | boolean | native `0x96b76a` |
| `InvertVerticalRotation` | boolean | native `0x96b782` |

### Diagnosis

| Name / spellings | Reading | Evidence |
|---|---|---|
| `AssertOnRetestingDnPNodes` | FindSwitch / configuration | Sims3GameplaySystems `0x060089AC` IL_0017 |
| `createObjectDefault` | FindSwitch / configuration | Sims3GameplaySystems `0x06003186` IL_0023 |
| `DebugCrapUi` | FindSwitch / configuration | UI `0x06002F79` IL_008E |
| `DebugLoadScreen` | FindSwitch / configuration | UI `0x06001402` IL_0015 |
| `enableCABEditing` | FindSwitch / configuration | Sims3GameplaySystems `0x060037A8` IL_0080 |
| `enablespawnerwarnings` | FindSwitch / configuration | Sims3GameplaySystems `0x06001CBB` IL_007A |
| `localChallengeTest` | FindSwitch / configuration | Sims3GameplaySystems `0x06008932` IL_0005 |
| `MT` | boolean | native `0xec9c8e` |
| `opportunitiesvalidation` | FindSwitch / configuration | Sims3GameplaySystems `0x0600FD65` IL_0005 |
| `resetOptions` | string | native `0xecb43b` |
| `SaveDnPHistory` | FindSwitch / configuration | Sims3GameplaySystems `0x060089AC` IL_0005 |
| `script` | string | native `0xecbeeb` |
| `ScriptErrorAction` | FindSwitch / configuration | Sims3GameplaySystems `0x06001CBB` IL_0066 |
| `simtest` | string | native `0xecbece` |
| `soaknsave` | FindSwitch / configuration | Sims3GameplaySystems `0x0600E6C8` IL_0005 |
| `soaktest` | FindSwitch / configuration | Sims3GameplaySystems `0x060007E9` IL_0005 |
| `SP` | boolean | native `0xec9c2d` |
| `ST` | boolean | native `0xec9cab` |
| `verifyDnPUI` | FindSwitch / configuration | Sims3GameplaySystems `0x0600FFA3` IL_0023 |

### Editing

| Name / spellings | Reading | Evidence |
|---|---|---|
| `editInGameMode` / `editingamemode` | boolean | native `0x8931e0`; Sims3GameplaySystems `0x0600D1DA` IL_0360 |
| `eigpauseoverride` | FindSwitch / configuration | Sims3GameplaySystems `0x06001CB2` IL_0020 |
| `saveInGameMode` | boolean | native `0xc5fe4a` |

### Recording

| Name / spellings | Reading | Evidence |
|---|---|---|
| `VideoCaptureHideUI` | boolean | native `0x9e30d9` |
| `VideoCaptureQuality` | integer | native `0x9e308f` |
| `VideoCaptureSize` | integer | native `0x9e3079` |
| `VideoCaptureTime` | integer | native `0x9e30ae` |
| `VideoPauseDistance` | float | native `0x9d8083` |
| `VideoVirtualLength` | float | native `0x9d80a5` |

### Language

| Name / spellings | Reading | Evidence |
|---|---|---|
| `l` | string | native `0x59c116` |

### Initialization

| Name / spellings | Reading | Evidence |
|---|---|---|
| `allscripts` | string | native `0x7695f0` |
| `cas` | FindSwitch / configuration | Sims3GameplaySystems `0x06009075` IL_00A4 |
| `defaultWorld` | FindSwitch / configuration | Sims3GameplaySystems `0x0601040C` IL_00D7 |
| `gameflow` | string | native `0xec63f9`; Sims3GameplaySystems `0x0600DE16` IL_0099 |
| `gameplay` | string | native `0xec432d`; SimIFace `0x060016FB` IL_0005 |
| `gameplayscripts` / `gameplayScripts` | string | native `0x76960c` |
| `NoGameEntry` | FindSwitch / configuration | Sims3GameplaySystems `0x0600E67B` IL_000B |
| `NoPlayFlow` | FindSwitch / configuration | Sims3GameplaySystems `0x0600E671` IL_000B |
| `systemscripts` | string | native `0x7695fe` |
| `worldFile` | FindSwitch / configuration | Sims3GameplaySystems `0x06009075` IL_0023 |

### Interface

| Name / spellings | Reading | Evidence |
|---|---|---|
| `ForceShowSaveDialog` | FindSwitch / configuration | Sims3GameplaySystems `0x0600C6FC` IL_0234 |
| `hideTNS` | FindSwitch / configuration | UI `0x06000B6F` IL_03AA |
| `nodialogs` | FindSwitch / configuration | Sims3GameplaySystems `0x06001CBB` IL_008C |
| `showVacationWorlds` | FindSwitch / configuration | UI `0x0600104F` IL_0017 |

### Internal

| Name / spellings | Reading | Evidence |
|---|---|---|
| `AllowImpostorUnload` | boolean | native `0xae389a` |
| `AspectRatio` | integer | native `0x96c6fa` |
| `bgworlds` | boolean | native `0x596344` |
| `CASSinglePassShaderEnabled` | boolean | native `0x6f0d10` |
| `CASThumbnailAltCache` | string | native `0xd4b888` |
| `ClearCPC` | boolean | native `0x5ae261` |
| `ClearTCC` | boolean | native `0x5bc7ff` |
| `clearThumbnailCache` | boolean | native `0xd585c1` |
| `cnp` | boolean | native `0x72494e` |
| `ComplexPostProcessEnabled` | boolean | native `0x6e92be` |
| `cpu` | string | native `0xecb46c` |
| `dev` | string | native `0xecb37e` |
| `DisableObjectFading` | boolean | native `0x6de7fb` |
| `DisallowEdgeSmoothing` | integer | native `0x740ead` |
| `DontUsePerlinNoise` | integer | native `0xd6d8c4` |
| `DropTexMipsOnLoad` | integer | native `0x722b97` |
| `emulategpu` | string | native `0xecb14d` |
| `forceRefresh` | boolean | native `0x9388e5` |
| `FrameDBInterpolation` | boolean | native `0x6935cd` |
| `generateThumbnails` | string, boolean | native `0x608599` |
| `gpu` | string | native `0xecb455` |
| `HighRezTranslucency` | boolean | native `0x6e05cb` |
| `IgnoreWorldCache` | boolean | native `0x6cc58c` |
| `InstallationRequired` | boolean | native `0x588e58` |
| `localThumbnails` | boolean | native `0xd5854c` |
| `MaxActiveLots` | integer | native `0xc60c48` |
| `noObjMgrsFile` | string | native `0xc63c07` |
| `noThumbnailCache` | boolean | native `0xd5858c` |
| `PlatformMaxActiveLots` | integer | native `0xc60c60` |
| `refreshPartitions` | string | native `0xb55428` |
| `ReportOldGraphicsDriver` | integer | native `0x740e6d` |
| `SceneQuadTree` | float3 | native `0xec9d4e` |
| `Security` | boolean | native `0x59eb37` |
| `shaders` | string | native `0xecb0f9` |
| `ShaderSkinCompositing` | boolean | native `0x5ec201` |
| `systemmemory` | integer | native `0xecb483` |
| `thumbnailAltCache` | string | native `0xd5855f` |
| `thumbnailDefaultCacheName` | string | native `0xd4b926` |
| `tuningRoofCurves` | boolean | native `0xb9aa68` |
| `UINoAtlas` | string | native `0x7e87be` |
| `UnboundedTCC` | boolean | native `0x5bbbe7` |

### Features

| Name / spellings | Reading | Evidence |
|---|---|---|
| `AssetsJazzSourceDir` | string | native `0x597e15` |
| `AssetsLocalWorkDir` | string | native `0x597edf` |
| `AssetsSourceDir` | string | native `0x597d4d` |
| `AssetsSourceEP10Dir` | string | native `0x7382ed` |
| `AssetsSourceEP11Dir` | string | native `0x7382ed` |
| `AssetsSourceEP1Dir` | string | native `0x7382ed` |
| `AssetsSourceEP2Dir` | string | native `0x7382ed` |
| `AssetsSourceEP3Dir` | string | native `0x7382ed` |
| `AssetsSourceEP4Dir` | string | native `0x7382ed` |
| `AssetsSourceEP5Dir` | string | native `0x7382ed` |
| `AssetsSourceEP6Dir` | string | native `0x7382ed` |
| `AssetsSourceEP7Dir` | string | native `0x7382ed` |
| `AssetsSourceEP8Dir` | string | native `0x7382ed` |
| `AssetsSourceEP9Dir` | string | native `0x7382ed` |
| `AssetsSourceSP1Dir` | string | native `0x7382ed` |
| `AssetsSourceSP2Dir` | string | native `0x7382ed` |
| `AssetsSourceSP3Dir` | string | native `0x7382ed` |
| `AssetsSourceSP4Dir` | string | native `0x7382ed` |
| `AssetsSourceSP5Dir` | string | native `0x7382ed` |
| `AssetsSourceSP6Dir` | string | native `0x7382ed` |
| `AssetsSourceSP7Dir` | string | native `0x7382ed` |
| `AssetsSourceSP8Dir` | string | native `0x7382ed` |
| `AssetsSourceSP9Dir` | string | native `0x7382ed` |
| `code` | string | native `0x597fa6` |
| `codeConfig` | string | native `0x597fb7` |
| `Data` | string | native `0x595697` |
| `DBCacheMaxSizeMB` | integer | native `0x98cadd` |
| `DBCacheSubdirName` | string | native `0x98ca99` |
| `ExportBinSubdirName` | string | native `0x9a7362` |
| `installedContentLibraryPath` | string | native `0x5963b2` |
| `InstalledWorldsSubdirName` | string | native `0x595dc7` |
| `OverrideAudio` | string | native `0x597236` |
| `OverrideEnvIni` | string | native `0x597165` |
| `OverrideUI` | string | native `0x597131` |
| `worldFilesDataPath` | string | native `0x596368` |

### Simulation

| Name / spellings | Reading | Evidence |
|---|---|---|
| `AllowSimIdle` | boolean | native `0x76b67a` |
| `autonomy` | FindSwitch / configuration | Sims3GameplaySystems `0x0600DE16` IL_0085 |
| `CASSimpleHairShaderEnabled` | boolean | native `0x6e9342` |
| `DisableIncompleteScripts` | string | native `0xd776c7` |
| `disablestoryprogression` | FindSwitch / configuration | Sims3GameplaySystems `0x060120DF` IL_00A1 |
| `DynamicAvoidance` | boolean | native `0x84667d` |
| `DynamicAvoidance_FieldLengthPad` | float | native `0x84672b` |
| `DynamicAvoidance_FieldRadius` | float | native `0x8466a0` |
| `DynamicAvoidance_InactiveFieldLength` | float | native `0x8466c3` |
| `DynamicAvoidance_InitialIntersectingFootprintsCheckRadius` | float | native `0x846708` |
| `DynamicAvoidance_MinNonIntersectingDistance` | float | native `0x8466e5` |
| `DynamicAvoidance_StopDistanceMultiplier` | float | native `0x84674d` |
| `enableLifeEventLightweightMode` | FindSwitch / configuration | Sims3GameplaySystems `0x06009996` IL_0041 |
| `enableLifeEvents` | FindSwitch / configuration | Sims3GameplaySystems `0x06009996` IL_0005 |
| `enableLifeEventSharing` | FindSwitch / configuration | Sims3GameplaySystems `0x06009996` IL_0023 |
| `LoadScriptStacks` | boolean | native `0xec9aaa` |
| `NoInactiveIdle` | presence | native `0xeca976` |
| `nopathplan` | boolean | native `0xec997a` |
| `nopathplanload` | boolean | native `0xec99a5` |
| `nopathplanning` | boolean | native `0xec9967` |
| `nopathplanningload` | boolean | native `0xec9992` |
| `ResetScriptState` | boolean | native `0xec9a66` |
| `SaveScriptStacks` | boolean | native `0xec9abb` |
| `season` | FindSwitch / configuration | Sims3GameplaySystems `0x060025CF` IL_0104 |
| `SimulatorRandomSeed` | integer | native `0xd7766d` |
| `SimWhileMinimized` | boolean | native `0x76b3e6` |
| `speed` | FindSwitch / configuration | Sims3GameplaySystems `0x06001CB2` IL_000C |
| `Stroller_MaxIncline` | float | native `0x6540d7` |
| `Stroller_MinimumPathLength` | float | native `0x6540b6` |

### Tutorial

| Name / spellings | Reading | Evidence |
|---|---|---|
| `tutorial` | FindSwitch / configuration | Sims3GameplaySystems `0x0601060E` IL_0005 |
| `tutorialIntro` | FindSwitch / configuration | Sims3GameplaySystems `0x06011454` IL_0005 |

### Video

| Name / spellings | Reading | Evidence |
|---|---|---|
| `ActiveLODLimit` | integer | native `0x5ec539` |
| `AnisoEnabled` | boolean | native `0x6f0cde` |
| `CASLightMapFilteringEnabled` | boolean | native `0x6e9329` |
| `CASLightMapWidth` | integer | native `0x6e9311` |
| `CASRenderTargetSize` | FindSwitch / configuration | Sims3GameplaySystems `0x060038F2` IL_000D |
| `ClipPlaneDistances` | float4 | native `0x96c23c` |
| `ClipPlaneExponent` | float | native `0x96c2a0` |
| `ClipPlaneMapViewDistances` | float2 | native `0x96c278` |
| `ClipPlaneZoomClose` | float | native `0x96c2bd` |
| `ClipPlaneZoomDistant` | float | native `0x96ad3d` |
| `CullUndergroundBuildBuyStructures` | boolean | native `0xae38b3` |
| `DefaultResolution` | raw-query | native `0x58e9f3`; UI `0x06000654` IL_002B |
| `DisablePerPixelFog` | integer | native `0x6e061b` |
| `DisallowL16RTT` | integer | native `0x6e065d` |
| `f` | string | native `0xecb33b` |
| `FogCurveModifier` | float2 | native `0xc12e9d` |
| `FogDistances` | float4 | native `0xc12e5a` |
| `ForceActiveLotObjectsToHighLOD` | boolean | native `0x6e7a00` |
| `ForceHighLODObjects` | boolean | native `0x5ec26a` |
| `ForceMinspecObjectLOD` | boolean | native `0x6e7a0e` |
| `ForceSquarePixels` | boolean | native `0x96b806` |
| `FSAALevel` | integer | native `0x588c17` |
| `InteriorLightProbeCount` | integer | native `0x6aff94` |
| `MapViewShadowMode` | integer | native `0x9638c9` |
| `MaxPaintsPerLot` | integer | native `0xaeb800` |
| `MinSimLOD` | integer | native `0x5ec1eb` |
| `NoRender` | string | native `0xec9e47` |
| `ObjectHiding` | boolean | native `0x6fdbf0` |
| `ObjectSizeCullFactor` | float | native `0x6e7494` |
| `PseudoResolution` | float2 | native `0x6e3053` |
| `r` | string | native `0xecb186` |
| `RenderForceMinspecShaders` | boolean | native `0x6e0602` |
| `RenderNoFill` | string | native `0xec9e2e` |
| `RenderPickDelayReadback` | boolean | native `0x6df178` |
| `RenderPostProcessEnabled` | boolean | native `0x6e928c` |
| `RenderReflectionsEnabled` | boolean | native `0x6e92a5` |
| `RenderShadowMode` | integer | native `0x79b489` |
| `RenderShadowsEnabled` | boolean | native `0x6e05b2` |
| `RenderSimLODDistances` | float4 | native `0x5ec219` |
| `RenderSimTextureSizes` | float4 | native `0x5ec2a5` |
| `RenderSimUseSpecular` | float4 | native `0x5ec427` |
| `RenderTreeAlphaEdges` | boolean | native `0x713591` |
| `RenderTreeGroundLODDistances` | float4 | native `0x713503` |
| `RenderTreeLargeLODDistances` | float4 | native `0x713503` |
| `RenderTreeShrubLODDistances` | float4 | native `0x713503` |
| `RenderTreeSmallLODDistances` | float4 | native `0x713503` |
| `RttSizeLarge` | integer | native `0x5fbb9b` |
| `RttSizeSmall` | integer | native `0x5fbb83` |
| `ShadowColorFormatWorkaround` | boolean | native `0x70bd8f` |
| `ShadowMapAllowNullColor` | boolean | native `0x70bf14` |
| `ShadowMapForceDF16Available` | boolean | native `0x70bf2b` |
| `ShadowMapSize` | integer | native `0x70bed6` |
| `SwarmQuality` | integer | native `0x916509` |
| `TerrainLODBoost` | integer | native `0xc82552` |
| `TerrainLODMode` | integer | native `0xc82504` |
| `texturememory` | integer | native `0xecb49a` |
| `TextureSizeThreshold` | integer | native `0x722bb2` |
| `TrilinearEnabled` | boolean | native `0x6f0cab` |
| `w` | string | native `0xecb357` |
| `WaterReflectionAreaThreshold` | integer | native `0x6e92f2` |
| `WaterReflectionDetail` | integer | native `0x6e05e4` |

### Audio

| Name / spellings | Reading | Evidence |
|---|---|---|
| `AmbientLevel` | float | native `0x8656e6` |
| `AmbientMute` | boolean | native `0x8656c1` |
| `AudioOutputMode` | integer | native `0x865b0d` |
| `AudioQuality` | integer | native `0x865aa5` |
| `FocusMute` | boolean | native `0x865b78` |
| `MusicLevel` | float | native `0xec54b8` |
| `MusicMute` | boolean | native `0xec5490` |
| `nomusic` | boolean | native `0x865bd2` |
| `nosound` | boolean | native `0x867184` |
| `SoundFXLevel` | float | native `0x8656e6` |
| `SoundFXMute` | boolean | native `0x8656c1` |
| `VideoCaptureSound` | boolean | native `0x9e30c4` |
| `VoiceLevel` | float | native `0x8656e6` |
| `VoiceMute` | boolean | native `0x8656c1` |

## Families built in execution

`%d` represents the number that the code formats; should not be typed verbatim. Series are queried sequentially and may stop at the first missing index. They were not expanded to an arbitrary number of arguments.

| Standard | Consumer | Condition/origin |
|---|---|---|
| `data%d` and `data` | `0x5970a2` | Data locations: base name data and dataN indexes, queried on the branch without InstallationRequired. |
| `CfgFullPath%d` | `0x738516` | Sequential full paths, formatted with %d. Also queried at 0x597c1c and allocated by helper 0x595720. |
| `AssetsSourceCfg%d` | `0x7383c9` | Asset prefix concatenated with Cfg%d (0xffe518). Starts at 0; the corresponding Dir must be filled in to enter this loop. |
| `AssetsLocalWorkCfg%d` | `0x7383c9` | Asset prefix concatenated with Cfg%d (0xffe518). Starts at 0; the corresponding Dir must be filled in to enter this loop. |
| `AssetsSourceEP1Cfg%d` | `0x7383c9` | Asset prefix concatenated with Cfg%d (0xffe518). Starts at 0; the corresponding Dir must be filled in to enter this loop. |
| `AssetsSourceSP1Cfg%d` | `0x7383c9` | Asset prefix concatenated with Cfg%d (0xffe518). Starts at 0; the corresponding Dir must be filled in to enter this loop. |
| `AssetsSourceEP2Cfg%d` | `0x7383c9` | Asset prefix concatenated with Cfg%d (0xffe518). Starts at 0; the corresponding Dir must be filled in to enter this loop. |
| `AssetsSourceSP2Cfg%d` | `0x7383c9` | Asset prefix concatenated with Cfg%d (0xffe518). Starts at 0; the corresponding Dir must be filled in to enter this loop. |
| `AssetsSourceEP3Cfg%d` | `0x7383c9` | Asset prefix concatenated with Cfg%d (0xffe518). Starts at 0; the corresponding Dir must be filled in to enter this loop. |
| `AssetsSourceSP3Cfg%d` | `0x7383c9` | Asset prefix concatenated with Cfg%d (0xffe518). Starts at 0; the corresponding Dir must be filled in to enter this loop. |
| `AssetsSourceEP4Cfg%d` | `0x7383c9` | Asset prefix concatenated with Cfg%d (0xffe518). Starts at 0; the corresponding Dir must be filled in to enter this loop. |
| `AssetsSourceSP4Cfg%d` | `0x7383c9` | Asset prefix concatenated with Cfg%d (0xffe518). Starts at 0; the corresponding Dir must be filled in to enter this loop. |
| `AssetsSourceEP5Cfg%d` | `0x7383c9` | Asset prefix concatenated with Cfg%d (0xffe518). Starts at 0; the corresponding Dir must be filled in to enter this loop. |
| `AssetsSourceSP5Cfg%d` | `0x7383c9` | Asset prefix concatenated with Cfg%d (0xffe518). Starts at 0; the corresponding Dir must be filled in to enter this loop. |
| `AssetsSourceEP6Cfg%d` | `0x7383c9` | Asset prefix concatenated with Cfg%d (0xffe518). Starts at 0; the corresponding Dir must be filled in to enter this loop. |
| `AssetsSourceSP6Cfg%d` | `0x7383c9` | Asset prefix concatenated with Cfg%d (0xffe518). Starts at 0; the corresponding Dir must be filled in to enter this loop. |
| `AssetsSourceSP7Cfg%d` | `0x7383c9` | Asset prefix concatenated with Cfg%d (0xffe518). Starts at 0; the corresponding Dir must be filled in to enter this loop. |
| `AssetsSourceEP7Cfg%d` | `0x7383c9` | Asset prefix concatenated with Cfg%d (0xffe518). Starts at 0; the corresponding Dir must be filled in to enter this loop. |
| `AssetsSourceEP8Cfg%d` | `0x7383c9` | Asset prefix concatenated with Cfg%d (0xffe518). Starts at 0; the corresponding Dir must be filled in to enter this loop. |
| `AssetsSourceSP8Cfg%d` | `0x7383c9` | Asset prefix concatenated with Cfg%d (0xffe518). Starts at 0; the corresponding Dir must be filled in to enter this loop. |
| `AssetsSourceEP9Cfg%d` | `0x7383c9` | Asset prefix concatenated with Cfg%d (0xffe518). Starts at 0; the corresponding Dir must be filled in to enter this loop. |
| `AssetsSourceEP10Cfg%d` | `0x7383c9` | Asset prefix concatenated with Cfg%d (0xffe518). Starts at 0; the corresponding Dir must be filled in to enter this loop. |
| `AssetsSourceSP9Cfg%d` | `0x7383c9` | Asset prefix concatenated with Cfg%d (0xffe518). Starts at 0; the corresponding Dir must be filled in to enter this loop. |
| `AssetsSourceEP11Cfg%d` | `0x7383c9` | Asset prefix concatenated with Cfg%d (0xffe518). Starts at 0; the corresponding Dir must be filled in to enter this loop. |

The 22 asset prefixes come from the zero-terminated table at `0xFFE530`. The reader concatenates `Dir` or `Cfg%d`. Prefixes alone were not classified as arguments.

## Settings for other sections — separate from arguments

The queries below use the same service, but another section. Appending `-nome` to the command line has not been shown to configure these sections. They are retained as evidence without inflating the list of arguments.

| Section | Key | Address |
|---|---|---|
| Sims3Launcher | `LauncherProcessNameCider` | `0x747b48` |
| Sims3Launcher | `LauncherProcessName` | `0x747c73` |
| SIGS | `SigsUrl` | `0x887424` |
| SIGS | `Sims4Purchase` | `0x887461` |
| SIGS | `Crossroads` | `0x887540` |
| SIGS | `Portal` | `0x88759a` |
| SIGS | `BlazeWal` | `0x88761c` |
| SIGS | `BlazeWalEnv` | `0x887676` |
| SIGS | `OnlineCompatVer` | `0x8876d0` |
| SIGS | `CheckServiceURL` | `0x887754` |
| VideoRecording | `VideoFolder` | `0x889933` |
| VideoRecording | `SnapshotsFolder` | `0x8899dc` |
| CustomContent | `ImportsFolderName` | `0x99033a` |
| CustomContent | `ExportsFolderName` | `0x990363` |
| CustomContent | `BackupFolderName` | `0x990385` |
| Version | `GameVersion` | `0x9b0554` |
| Preloader | `Enabled` | `0x731afb` |
| Preloader | `HoldOntoResources` | `0x731b17` |
| ResourceSystem | `AllowAutoUnload` | `0x738687` |
| ResourceSystem | `LogRWFSCalls` | `0x738735` |
| SIGS | `BlazeWalUseSSL` | `0x8875ee` |
| SIGS | `VerifyConnectivity` | `0x887724` |
| SIGS | `ServiceUnreachable` | `0x887737` |
| CustomContent | `DeleteTempExportFolder` | `0x9af9de` |
| CustomContent | `RemapCollisionsOnly` | `0x9b9253` |
| CustomContent | `PackageThumbnailsInSims3Pac` | `0x9c9bf4` |
| CustomContent | `PackageThumbnails` | `0x9c9c0e` |
| SIGS | `SigsUseSSL` | `0x9e6e61` |
| Script | `Multithreaded` | `0xec9c80` |
| Impressions | `Disable` | `0xecb9b9` |
| FrameDatabase | `BlockSize` | `0x5934e6` |
| CAS | `SimCompositorCacheSize` | `0x5eba23` |
| CAS | `SimWorldCompositorCacheSize` | `0x5eba4c` |
| CAS | `CompositorCacheSize` | `0x6cbfe9` |
| CAS | `WorldCompositorCacheSize` | `0x6cc019` |
| ResourceSystem | `MemoryUsageLimit` | `0x72750c` |
| Resources | `CacheBudget` | `0x7329cb` |
| Resources | `CacheOverflowBudget` | `0x7329e7` |
| ResourceSystem | `ReadQuantum` | `0x738752` |
| Version | `CompatVersion` | `0x9b097a` |
| Script | `HeapSize` | `0xd7f2d2` |
| ResourceSystem | `ThrottleInitialDelay` | `0x738841` |
| ResourceSystem | `ThrottleRate` | `0x738860` |
| Input | `ControllerDeadZoneRadius` | `0x7f0529` |
| Input | `ControllerStickThreshold` | `0x7f054a` |
| Input | `ControllerStickHysteresis` | `0x7f056b` |
| Input | `MouseWheelThreshold` | `0x7f058c` |
| Input | `MouseWheelHysteresis` | `0x7f05ad` |
| Routing | `VehicleIntersectionFadeTime` | `0x844f66` |
| CAS | `FOV` | `0x9668f6` |
| Options | `Resolution` | `0x58e892` |
| Options | `PseudoResolution` | `0x58e93f` |
| Options | `FullScreen` | `0x58e998` |
| Options | `LastDevice` | `0x590fc7` |
| Sims3Launcher | `GameLauncherLogging` | `0x60cc3f` |
| Sims3Launcher | `ExchangeServerURL` | `0x8878b4` |

## Coverage, limits and reproduction

- EXE: `C:/Program Files (x86)/Steam/steamapps/common/The Sims 3/Game/Bin/TS3W.exe`.
- SHA-256: `10b2423e2368e161774462b0ef1960231ad0af298d564a7bb6a6e78c5e880609`.
- Native: 336 direct call references to the 16 chosen accessors, with PE section mapping and contextual disassembly. 43 additional copy/table entries were reviewed; some coincide with names already found.
- Managed: 179462 MethodDefs, 165766 bodies and 3765252 instructions in the ten assemblies; 65 queries to recognized APIs, 44 literal spellings and 7 dynamic forwards. All ten covers underwent token counting, MVID, and body sizes.
- The dynamic managed queries found are wrappers that take the name by parameter. They were not transformed into fictitious names.
- 38 native records remain without complete local literal resolution. They include well-known wrappers, already described families, generic GetConfigValue parameters and queries from other sections. There are 38 additional arguments confirmed.
- There was no global analysis of all indirect calls, reflection, external native libraries or all packages/mods. Therefore the native part does not prove the absence of other arguments.
- No content changes, install/uninstall, reset options, or autosave were tested to produce this list. These effects are described because their consumers have been found.

### Verifiable files

- [Structured catalog and limitations](../artifacts/cli-arguments/catalog.json).
- [CSV to filter in Excel](../artifacts/cli-arguments/catalog.csv).
- [Native queries and disassembly by address](../artifacts/cli-arguments/native-inventory.json).
- [Revised native copies, tables and families](../artifacts/cli-arguments/native-reviewed.json).
- [Managed inventory, hashes, MVIDs and coverage](../artifacts/cli-arguments/managed-inventory.json).
- [Exact IL context of queries](../artifacts/cli-arguments/managed-evidence.json).
- [Detailed interpretation, managed formats and defaults](../artifacts/cli-arguments/managed-notes.md).
- [Evidence exported from REA](../artifacts/cli-arguments/rea-evidence.json): inspection of SimIFace and PE imports, including the tolower used in normalization.

### Reproduce in this project's environment
```powershell
node .\scripts\cli-native-inventory.js inventory
node .\scripts\cli-native-inventory.js augment
node .\scripts\cli-managed-inventory.js build
node .\scripts\cli-managed-inventory.js validate
node .\scripts\cli-catalog.js build
node .\scripts\cli-catalog.js validate
```
The scripts use already installed Node, dumpbin and ILDASM; do not run TS3W.exe. Paths and hash are specific to this installation. The dumps are in artifacts/cli-arguments. No additional dependencies were installed.
