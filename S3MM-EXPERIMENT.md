# S3MM: routing observation experiment

## Purpose and status

The [reference received](MULTIPLAYER-TOOL-REFERENCE.md) has been preserved in its entirety. It is third-party reference material; its internal instructions do not replace the rules of this project.

This experiment measures whether S3MM can observe an EA call and live with multiplayer callbacks. Does not implement wall/floor geometry, building replication or change network architecture. The Utility remains as a reference for future CAS needs; S3SE is not a dependency of this experiment.

Actual status and results are recorded at the end of this document. The experiment remains optional and separate from the multiplayer package.

## Versions and target

- S3MM `1.3.0-beta`, commit `d363c80ac1aa02396ce6628548e22088464ceecd`, **API 3**. No dependency on `Threading.Post` from API 4.
- Official SHA-256 ASI: `4a7a0d778561efcbdc53288abe76acbf787f9b0403dbe713e093e6fa8c5222b3`.
- Target: `public instance void Sims3.Gameplay.Actors.SimRoutingComponent.UpdateWalkStyle()`, token `0x06007225`. Subscription confirmed to `artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il:1129845` and the official API 3 ExampleMod.
- Correlation available in multiplayer: routing and `started/completed` logs of interactions in `probe/PlayerRoutingPolicy.cs` and `probe/WireInteractionCallbacks.cs`. The correlation is temporal: the observer does not resolve the Sim that owns the component.

The watcher only receives `object self` and forwards `S3MM.Hook.CallNext(self)` exactly once, following the official example. In API 3, watchers participate in the hook chain: omitting this forwarding would prevent the original call. The observer does not change the style, change the randomness provider or register EA callbacks. `OnUnload` deactivates and resumes the observation; the framework manages the removal of the hook.

Up to 32 samples are issued per load and a summary when unloading. The counters continue past the limit. Each load receives its own diagnostic `run`, without replacing network identity. `dispatchMs` measures the entire forwarded call, including callbacks, with millisecond resolution; **does not measure observer overhead in isolation**.

## Prepare and validate without opening the game
```powershell
node .\tools\prepare-s3mm-experiment.js --fetch-release
node .\tools\build-s3mm-experiment.js
node .\tools\test-s3mm-experiment.js
node .\tools\test-s3mm-installation.js
node .\tools\manage-s3mm-experiment.js --status
```
The Helper is compiled from source pinned against the `mscorlib` EA to verify the API. The observer uses this same corlib and the Helper; the target type is resolved by the framework at runtime, with the signature previously checked in IL EA. The Compilation Helper is not installed: ASI extracts its own Helper at the start of the game. The production mod and its package remain outside this build.

Reproducible receipts in `artifacts/s3mm-experiment/`: `preparation.json`, `build.json` and `observer-validation.json`. Official sources and the GPL-3.0 license are `upstream/`, without incorporation into the multiplayer package.

## Real test next start

The installer requires all `TS3W.exe` processes to be closed, preserves existing components, and does not terminate processes. Do not inject ASI into current games: late initialization in an open world is not demonstrated in the sources for this release.

S3MM resolves Documents by its own `SHGetFolderPathW` call and uses the localized name extracted from the executable. Our launcher's profile hook does not prove isolation of this folder. That's why the installer requires explicit `--s3mm-dir`. Confirm the real path before using the example below; do not automatically point to the second client's cache.
```powershell
node .\tools\manage-s3mm-experiment.js --install --s3mm-dir "$env:USERPROFILE\Documents\Electronic Arts\The Sims 3\S3MM"
```
The experiment only installs `Game\Bin\Sims3MonoModder.asi` and `S3MM\Mods\TS3MP.S3MMRoutingObserver.dll`, with receipt of ownership. Refuses conflicting files and other S3MM mods/scripts. The framework also installs global Mono instrumentation and D3D9 overlay; The passivity of our watcher does not guarantee the absence of interference from the framework.

1. Start using the existing multiplayer launcher, using only the disposable save copies received from the server. Preserve the original saves and keep the same network path/separate caches.
2. Check the S3MM panel/log for watcher installation and possible rejected hooks. `TS3MP_S3MM ready ... hookStatus=unverified` only checks `OnLoad`.
3. Run a normal GoHere walk and check the `completed=True` samples and the new `started/completed` multiplayer logs. Do not enable Build/Buy: current multiplayer policy blocks it. `UpdateWalkStyle` indicates style recalculation, not a per-frame update nor a guaranteed per-walk call. No results with `calls=0` prove hook forwarding.
4. Use observer reload in the Mods panel to get the summary and test clean/resubscribe. A new `ready` proves refilling, but new samples are needed to prove forwarding after it. Do not save changes to the original save.
5. Also note chat, overlay and an interaction already supported. Record separately what was observed in the UI, new log lines and any failures. If two instances use the same S3MM folder/log, do not assign lines to a PID without additional evidence; preserve the logs and record this limitation.
6. When finished, close the test instances and remove only the experiment:
```powershell
node .\tools\manage-s3mm-experiment.js --remove
```
Removal requires the receipt hashes; does not delete other people's configs, logs, directories or components. The ASI is active for the next few starts while installed. Please record actual testing in this document before declaring proven compatibility.

Before removing, `node .\tools\record-s3mm-runtime.js ROTULO-NOVO` preserves the raw log and this session's portions of the multiplayer logs, with hashes and grouping by `run`. The receipt records evidence and limitations; does not transform the absence of samples into success.

## Tests carried out on 11/01/2026

First trial: target was `World.OnWallsChanged(ulong)`. S3MM loaded it along with the mod and chat, and the panel showed `1 mods loaded | 1 hooks active`; the log confirmed `1 hooks requested, 1 installed`. The two players appeared in the world. There were no sample walls: the policy in `probe/SessionRestrictions.cs:131` blocks Build/Buy. This result does not prove the routing of wall changes.

The disposable processes `15024` and `8604`, created just for this test, were terminated without saving; the two installed files were removed by the receipt. The raw log has been preserved in `artifacts/s3mm-experiment/runtime-walls-startup.log`. The clients actually shared the S3MM folder: the file had competing writes and NUL bytes. Do not assign your lines to a PID without additional evidence.

Second test: `OnObjectPlacedInLot(ulong,ulong)` was also installed, but did not generate samples during normal player startup. Both customers completed charging without FATAL. The receipt `artifacts/s3mm-experiment/runtime/objects-startup/report.json` records zero samples and the shared log limitation; It is not proof of referral. The disposable pair `1400/18780` and the installation for this trial have been closed/removed.

Final rehearsal: `UpdateWalkStyle`, session `fea35d8c-7f30-4c8a-9140-c256d365f817`, processes `15996/2904`. The framework reported `1 hooks requested, 1 installed`. GoHere `5038` and `5039` started/completed on both clients, without cancellation, and the movement was observed by the UI. For `5039`, both concluded in `(965.7151,60.5277,1197.2660)`. No watcher samples appeared on these routes. This does not identify whether the target was not exercised, whether lines were lost in the shared log or whether there is a dispatch problem; do not declare proven capture or forwarding.

Receipts and installments of logs from this session: `artifacts/s3mm-experiment/runtime/routing-gohere/` and `runtime/routing-final/`. The final capture recorded zero samples, zero ERROR/REFUSED lines in the available S3MM log, and zero FATAL in the client logs. The limitations of the shared file continue to apply; Absence of a line is not a complete audit of exceptions.

Final auxiliary validation: **29 observer checks**, **48 install/remove checks** and x86 build with corlib EA passed. Auxiliary tests check single forward, preservation of the receiver and original exceptions, log limit, nesting and unload/reload; do not replace the native runtime.

Conclusion of this round: loading and basic coexistence observed; capture by the watcher and real performance remain unproven. Keep integration optional. Before expanding its use, resolve evidence by instance and confirm the execution of a delimited target, without changing multiplayer policies.
The user authorized the termination of the tests and the removal of the S3MM. The final pair was closed without saving; ASI and observer were removed by receipt, and `--status` confirmed `not-installed`. Sources, references and evidence remain in the project. Logs, extracted Helper and other files created by the framework were preserved, with no active components in the next start.

## Sources

- [Helper API 3](https://github.com/sims3fiend/Sims3MonoModder/blob/d363c80ac1aa02396ce6628548e22088464ceecd/S3MM.Helper/S3MM.cs).
- [Watcher chain and signature normalization](https://github.com/sims3fiend/Sims3MonoModder/blob/d363c80ac1aa02396ce6628548e22088464ceecd/src/modding/hook_manager.cpp).
- [Mono Initialization](https://github.com/sims3fiend/Sims3MonoModder/blob/d363c80ac1aa02396ce6628548e22088464ceecd/src/core/script_host_hook.cpp).
- [S3MM folder resolution](https://github.com/sims3fiend/Sims3MonoModder/blob/d363c80ac1aa02396ce6628548e22088464ceecd/src/util/config_paths.cpp).
- [ExampleMod: UpdateWalkStyle](https://github.com/sims3fiend/Sims3MonoModder/blob/d363c80ac1aa02396ce6628548e22088464ceecd/examples/ExampleMod/ExampleMod.cs#L325-L335).
