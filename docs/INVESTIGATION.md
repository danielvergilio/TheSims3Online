<!-- project-agility-rule -->
Permanent rule: act quickly, avoid overengineering, reuse what exists and validate in a focused way; deepen with REA/Ghidra only when necessary. See AGENTS.md at the project root and docs/NRAAS-REFERENCE.md.

# Initial investigation: The Sims 3 multiplayer

Complete direct boot guide, commands, integration and evidence: [DIRECT-SAVE-STARTUP.md](DIRECT-SAVE-STARTUP.md).

Back argument catalog: [ARGUMENTS-TS3W.md](TS3W-ARGUMENTS.md), with 239 names retrieved from EXE/assemblies, 24 indexed families, evidence by address/token, and 10/10 managed coverage. Native coverage remains explicitly partial.

Mod application: [MULTIPLAYER-OPTIONS.md](MULTIPLAYER-OPTIONS.md). Shared boot now includes `-disablestoryprogression`; Both profiles already had story progression and aging at `0`. The option prevents initial activation and does not block subsequent calls to `StoryProgressionService.SetMode`.

## Open directly in save — 10/30/2026

The embedded path was found in the IL of `Sims3.Gameplay.MainMenuState.Startup()` (MethodDef `0x06009075`): reads `CommandLine.FindSwitch("worldFile")`; for names ending in `.sims3`, get the metadata, call `TransitionToGameStateToInWorld(..., force: true)` and remove the splash screen without creating the `GameEntryMainMenu` layout.

Command validated in clean execution:
```text
TS3W.exe -w -worldFile:"Sunset Valley.sims3"
```
The name is the save folder within `Documents/Electronic Arts/The Sims 3/Saves`, including `.sims3`, and not the file identifier `.nhd`. Engine resource initialization remains necessary. Menu, save selection and login confirmation are dispensed with.

REA/Frida on PID 21040 observed `GameUtils_TransitionToLoadWorldImpl` in VA `0xEC1180` with that name and native load routine `0xAB14B0` returning `1`; After the Live interface, the Andrews house and family appeared without input action. Full evidence in `artifacts/autoload-worldfile-proof.json`; IL and references in `scripts/managed-flow-findings.md`.

The launcher `tools/start-two-games.js` and the one-instance test `scripts/start-one-autoload-test.js` use the native option through `tools/game-startup.js`. The launcher no longer injects `TS3AutoLoadHook.dll`; The legacy package autoload variable is not sent to the game. Retry complete on PID 8772: home, family and Live controls visible with no clicks, no Frida and no autoload DLL. Both runs were terminated upon completion of validation. The simultaneous launch of the two instances was not repeated in this investigation.

Historical correction: native table contains `(function, name)` pairs. `0x742A50` is **SaveGame** and `0x743680` is **SaveWorld**; old attempts using these addresses as Create/LoadGame were invalid. The correct entries are `0x743050` and `0x742AC0`, but full initialization must use the `worldFile` path, which also prepares the managed states and interface. The `native/autoload_transition_hook.cpp` experiment is not part of the final launcher: loading only the native state in advance leaves the interface on the home screen.

## Target and method

- Target: `C:\Program Files (x86)\Steam\steamapps\common\The Sims 3\Game\Bin\TS3W.exe`.
- SHA-256: `10b2423e2368e161774462b0ef1960231ad0af298d564a7bb6a6e78c5e880609`.
- PE x86; preferred base `0x400000`. The addresses below are virtual addresses of the parsed binary, not universal running addresses. Confirm module, RVA and hash before any use.
- REA 6.8.0 / Ghidra 12.1.4. The `x86 Constant Reference Analyzer` was disabled due to memory overflow; references and functions may be incomplete. There was no test running.
- Evidence exported in `evidencias-rea.json`. The Ghidra base of the session is temporary.

## Observations

The initial inventory recognized 39,514 procedures and 24,142 defined strings. The PE table contains imports from Winsock and WinINet; This does not prove that a routine is executed nor that it synchronizes the simulation. Evidence: `ev_880ab63ae575e9e1557ac5d64cd04e74b2873238f23353a8ec1d67ee537b1a9a`, `ev_886ddc9dfef66e774c5ec518a9d555f05dc9491af0758216fe0c5e5283866afa`.

`FUN_00889460` references `SIGS/mpSocketManager` and creates it along with components such as `InternetSession` and `WebServices`. The constructor `FUN_005021a0` loads `rasapi32.dll` and resolves RAS functions. The connection to simulation multiplayer remains unknown. Evidence: `ev_a3fc0a361dc70ee5708c2c9eda0d2541d380641e57fa3de56311a7d982c59375`, `ev_708a378a61c0504252b67bdf0559b26d63083ec80d34c1781bda2d4e7acd3fd5`.
`FUN_00f6db70` calls `WSARecv` or `WSARecvFrom` and handles operation pending code 997. On the immediate success path calls `FUN_00f6db10`, which can invoke an indirect function stored in the object. The target of the callback and its execution context have not yet been identified; the offsets inferred by the decompiler are not a validated API. Evidence: `ev_819cf7d53c870cfacddfb188a8bca605ad3b7df5d033f757c2d2a0b0abc20aa9`, `ev_338ae8540b7d4b918b711f0aed453d6ff78d95e46c36edbdcdc6724db0befc38`.

`FUN_00f67690` calls `sendto` and, faced with `WSAEWOULDBLOCK`, resorts to `FUN_00f672b0`, which uses `select`. Its caller ID `FUN_00f65130` contains `udp{unconnected}`, which suggests a LuaSocket interface. There is no evidence that this path is the simulation protocol or a suitable interface for our mod. Evidence: `ev_730ab1ce6c8b2af79639d48db4a934839f6bef2e236edd66399a48b092c8dbc0`, `ev_f11e9ee10cea74ffd8825d5317b44ae5548297b82923a6717e8b0fb5e0a32509`, `ev_498d9769be6ad7bcee30ce994d3f77062050043aad48d691a5450dab96721073`.

`FUN_00f6f780` makes indirect jump through `DAT_0121d7c0`. Its meaning is not established; Don't classify it as a clock or counter without resolving the destination. Evidence: `ev_d9815642b98404f515dd932eef564d9c02dedd3989b1a79970f6a1b351dfaf83`.

There are managed interface strings for simulator, object creation/removal, tasks and tick (`ScriptCore.Simulator::...`), as well as `ScriptCore.PersistImports::Serializer_ReadFastFields`, `Serializer_WriteFastFields`, primitive arrays and offset calculation. There are strings `Services/PersistReader` and `Services/PersistWriter`. These names are clues to investigate the bridge between scripts and native code; do not prove that the save format is secure or suitable as a network protocol. Evidence: `ev_fe8b790ce9ac44a18a03faa1a6de83df57c53da489de28c77746fa3c62cf4ab7`, `ev_a7d31ae32adb3784c626fec336464487f3f857f27c9fbef526251926d328155c`.

In `0x1160f58`, a string of 32-bit little-endian words apparently associates interface names with addresses: `0x0076ccc0` next to `Simulator_GetTickCountImpl`. In `0x108c0d4`, similar sequence apparently associates `0x00d82b80`, `0x00d82c20` and `0x00d82e40` with `Serializer_LookupFieldOffsets`, `Serializer_ReadFastFields` and `Serializer_WriteFastFields`. These are table candidates, not yet confirmed functions: `resolve_containing_procedure` found no functions in these targets. Evidence: `ev_b7f9f541ebb371499bbccb7a50ed431395b146e8f0d416aba9141c954887b09d`, `ev_b80ab8502b119530f742968ff98cd7b6fb56a05bcd87fd8fe70e1005864f4f04`, `ev_b2504f522b55f723fd63cc86ac0dca701dcd71ecb53f30117a29ef4c28595dbd`, `ev_3a60a937188fa9ee896247acd59e27f5204f8cf36f099953c7c0d0fc9e48536c`.

`FUN_0076b610` creates a `Services/Simulator/CommandDispatcher` after initializing simulator components; also queries `GetCurrentThreadId` on one of the paths. This identifies an initialization path, does not prove that this function is the loop, nor does it establish a safe thread to apply commands. Evidence: `ev_ad8996b4d2f58546d7b7a37b23c49e941ee0ae7d07439b865eb1ab8d95b315e4`.

## Work direction

1. Inspect `gameplay.package`, `scripts.package` and `simcore.package` to find assemblies and identify actual managed APIs, object types, events and lifecycle while preserving the originals.
2. Validate candidate tables and destinations at the instruction level, without confusing virtual addresses with file offsets. Investigate the point of recording of internal calls.
3. Define an in-game reading experiment, with test save: stable identification of a Sim, tick, position and an interaction event. Check thread, lifecycle and behavior after loading/swapping world.
4. Design separate transport and versioned command/snapshot protocol; evaluate reuse of existing interfaces only after checking compatibility and life cycle. Persistence data is not automatically network messages.

So far there is no validated world state serialization, proof of synchronization between instances or multiplayer code implemented.

## Package assemblies — 10/28/2026

S3SA resources were extracted with the local s3pi/s3pe library, opening the packages in read-only mode. s3pe's own decoder generated PE/CLI copies; REA read its metadata without running the game's assemblies. Copies and helper executables are local and ignored by Git.

| Package | Package SHA-256 | Assembly | S3SA Instance ID | Assembly SHA-256 |
|---|---|---|---|---|
| scripts.package | `0b6c3cd5ef22ad03df1f33065bcbd4e20bd7f4f29d0a96b6b868f5588b7d0c87` | SimIFace | `C356DF69B70ADD42` | `f810e3c2e8bed69c70eb8467b0e579fac7e06034d6002acab845a03c309922e8` |
| scripts.package | same hash as above | ScriptCore | `78CF6CF5304D0C4F` | `d819df03e3e6d28c5c79334f7a69d92cef80fe6a98411d1f98f21b6169677f68` |
| gameplay.package | `9c68db66d62816128b5281ea5dd09e65bb2d0ae4e45db37bf024bb69cbf1d4f0` | Sims3GameplaySystems | `03D6C8D903CE868C` | `1e323c53399b18cc1fadb1b4a737534904f5eefd97c4b75cdff31dbfe8bb9ac5` |
| gameplay.package | same hash as above | Sims3GameplayObjects | `B9C90FDC6793BC0A` | `ac78fb17e0f63092948622d4e7f17423f1df69d6215f605a0e7732e24edae2e2` |
| gameplay.package | same hash as above | UI | `F7C3ADE896D4E765` | `212c119ecb7e57d72e4340975fd2cc17e6a6c9ae06d4a4e6aa9a63bdfe90c1f5` |
| simcore.package | `cfec4dc8bf90a67a89437e3871bf20f1146330358a39b4a4f8e41f9b045d8575` | System.Xml | `6AC101133051BEF1` | `eb442502804c71c036a1fd6661e9ad18f9f6e4755f3b523a54ec0158dead66b5` |

Other resources: `Sims3StoreObjects`, `Sims3Metadata`, `System` and `mscorlib`. 10 S3SA were extracted in total. The names and hashes were obtained from metadata inspection of the generated DLLs; signature verification was not done.

In `SimIFace`, declarations include `Simulator.TicksElapsed`, `GetProxy`, `GetTask`, `Sleep` and `Wake`; `ObjectGuid` has value `ulong`. `World` declares load start/end, world end, placement, destruction, and batch object update events. `IEventQueue` declares `GetNextEvent` and callbacks. This demonstrates that interfaces and signatures are present, it does not prove their thread, order or stability of IDs between saves/instances. Evidence `ev_382a513e7d1e949ec1cb1106f5c50d2463fc8654bf2803284474c81702643697`.

In `ScriptCore`, `Simulator_GetTickCountImpl`, `Simulator_GetTaskImpl` and `PersistImports.Serializer_*` have declarations without CIL bodies, while managed wrappers have bodies. `PersistWriter` exposes `Begin`, `AddObject`, `WriteField` and `End`; `PersistReader` exposes `Load`, `ReadReference` and `ReadField`. They are persistence mechanisms, not established multiplayer protocols. Evidence `ev_d0a110d054e2a2d48e687d8fc0ebdf6411836b95e22a6130c3ae3e5b7c1e7b54`.
`Sims3GameplaySystems` contains the types `Sims3.Gameplay.Actors.Sim`, `Sims3.Gameplay.CAS.SimDescription` and `Sims3.Gameplay.EventSystem.EventTracker`. REA identified these types, but read members reached a representation limit of 64 MiB; fields and methods were not confirmed by this query. Evidence `ev_adb2a419e638cb77a0039c9a48643b3ed1f5c40d028831639b47eca9623b276c`.

Two existing projects were found outside this workspace, without changes: `TS3BuildStateMVP` and `TS3ChatPrototype`. According to its READMEs, the first experiments with batch capture and partial reconstruction of objects and the second is a local chat with simulated messages. Documents are not proof of completed in-game or multiplayer testing; The build MVP warns that cleaning it can destroy data and uses throwaway saves. Evaluate the code before any integration or execution.

## Events and observation probe

To get around the REA representation limit in `Sims3GameplaySystems.dll`, `ildasm.exe` already present in the NRaas project was used to disassemble types individually into `artifacts/*.il`. IL files are derived from the DLL with SHA-256 `1e323c53399b18cc1fadb1b4a737534904f5eefd97c4b75cdff31dbfe8bb9ac5` and are outside of Git.

The `EventTracker` IL shows `AddListener(EventTypeId, ProcessEventDelegate)` and variants with filter by `Sim` and object; `SendEvent(Event)` calls `ProcessEvent` when there is an instance. The `Event` type has properties `Id`, `Actor` and `TargetObject`. The enum declares, among others, `kEventSimSelected`, `kUserDirectedInteraction`, `kInteractionSuccess` and `kInteractionCanceled`. Names do not guarantee coverage of all interactions or equivalence between intention and result; you need to watch the game.

The `SimDescription` IL declares 64-bit `mSimDescriptionId` and ID access methods and `CreatedSim`; `Sim` references your description and `InteractionQueue`. The existing `ObjectStateCapture` code uses `ObjectId.Value`, `GetResourceKeyForClone`, position and direction, but excludes Sims and assigns local IDs to the snapshot. The stability and correspondence of these identifiers between worlds and machines remains unknown.

`probe/Observation.cs` is a read-first probe: records up to 200 events per world, with type, `SimDescriptionId`, `ObjectId` and target ID when available. It removes listeners on world closure and writes a local log using Windows APIs. It was compiled into `artifacts/TS3MultiplayerObservation.dll` with references extracted from the installation itself, using `node .\tools\build-probe.js`. PE/CLI x86 compilation and format have been validated; loading, log writing, callback order and thread safety have not yet been tested. The probe has not been packaged or installed, and does not implement networking or synchronization.

## Current direction: native layer, no mod

The user defined that the integration must be native: an x86 DLL in the `TS3W.exe` process with its own network transport. REA/Ghidra identifies candidates and verifies the data and code; it does not automatically turn an application into multiplayer. Injection/loading, DLL logic, protocol, and server need to be implemented and validated separately.
Proposed flow: `TS3W.exe + DLL nativa` → network thread with Winsock and own protocol → server or another client. Received data passes through a queue; Applying actions to the simulation requires discovering and validating an appropriate execution point in the game. Initially, test only handshake and ping; then reading the status and, only after validation, a game action. Addresses must be identified by RVA/signature and SHA-256 of the executable, not treated as universal absolute addresses.

In the game folder there are already `wininet.dll` (SHA-256 `c7277e832f6f07af64903a99ecebab2936260cbf55eda70787c5d7b2d5b9fe60`) and `TS3ChatOverlay.asi`. The first is PE with 1,334 exports, including `XWSAStartup` and `XCreateSocket`, and imports `WS2_32.dll`; this does not prove that it loads ASI files or that it provides an API suitable for the project. REA Evidence `ev_d06da2a21cce2e79ea54e0f6b90891b2da2a164f659625a7b1bb9f1a0abba229` and `ev_c8afc5bf0b4b51b04c2133d4b3e1e258da2ac36e8dfc056ca7250ebed12010a0`. Preserve these files. Static observation of the process and its loading at runtime has not yet been done; the game was not running in the process query.

The previous managed probe remains a research artifact and is not the chosen solution. There is no native network DLL implemented, injection tested, or actual connection proven to date.

## Native input to the network — REA investigation

REA confirmed that `TS3W.exe` x86 imports `WININET.dll` directly, with 19 internet functions (evidence `ev_886ddc9dfef66e774c5ec518a9d555f05dc9491af0758216fe0c5e5283866afa`). The `wininet.dll` file that already exists in the game folder is identified in the metadata as **Ultimate ASI Loader Win32 9.7.2**, by ThirteenAG. There is also `TS3ChatOverlay.asi` x86; the source code found for the project of the same name starts a native thread in `DllMain`, and there is a historical log reporting its startup. These are strong indications of a way to load our x86 DLL with `.asi` extension, preserving the existing loader. The effective resolution of the DLL and the loading of a new library still require confirmation at runtime; the historical log does not prove the current load.

Loading is the gateway, not a multiplayer implementation. A proprietary DLL can initialize Winsock on a worker thread and exchange versioned messages with an external process or server. From there, observing and applying events requires specific hooks and structures already validated in the game; you should not manipulate the simulation directly via the network thread.

REA also found an internal shared library mechanism: `FUN_004f2800` loads a path with `LoadLibraryW`, looks for `EASharedLibraryStartupFunction` and frees the library during this check (`ev_472e685b1472816fd51fcaf84436033b882055bd6a6d1bf67e093ac4a3a7933c`). `FUN_004f2330` loads it again, invokes export and processes `OnSharedLibraryLoad` (`ev_d126f0a771ff02b72e0c641eaa6950c93688b7fd2bc535016e8b7a0f3401898f`). The path origin, ABI, and trigger conditions have not been validated; this mechanism should not be used as if it were a known public interface.

`FUN_00410890` calls `PeekMessageW`, `TranslateMessage` and `DispatchMessageW` (`ev_73f6acfa4cf740fdbb37f71d14e58385f6fb3496be9c4f63319d087a4a7613d0`), indicating a message pump Windows. It is not proven that it is the simulation thread or a safe point to execute game commands.
The REA evidence from this investigation was exported in `evidencias-rea-rede-nativa.json`. Next test: build an independent x86 DLL, load it through the existing engine and check the boot log and TCP handshake in loopback; then identify and test simulation observation points. No such runtime or synchronization tests were completed in this investigation.

## In-game charging and networking test — 10/28/2026

`native/network_probe.cpp` was created, compiled as `artifacts/native/TS3NetworkProbe.asi`. REA confirmed PE 32-bit, 386 architecture, imports `WS2_32.dll` and `KERNEL32.dll`, SHA-256 `9a0e3fa4452151c94121aa405a05ba3e4fe83a8f119b18817f69a8c47ba9b91d`, evidence `ev_0bf0bfe0ea1d482d6ee648a1da1ab808caa2c78153b95830ddece3da38b118e7`.

The DLL completed `TS3NET/1 HELLO` / `TS3NET/1 WELCOME` in TCP loopback first with `LoadLibrary` in a test process and then via an isolated copy of the installation's Ultimate ASI Loader. It was then installed without replacing any file with the same name and the test started `TS3W.exe`, PID 4920. At 22:26:13, the log recorded `pid=4920 HANDSHAKE_OK servidor local respondeu`. The process module list confirmed `Game/Bin/WININET.dll` and `Game/Bin/TS3NetworkProbe.asi` loaded; the hash of the installed probe matches that of the compilation.

This confirms native loading and local TCP transport in this process, not synchronization, world manipulation, machine-to-machine connectivity, or multiplayer. The code makes a single test connection and does not reconnect. Instructions and reproducible testing are at `native/README.md`. The probe remains installed in the game and it remained open after the experiment.

## Native tick candidate observation — 10/28/2026

REA committed instructions at the address referenced by the table to `Simulator_GetTickCountImpl`: `0x76ccc0` calls `0x7692b0`, which reads the global `0x11d4bbc`; then the code uses the `+0x17c` entry from the returned object's vtable and the `+0x2c` entry from the next object's vtable. Evidence `ev_a7d68a2bbe4c066e19fb09b2e806f5cbf1bd65244d1b675d4ba07e0e370e0d64`, `ev_2d6af3ca8cbc0b0e3cd78039164499d79163c4afa1a7ae601a0ff025e0524d6b` and `ev_16ad5340264902449717bfcfad51168d1d3abd3e2e69c6487e14cb985c7a2f74`. Association with the name depends on the inspected table, not on original symbols.

An external x86 observer with `PROCESS_VM_READ`, without calling code or writing to game memory, followed this chain in process 4920. The first entry was `0xd7cfd0`, with bytes `8D 41 F8 C3` (returns the ECX pointer minus 8); the second was `0xd71c20`. REA decoded the second target as reads of `[ECX+0xc20]` in EAX and `[ECX+0xc24]` in EDX, followed by returns: `ev_d5c2f8122b895a42e23a24cfa7a521cce09c0332104aa8e47cfd2074882954ca`, `ev_8aca7e1a1262427dd7135e4205c6245179b696c94047604cb306bec0ade4341b` and `ev_0fd3dea62a57f70ec24d1df4c544ad79c483e1809a1900096c27f56d753162b8`.
Five consecutive reads of the 64-bit candidate value returned zero. It was not confirmed that there was an active world, nor the relationship with pause, clock or reproduction of the simulation. External reading also does not guarantee an atomic sample in the face of competing changes. The observer validates the hash of the executable on disk and the process path, checks the bytes of the two methods before reading the fields, and stops if the global pointer changes. It is neither a hook nor an event capture. With a test world open and running, repeat `node .\native\inspect_simulator.js PID` and compare with pause and resume. The REA evidence was exported in `evidencias-rea-simulador.json`.

### Comparison in loaded world

In the same process 4920, the existing Sunset Valley/Andrews match was loaded without saving. At normal speed, readings at approximately one second gave `87, 117, 147, 178, 208`; with the simulation paused, they gave `365, 365, 365, 365, 365`; after resuming they gave `443, 473, 504, 534, 564`. The interface showed the pause indicator and then normal speed. This supports that the observed field follows simulation ticks and freezes when paused in that execution; does not demonstrate behavior at other speeds, world transitions or multiple clients, nor does it establish tick equivalence between instances. The game was left paused, without saving changes to memory.

### Local TCP telemetry

`native/test_telemetry.js` starts local TCP receiver, Node bridge and x86 external observer in read-only mode. The bridge passes five samples as line-delimited JSON, with 64-bit version, sequence, and decimal value, and waits for confirmation of each. In process 4920, five samples `782` were received during pause; at normal speed, the server received `916, 946, 976, 1006, 1037`, confirming the five messages. A non-existent PID ended in error and did not generate false success. The game was paused after the test, without saving.

This proof uses memory reading in an external process and TCP loopback; it does not demonstrate that the DLL sends simulation data, that two PCs are connected, or that states are synchronized. The protocol is experimental and does not have authentication or reconnection.

### Native telemetry in the game process

`native/game_telemetry.cpp` implements an x86 DLL that validates the bytes of the two methods found by REA, reads the candidate field without calling internal functions and sends five samples to the loopback TCP receiver, with confirmation of each message. `native/inject_telemetry.cpp` loads the DLL into the existing process and invokes the explicit test export. The initiator checks the SHA-256 of the executable on disk and the injector checks the process path; This does not prove, in isolation, the bytes of the image already mapped. The DLL refuses execution in a different helper process (return 10).

In process 4920, while paused, the receiver recorded five `1201` values; at normal speed it registered `1324, 1354, 1384, 1414, 1444`. The export returned zero and the receiver confirmed the five messages in both tests. The DLL was loaded by runtime injection, not by the previously installed ASI, and remains in the process until the game closes. Network testing is local, without authentication or synchronization; the 64-bit sample may not be atomic. The match was paused after testing and was not saved.

### Local connection and reconnection
A second experimental DLL, `TS3PersistentTelemetry.dll`, holds a worker for up to 12 seconds, tries to connect in loopback, and tries again when the session is interrupted. In `node .\native\test_reconnect.js 4920`, the receiver purposely dropped the first connection after two samples. The DLL reconnected and sent ten more samples, all with the value `1729` of the paused game; the injector returned success. The test was repeated after correcting the receiver shutdown and confirmed the same sequence of connections. The interruption was of a TCP connection, not a crash proof and restart of the entire server process.

The test is limited in duration, uses one connection at a time, and restarts the numbering per session. It does not guarantee delivery of messages during the crash, nor authentication, persistence, synchronization or connectivity between PCs. The module remains loaded until the game closes; Repeated testing increases your reference count.

## Hybrid bridge mod and DLL

The user authorized the use of the mod to access events and data already exposed by the game, maintaining REA for native limits, such as wall geometry and construction mode. `probe/Observation.cs` now delivers to the `TS3ModBridge.dll` DLL selection and interaction events with `EventTypeId`, `SimDescriptionId`, `ObjectId` of the actor and target when available. A value of zero indicates the absence of an identifier in this prototype, not a proven global identity. The native 256-event queue uses synchronization, preserves FIFO, and counts discarded events when full; the callback does not perform network operations.

The mod and DLL compiled. `node .\tools\test-mod-bridge.js` ran a standalone C# x86 process and checked passthrough for native DLL, 64-bit integers, FIFO, and capacity limit. This test did not run the mod in the game, does not demonstrate DLL resolution by the game's runtime, does not send the queue over the network and does not validate IDs between installations or saves. The binaries are in `artifacts`; No packages or DLLs from this new bridge were installed. The queue consumer, integration with transport, packaging and in-game proofing are still missing.

As clues for future native analysis, a search of hash-verified TS3W bytes found strings `ScriptCore.Objects::Objects_GetPosition` and `Objects_GetTransform`; The associated function, ABI or input object has not yet been established. The Ghidra reanalysis initiated for this search was halted when the direction changed to the hybrid bridge; strings should not be confused with validated functions.

### Event package and network: progress and pending

The `TS3TransmitEvents` consumer sends events from the queue via local TCP, preserves the item until ACK and prevents concurrent consumption. A helper C# x86 test sent two synthetic events through the DLL and confirmed receipt, order and preservation of ID `18446744073709551600`. Failure after receipt and before ACK may result in duplicate resending; the worker lasts five seconds and does not attempt to reconnect. It is not a multiplayer server yet.
A `.package` was created with S3SA, XML and name map. The assembly was extracted from the first package and checked by SHA-256 against the original; the FNV64 key was also checked against the `teste01.package` key. The package and DLL were installed with their own names. The game listed `TS3MultiplayerObservation.package` in the scripts found screen, but two attempts, including with a name map, did not produce the expected log or load the DLL after selecting a Yes. Therefore, package recognition does not prove mod initialization, and there was no actual event transmitted. The cause has not yet been established.

The user authorized terminating TS3W and requested future windowed executions. After ending the testing process without saving, `Options.ini` was set to `fullscreen = 0`; this has been verified in the file, but has not yet been confirmed by a rerun. The installed DLL is in `Game/Bin/TS3ModBridge.dll` and the package in `Mods/Packages/TS3MultiplayerObservation.package`; both are their own testing artifacts and do not replace the previous files.

### Mod startup diagnostics

The user-nominated tutorial requires `[assembly: Tunable]` in addition to the attribute in the field. The first assembly did not have this attribute; has been fixed in `probe/Observation.cs` and presence has been confirmed in the compiled IL. The package XML has been extracted and contains `kInstantiator`; FNV64 matches `TS3MultiplayerObservation.Bootstrap`. The previous `scriptCache.package` was preserved in `artifacts` before testing. The v6 version also tries to show a notification when it finishes loading the world and marks bootstrap by native DLL.

TS3W was opened with `fullscreen = 0` and observed as window with title bar. Until the last check, neither the bootstrap log nor the native tag were observed; recognition of the package by the menu does not prove execution. The v6 session has reached the menu and validation in the world remains pending. The comparison of local flow with synthetic events remains valid, but there is still no proof of real event transmission. No residual cause was identified; not assert that the missing attribute was the only cause.

### Real event received by socket with memory bridge

Further testing showed in-game `EntryPointNotFoundException: TS3BridgePing`; REA confirmed the export with the correct name in the DLL, without demonstrating that the runtime resolved it. The approach was replaced, for testing, with an unmanaged memory area owned by the mod, with subscription and a single event slot, located by the native DLL in the process. The idea was inspired by S3IO; the implementation here is its own and uses a different event protocol.

On 2026-10-29, the windowed game, process 18128, loaded package v12. The DLL `artifacts/native/TS3ModBridge.dll` was injected and the receiver `tools/test-real-event-socket.js` listened on `127.0.0.1:47636`. Received and acknowledged a message with `eventType=370`, which the enumeration extracted from the game identifies as `kInteractionSuccess`. The worker returned 0 after ACK and the record was saved in `artifacts/real-event-socket-result.json`. Identifiers were transported as decimal text, but their semantics and cross-save correspondence were not independently validated.
The proof is local and limited: there is only one slot, additional events can be dropped while it is busy, the worker lasts 15 seconds, the DLL is injected manually, and there is no reconnection, authentication, or synchronization of two games. Socket confirmation does not demonstrate multiplayer synchronization or robustness under load. The subscription name and layout are experimental; the buffer remains allocated throughout the process.

### Sim selection between two windowed instances

The v13 package replaced the output slot with a circular queue of 256 entries and a one-event input box. `TS3RingBridge.asi` starts from the existing loader, finds the mod queue, connects to the local relay `127.0.0.1:47637`, preserves the event until ACK and reconnects when connection is lost. The game callback processes events received in the simulation thread; for now only `kEventSimSelected` is applied, by `SimDescription.Find` and `PlumbBob.SelectActor`. The limit of 200 events has been removed. The queue counts discards when full; it does not guarantee that there will never be a loss.

For testing on the same machine, the second instance uses a copy of the save and package in `artifacts/second-game/Documents`. An experimental hook redirects `SHGetFolderPathW` to this folder only when the process receives `TS3_TEST_DOCUMENTS`; the log confirmed use of the path. The same process receives a specific change in mutex `0xb9ab00183ae38de0`, after the attempt without it has terminated the second process. This adaptation is tied to this version of the executable and has not been validated as a general isolation solution.

On 2026-10-29, processes 19624 and 20352 opened in window and loaded copies of the same save. Selecting Victoria in process 19624 generated the event `source=19624-414151546 sequence=6 eventType=2 sim=154 targets=1` in the relay; process window 20352 now shows Victoria selected. Then selecting Beau in process 20352 generated `source=20352-414171265 sequence=10 eventType=2 sim=152 targets=1`; window 19624 now shows Beau selected. Both windows responded after testing. During subsequent observation there was no selection echo recorded, but the echo avoidance mechanism was not thoroughly tested.

Separately, with a previous instance, the relay was stopped, a selection was made, and the event arrived after the relay restarted; worker logs recorded loss and reconnection. Test `node .\\tools\\test-event-relay.js` passed ordering, deduplication, receiving client reconnection, full queue, and 64-bit IDs using test clients. This does not prove complete resilience of the two instances to restarts, bursts, or crashes in all phases.

The relay keeps queues only in memory, only serves loopback and does not authenticate players. The ACK to the sender confirms that the relay accepted the event, not that another game applied it; the input box is also recognized before its application. Redelivery may duplicate events on some failures, and output queue discard is possible. Sim IDs were compatible in this test of copies of the same save; other worlds and saves were not validated. Interactions, position, walls, world state and building are not yet reproduced in the other game. Concurrent execution and hooks are experimental; Do not save test matches as proof of integrity.

### Direct testing of the project DLL
The user did not need to mount it via the S3PE interface. The v7 package was generated using the `probe-project` build; the DLL extracted from S3SA has the same SHA-256 `fa62c51637e2a20bfaa40d952885e3f9ad39a56b68a0f35cb6551628e489517c`. The previous installed package and cache have been preserved in `artifacts`. The PID 20352 game launched in window, listed the package and loaded Sunset Valley. Neither the bootstrap log nor the `TS3BridgePing` tag were observed, and `TS3ModBridge.dll` was not included in the modules consulted after loading. Attempt to select another Sim was aborted due to user input detection; no reception or transmission of an actual event has been proven. The game remained open. The cause of the absence of the mark has not yet been determined.

### Later attempt: notification isolation

REA inspected build `fa62c516...`, confirmed x86 managed PE, metadata `v2.0.50727` and attributes in static inspection (`ev_364012b8578eafb4117dec7261ffcaf5463002ccbb2690306060356a81aff8b3`). `OnWorldLoad` was adjusted so that failure to display notification does not prevent listeners from registering, with different visual messages for the bridge and events. Version v8 was installed and Sunset Valley loaded; the native DLL was not in the list of modules and neither the log nor the marker was found. Version v9 adds event notification and was compiled and installed, preserving previous package and cache; PID 14612 opened in window. At the time of verification, the process was responding, but the game was not visible in the capture, and the v9 world was not loaded; there was also no marker or native DLL loaded. No actual events have been proven to be transmitted, and the cause of the initialization remains open.
