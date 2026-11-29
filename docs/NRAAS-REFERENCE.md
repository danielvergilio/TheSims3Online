<!-- project-agility-rule -->
Permanent rule: act quickly, avoid overengineering, reuse what exists and validate in a focused way; deepen with REA/Ghidra only when necessary. See AGENTS.md at the project root and docs/NRAAS-REFERENCE.md.

# NRaas — practical consultation for TS3 multiplayer

**Working rule:** act quickly without losing quality. Group related requests, locate the responsible point, make the smallest sufficient change and perform only the relevant validations. Use REA/Ghidra when there is a concrete doubt in the binary; avoid broad investigation, abstractions and unnecessary repeated tests. Consult this guide before rediscovering already mapped APIs.

Source: [Chain-Reaction/NRaas](https://github.com/Chain-Reaction/NRaas). Full local copy: `artifacts/references/NRaas` (outside Git). Commit consulted: `2f57186714e5d2c5805fd3bd2942083186708594`, on 11/01/2026.

**Actual scope:** entire inventoried tree: **6,560 files, 5,112 C# sources, and 75 top-level directories**. The README and the relevant sources indicated below were read. This is not a line-by-line semantic audit of the entire repository. The reproducible index `artifacts/nraas-index.json` contains all paths and counts per module; generate with `node .\tools\index-nraas.js`.

## How to use references

The paths in this guide are relative to the NRaas local copy. `README.md:9` reports that `Sims3/` contains **unprotected** EA DLLs, with members made public, and different from the real DLLs. A direct access that compiles to NRaas may require reflection or another API in our mod. Confirm the signature on the DLLs extracted from the game and compile against them before applying.

NRaas is a source of modding standards, not a networking system. It does not provide multiplayer sync, cross-instance consensus, or VPS drop detection. Leverage the necessary EA engine without installing the entire collection, copying autonomy/progression settings, or loading modules as unnecessary dependencies.

The README describes some compilation limitations in `README.md:26`: incomplete projects, missing Store references, and compiler problems. Also calls Porter a package explorer; the tree distinguishes `NRaasPorter/PorterSpace/Options/Pack.cs` and `Unpack.cs` from `NRaasPacker/PackageSearch.cs`/`XmlEditor.cs`. For these functions, check the responsible source.

## Map of the 75 directories

The map groups all top-level directories by area. It is a navigation itinerary; the existence of a folder does not prove that each resource is complete or compatible with the installed version of the game.

| Area | Directories | Where helps |
| --- | --- | --- |
| Infrastructure | `NRaas`, `NRaasBootStrap`, `BootStrapCreator` | World lifecycle, helpers, injection and discovery of implementations. |
| Sims Administration | `NRaasMasterController`, `NRaasMasterControllerCheats`, `NRaasMasterControllerIntegration`, `NRaasMasterControllerProgression`, `NRaasMasterControllerExpandedTattoo`, `NRaasMasterControllerTest` | Motives, money, relationships, CAS, selection and diagnostic tools. |
| Progression | `NRaasStoryProgression`, `NRaasStoryProgressionCareer`, `NRaasStoryProgressionExtra`, `NRaasStoryProgressionMoney`, `NRaasStoryProgressionPopulation`, `NRaasStoryProgressionRelationship`, `NRaasStoryProgressionSkill`, `NRaasStoryProgressionTemplate` | Separate generators from population, economy, relationships and situations. Do not activate this progression in multiplayer. |
| Maintenance | `NRaasOverwatch`, `NRaasOverwatchExpanded`, `NRaasErrorTrap` | Cleaning objects/Sims, alarms and failure investigation. Avoid importing indiscriminate resets. |
| Paths and transport | `NRaasGoHere`, `NRaasTraffic` | Routing, transport situations and traffic production. |
| Papers and services | `NRaasRegister` | Roles, NPCs and population restrictions. |
| Worlds and families | `NRaasTraveler`, `NRaasMover`, `NRaasPorter` | Family transitions, travel and packing; identify flows to block. |
| Map and portraits | `NRaasTagger`, `NRaasPortraitPanel`, `NRaasRelationshipPanel`, `NRaasSecondImage`, `NRaasSelector`, `NRaasHomeOpener` | MapTags, panels and selection. Do not transfer control from one player to another. |
| Clothing and appearance | `NRaasDresser`, `NRaasDecensor` | Outfit and presentation changes. |
| Motives, time and dreams | `NRaasRelativity`, `NRaasDreamer`, `NRaasSleepFreedom` | Motives, simulation cadence, desires and conditions of actions. |
| Tuning and environment | `NRaasRetuner`, `NRaasTempest`, `NRaasVector` | Tunables, weather and systems that can generate local effects. |
| Careers and Commerce | `NRaasCareer`, `NRaasConsigner`, `NRaasCupcake`, `NRaasWrittenWord` | Careers, consignment and objects with economic/persistent status. |
| Animations and hidden | `NRaasAnimator`, `NRaasHybrid`, `NRaasAntiMagicScroll` | Animations and behavior of hidden/special objects. |
| Reading and containers | `NRaasOnceRead`, `NRaasOnceReadTablet`, `NRaasPocketProtectorPotionCase`, `NRaasPocketProtectorTablet` | Reading, tablet and special object inventories. |
| Bathroom and privacy | `NRaasShooless`, `NRaasShoolessRoutineMachine`, `NRaasShoolessUberToilet` | Terms/privacy and interaction overrides. |
| Intimate relationships and variants | `NRaasWoohooer`, `NRaasWoohooerEiffelTower`, `NRaasWoohooerFixerCar`, `NRaasWoohooerHotAirBalloon`, `NRaasWoohooerKamaSimtra`, `NRaasWoohooerMassageTable`, `NRaasWoohooerSauna`, `NRaasWoohooerShowerOutdoor`, `NRaasWoohooerToiletStall` | Composite social interactions, callbacks, invitations, and object variants. |
| Saving and Initializing | `NRaasSaver`, `NRaasNoCD` | Find autosave, pauses and startup. Saver is a query, it should not be enabled in the session without saves. |
| Diagnostics and packages | `NRaasDebugEnabler`, `NRaasPacker` | Debugging operations, resources and editing packages. |
| Incomplete sketches | `NRaasChemistry`, `NRaasEconomizer` | README indicates incomplete code; do not treat as ready-made implementations. |
| Collections and support | `Ani`, `Obsolete`, `Conversion`, `Sims3`, `STBL`, `unSTBL` | Ani mods, old versions, conversion, reference DLLs and text tables. |

## Shortcuts for multiplayer requests

| Order | Proven source | Application and care |
| --- | --- | --- |
| Maximum Needs | `NRaasMasterControllerCheats/MasterControllerSpace/Sims/Intermediate/MaxMotives.cs:19`, `:48`, `:54` | List the reasons and use the **maximum tuning**, including updating buffs. Not every reason has a 0–100 scale. Filling once does not stop decay. |
| Money | `NRaasMasterControllerCheats/MasterControllerSpace/Households/FamilyFunds.cs:61` | `Household.ModifyFamilyFunds(delta)` applies the change per game contract. Set authority and revision on the network to prevent a replica from republishing a received fix. |
| Relationships | `NRaasMasterController/MasterControllerSpace/Sims/Intermediate/RelationshipValue.cs:63`, `:79` | `Relationship.Get(a,b,true)` and `LTR.SetLiking`. Liking is just part of the relationship: friendship/romance, bits and transient context are not equivalent to that number. |
| Player icons | `NRaasTagger/TaggerSpace/Helpers/MapTagHelper.cs:43`, `:70` | Gets the active actor's MapTagManager and adds a tag for another Sim; handles exchange/removal of existing tags. |
| Tag always eligible | `NRaasTagger/TaggerSpace/MapTags/TrackedSim.cs:26`, `:603` | Subclass `MapTag` and `FilterType`. The native filter can hide tags; Don't just call AddTag. `ClickedOn:34` can select another Sim with Ctrl+click: do not copy this behavior to remote players. |
| Current outfit | `NRaasDresser/DresserSpace/Helpers/SwitchOutfits.cs:29`, `:36` | There are changes caused by object, room and change of lot, in addition to player choices. Events help detect changes outside the explicit queue. |
| Exchange without turnover | `NRaas/Helpers/SwitchOutfits.cs:10`, `:23`, `:80` | Validates pending status, destruction, and restrictions before switching. Category/index does not override clothing resource sync if the Sim's catalog has changed. |
| Aging | `NRaasMasterControllerCheats/MasterControllerSpace/Sims/Intermediate/AgeBase.cs:103` | Demonstrates cancellation of aging alarms by Sim. Also check global configuration and `SimDescription.AgingEnabled`; Don't confuse changing age with deactivating aging. |
| Modals | `NRaasTraveler/TravelerSpace/States/InWorldStateEx.cs:197`, `:509` | Uses `ModalDialog.EnableModalDialogs` during transitions. Check each Show/constructor: this flag is not a universal interceptor. |
| Save and pause | `NRaasSaver/Saver.cs:155`, `:270`, `:347` | Finds save alarms and calls `OptionsModel.SaveGame`. The goal of our mod is to block these paths, not copy Saver's policy. |
| Cell phones | `NRaasOverwatch/OverwatchSpace/Loadup/CleanupCellPhones.cs:39`; `NRaasWoohooer/WoohooerSpace/Helpers/PhoneEx.cs:57` | Inventory may contain duplicate phones; random calls use weights. In multiplayer, preserve item identity and block interactions/dispatcher instead of destroying them outside of the inventory synchronizer. |
| Events and wishes | `NRaasDreamer/Dreamer.cs:43`, `:49`, `:57` | Enumerates EventTypeId and registers immediate listeners; demonstrates that observing the event updates other systems. Listener is not a veto prior to the effect. |
| Injection/world cycle | `NRaas/Common.cs:85`, `:267`, `:301`, `:427` | Preload, load, new objects and new Sims. A policy only applied at load may be lost when the game recreates components or imports items. |
| Drop/VPS and global cancellation | No multiplayer implementation in NRaas | They continue to belong to our protocol, heartbeat and lifecycle of actions. See `native/ring_bridge.cpp`, `tools/event-relay.js` and `probe/NetworkLifecycle.cs`. |
| Name over head | Tagger is a MapTag reference, not the 3D overlay | Persistent name and temporary bubble must share the Sim's projection, with separate vertical spaces. The responsible code is the overlay of our project. |
## EA evidence that avoids wrong shortcuts

Save and resume tasks: see [SAVE-AND-RESUME.md](SAVE-AND-RESUME.md), REA investigation of 11/03/2026. The engine persists frames, execution point, values/references and eligible native yields. A managed task was transferred between processes and resumed without starting over, without saving the world. The separate S3MM test confirmed identity collision between baked hook and original body, including deserialization; Do not use the EA serializer directly on these frames. Native graph and MP protocol restoration still require integration and proof. NRaas `NRaas/Common.cs:2503` provides the pattern of explicitly destroying a FunctionTask upon completion; `Sims3/Compiler/Exception.cs:84` and ErrorTrap demonstrate intentional invalidation of reset contexts, not a multiplayer transporter.

Files below belong to **our project**, not the NRaas clone:

- `artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il:1999813–1999861`: `OptionsModel.SaveGameSynchronous` (called by SaveGameTask) checks `mUIDisableSave` before saving. It is life-saving protection; hide button alone does not cover the method.
- `artifacts/autoload-managed/managed-flow-UI-all.il:179423–179453`: `PopupMenu.Show` creates the popup without checking `EnableModalDialogs`. That's why the Puck menu also needs button blocking, inputs and shortcuts.
- MapTags: Systems IL `1361838–1361851` forwards `RefreshTag` for UI update; UI IL `253558–253621` hides/unhides icon and `254155–254190` redoes `WinAttachToObj`. Do not call RefreshTag at each pump to track position: the native link with ObjectGuid already tracks the Sim. Update only when relevant attributes change.
- `artifacts/autoload-managed/managed-flow-UI-all.il:679419–679436`: Save, Save As, Edit Town, Main Menu and Quit IDs; `Invalid` is worth **17**, not zero, which is SaveGame.
- `artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il:1742308–1742363`: with null PhoneService, RegisterPhone/PlaceCall do not dispatch calls.

NRaas APIs and IL are static evidence. Compilation and testing alone do not prove visual effects, native importer behavior, or universal compatibility within TS3W. When real tests are authorized, validate the changed scenario and record the result, without repeating the entire investigation.

## Other investigation tools

GoHome flags=0: `NRaasPortraitPanel/PortraitPanelSpace/Dialogs/SkewerEx.cs:592` demonstrates `GoHome.Singleton.CreateInstance` with UserDirected priority, and `NRaasGoHere/GoHereSpace/Interactions/GoHomeEx.cs:81` distinguishes the `HudModel.PushGoHome` path. In real tests on 03/11, CreateInstance produced flags=0 and the action was captured/committed/completed by the server with a client and then replicated/completed in two instances by /2; evidence in `artifacts/gate-yield-fix/gohome-validation.json` and `gohome-pair-validation.json`. Do not use flags=0 as a reason to ignore admission. Late entry has not yet been validated. The separate census `artifacts/save-resume-investigation/yield-census/` observed77 real route contexts: managed wait, no NativeYieldingCall; FollowRouteAction.OnLoad rebinds adapters and RouteStart. Do not assume that all route waits are in the native yield field.
The [reference of S3MM, Utility and S3SE](MULTIPLAYER-TOOL-REFERENCE.md) is reference material, without changing the project rules. Prioritize S3MM when there is a concrete instrumentation blockage; evaluate Utility for CAS auxiliary functions and avoid duplicating the current I/O bridge with S3SE without demonstrated need.

The [S3MM routing observation experiment](S3MM-EXPERIMENT.md) is separated from the multiplayer package. It fixes API 3 and observes `UpdateWalkStyle` preserving the original call; Compilation and auxiliary tests do not prove compatibility in the game. Consult this log before installing or reinvestigating the integration.
