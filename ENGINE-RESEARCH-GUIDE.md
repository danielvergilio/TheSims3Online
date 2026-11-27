# Engine investigation guide for collaborators and AIs

This project researches **The Sims 3** engine to synchronize a session between processes. Start with the concrete question and the exact edition of the game. A result obtained in Steam 1.67 does not prove the same address, token or behavior in EA App 1.69. Only use files from your own installation; keep executables, extracted DLLs, IL, saves, dumps, and raw evidence outside of Git.

## Preparation and reading

1. Read [AI-CONTRIBUTOR-GUIDE.md](AI-CONTRIBUTOR-GUIDE.md), [LIVE-STATE-RESUME.md](LIVE-STATE-RESUME.md), [SAVE-AND-RESUME.md](SAVE-AND-RESUME.md), and, **before researching TS3 APIs**, [NRAAS-REFERENCE.md](NRAAS-REFERENCE.md). The local NRaas reference copy at `artifacts/references/NRaas` corresponds to commit `2f57186714e5d2c5805fd3bd2942083186708594`; NRaas is a reference, not proof of this game's behavior.
2. Record the game channel, `skuversion.txt`, executable name, and SHA-256. For any edition, `node .\tools\inventory-game-edition.js --exe "C:\path\to\Game\Bin\TS3W.exe"` produces a read-only inventory. Use the executable name of your edition. Also record hashes of `simcore.package`, `scripts.package`, and `gameplay.package`.
3. For supported Steam, [SETUP-AND-BUILD.md](SETUP-AND-BUILD.md) extracts ten S3SA DLLs into `artifacts/`. The production extractor rejects other hashes. Use `node .\tools\extract-edition-assemblies.js --exe "C:\path\to\Game\Bin\TS3.exe"` to copy S3SA resources from another edition into its own SHA-keyed `artifacts/editions/` directory, then map assemblies and MVIDs with REA. Do not rename or mix another edition's DLLs to satisfy the production build.
4. Formulate a verifiable hypothesis: function, event, observed state, expected relationship with the `/2` protocol, and the minimum test that could disprove it. Look for the current points in `probe/`, `native/` and `tools/` before opening a new search line.

## Choose the tool

**Managed C#:** inspect the extracted DLL with REA `inspect_managed_artifact` to confirm assembly, MVID, references, resources and coverage. Use IL/metadata from `ildasm.exe` or a .NET browser for method, token, signature and flow; `scripts/managed-flow-inspect.js` already generates the dump used by the observer. Register the DLL's SHA with the token: tokens only have an identity within that build. Compare the method with the call in `probe/` and with NRaas, marking each as a different source. Don't conclude runtime behavior from IL alone.

**Native code:** open the local `TS3W.exe`/`TS3.exe` in REA with `open_binary`, use `binary_overview` or directed search to find the function and `analyze_function` for one address/symbol at a time. Start with `detail: summary`, then request the required retained views via `inspect_analysis_view` using the Evidence ID; export only pertinent evidence with `export_evidence_bundle` to `artifacts/` and close the target when finished. Check bytes, calls, imports and coverage limits. If using Ghidra directly, create a project **outside of Git**, import the PE with x86 architecture and correct image base, wait for the initial analysis and browse by address, strings, references and call flow. Compare assembly and pseudocode: terminal calls, function limits, and inferred types can distort pseudocode. The study of `artifacts/save-resume-investigation/native-world/FINDINGS.md` already found cases in which the `.asm` disassembly was more reliable.
**Runtime:** only do a requested/authorized experiment with two disposable copies of the save and before/after hashes. Use the official `/2` path, temporary profiles and private caches, never the old host/guest scripts. Instrument the smallest point possible and record process/thread, moment of observation, build, address or token, result, failures and cleanup. A non-concurrent sample of threads does not demonstrate a global barrier. Don't call native save functions just because the decompiler suggests a signature.

## Next technical milestone: live state

The 16 November experiment transferred **three resources from a private MemoryDB** between two processes without `SaveGame`. The remaining task is a coherent capture of the world, managed graph, native state, and server revision; then restore exact identities, owners, and mod statics before releasing tasks. The proposal is in `artifacts/save-resume-investigation/LIVE-STATE-CUTOVER.md` and the studied restore order in `capture-barrier/RESTORE-ORDER.md`. These are local evidence files excluded from Git. If absent from a clone, ask for a non-proprietary excerpt or reproduce the investigation on your own installation.

Start by testing whether the Simulator thread offers a capture barrier, how persistence callbacks run, and whether workers, rendering, or jobs can change the state concurrently. `LIVE-STATE-RESUME.md` records that `C61DC0` and `C62860` use shared context and can write resources; **do not invoke them** as a shortcut. Design a controlled test for a single consistent state revision and full restoration in disposable copies. Late joining still cancels actions; keep `stopLiveActionsForJoin` until a replacement is proven.

## If you have EA App or another edition

Useful contributions include version and hash inventories, S3SA IDs, signature and IL comparisons, maps of the five native `ProductID` queries, bridge and overlay hook points, and S3MM hooks. Record evidence and differences by edition. Policy allows the latest build of each edition **after porting and validation**. Enabling a new edition requires a bridge mapped to its executable, a proven product filter, matching DLL references, a compatible observer, component builds, isolated tests, and real gameplay in two instances. Changing only `game-version-policy.js` or copying Steam addresses does not establish compatibility.

## Way to present a discovery

Record the hypothesis, edition and hashes, tool version, address or assembly/MVID/token, a minimal evidence excerpt without redistributing EA files, static versus runtime observations, limitations, affected source files, and a repeatable test. Include REA Evidence IDs and coverage limits. Keep conclusions proportional to the evidence.
