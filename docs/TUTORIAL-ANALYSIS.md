<!-- project-agility-rule -->
Permanent rule: act quickly, avoid overengineering, reuse what exists and validate in a focused way; deepen with REA/Ghidra only when necessary. See AGENTS.md at the project root and docs/NRAAS-REFERENCE.md.

# Script mod tutorial conference

Source: https://modthesims.info/wiki.php?title=Tutorial:Sims_3_Pure_Scripting_Modding. The compatible project page linked by the tutorial itself was also read.

| Excerpt from the tutorial | Requirement | Project status |
|---|---|---|
| Introduction and tools | Pure script mod; game configured for scripts; packaging and decompilation tools | The game lists script packages; S3PE/s3pi and extracted references are available. The listing does not prove execution. |
| Extraction from libraries | Extract assemblies from game packages and reference your own versions | The references used in the compilation come from the installation packages and were identified by metadata and hashes in `INVESTIGATION.md`. Local files have instance names but retain the internal names of the assemblies; the tutorial recommends exporting them with the names provided by S3PE. |
| Compatible design | .NET 2.0 library, without automatic references to the machine's mscorlib; references to the game; x86 | The compilation uses `/nostdlib+`, the extracted references and `/platform:x86`. The IL shows `v2.0.50727` and mscorlib 2.0 metadata. The paths per instance differ from the recommended presentation, with no evidence per se of resolution error. |
| Assembly preparation | `[assembly: Tunable]` | It was initially missing due to our error. It was included and confirmed in the IL output. |
| Script structure | Own namespace, class, static field with `[Tunable]` and static constructor | `TS3MultiplayerObservation.Bootstrap` contains the field and constructor. The standalone minimal mod `TS3TutorialCheck.Bootstrap` follows the same structure. |
| Reason for initialization | Tuning XML defines the field; access triggers static constructor | XML and attribute are present, but constructor execution is not yet proven. Do not assume that the game processed the tuning. |
| Loading the world | Register `World.OnWorldLoadFinishedEventHandler` in the constructor; execute logic in callback | Both tests register the callback. The minimal test tries to pause and show notification after loading the world; there was no unequivocal confirmation of the notification. |
| XML | `<base>`, `<Current_Tuning>`, `kInstantiator` with value True | The XML actually extracted from the package contains these elements and begins with `<`; was compared with the installed package `teste01.package`. |
| Package: assembly | S3SA `0x073FAA07`, group zero and imported DLL | The DLL extracted from the v6 package has the same SHA-256 as the last build: `1e9020bbd2a303df31a1488660de6f8ae15851e892e7c87d71e33570a54f7d1b`. |
| Package: tuning | XML `0x0333406C`, group zero, namespace instance FNV64 + class | `TS3MultiplayerObservation.Bootstrap` generates `5ED0A094DD0ACAAF`; the package XML uses this key. The implementation was checked with the existing `TS3BuildStateMVP.Bootstrap` key. |
| Example test | Load save and observe the effect; try alarms and events later | The minimal example was detected as a package by the game. The world opened paused, but this could be the normal initial state; no notification noted, still doesn't prove the callback. Alarms and trip events are examples from the tutorial, not requirements for the selection bridge. |
| Event Mod | `EventTracker.AddListener` and callback returning `ListenerAction.Keep` | The main mod uses this API; It was not possible to validate registration or reception in the game. |

The diagnostic package `TS3TutorialCheck.package` has been removed from the hot folder and preserved in `artifacts/TS3TutorialCheck-installed-backup.package`. The game remained open, in a window, with the package that I had already read in this session. The main bridge is still installed; there was no confirmed broadcast of the actual event.

## Adjustment requested: structure and explicit references

The assembly attribute is now located in `probe/Properties/AssemblyInfo.cs`. The `probe/TS3MultiplayerObservation.csproj` project defines `TargetFrameworkVersion` as `v2.0`, platform `x86`, `NoStdLib` and references `Private=False` for the ten DLLs extracted from this installation. `node .\tools\prepare-game-references.js` prepares copies with the recommended assembly names, checking SHA-256 before and after copying. The list of internal names and versions was obtained with `AssemblyName.GetAssemblyName`: `mscorlib`, `System` and `System.Xml` are 2.0.0.0; `SimIFace` is 1.0.0.50; the rest come from the game packs identified in the previous section.

MSBuild compiled the project to `artifacts/probe-project/TS3MultiplayerObservation.dll`. IL inspection confirmed `v2.0.50727` metadata, `mscorlib 2.0.0.0` reference, `SimIFace` reference, and `[assembly: Tunable]` attribute. The compiler/MSBuild is a newer installed version, but the assembly is generated with the extracted references and 2.0 metadata. This alone does not prove the execution of the mod in the game's runtime. The previously installed `.package` file was not replaced by this new build during this change.

On later re-read, `node .\tools\audit-msbuild.js` performed a diagnostic rebuild and confirmed in the effective compiler command `/nostdlib` and references in `artifacts\references` for `mscorlib.dll`, `SimIFace.dll`, `Sims3GameplaySystems.dll` and `UI.dll`. The full log is in `artifacts/msbuild-audit.log`. This commits the files passed to the compiler, not the game's initialization of the mod.
