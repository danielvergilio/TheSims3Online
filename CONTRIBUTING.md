# Contributing

The current runtime runs on **native Windows, PowerShell, Steam TS3W 1.67 x86**. People with EA App or another edition can contribute to research and portability; see [ENGINE-RESEARCH-GUIDE.md](docs/ENGINE-RESEARCH-GUIDE.md). Before proposing a change, read [README.md](README.md), [AGENTS.md](AGENTS.md), [SETUP-AND-BUILD.md](docs/SETUP-AND-BUILD.md) and [AI-CONTRIBUTOR-GUIDE.md](docs/AI-CONTRIBUTOR-GUIDE.md). Tell us exactly which build, execution path, and protocol version you tested. Harness Node/C# results do not replace real play. The maintainer has chosen to publish without a code license for now; see note in README before reusing or redistributing.

## Local environment and dependencies

- Node.js with support for `fetch`, `crypto.randomUUID` and `fs.cpSync` (Node 18+); scripts use native modules, without general `npm install`.
- Visual Studio 2022 Build Tools with C++ x86 compiler for the ASIs, and .NET Framework 4.x `csc.exe` for the C# mod.
- Your own Steam installation `1.67.2.024037`, `Code:0.Steam-0.0.32`, `TS3W.exe`, with compatible ASI loader; `s3pe`/s3pi to package the mod.
- EA DLLs **extracted locally from the game** in `artifacts/simcore/`, `artifacts/scripts/` and `artifacts/gameplay/` by `node .\tools\extract-game-references.js`; This command checks the supported Steam hashes and prepares `artifacts/references/`.
- The S3MM hook uses a pinned upstream version in `tools/prepare-s3mm-experiment.js`; its builder requires a local IL dump in `artifacts/autoload-managed/`. The setup guide contains the commands. Do not substitute another version without checking tokens, hashes, and behavior.
- `NoIntroMaxis.package` is an optional local asset. The public mod package is built **without** it. Do not add a third-party copy to Git.

Run `node .\tools\setup-multiplayer.js --game "<TS3W.exe path>"` for the supported edition. It creates the ignored `multiplayer.config.json`, prepares the included [Sunset Valley baseline](docs/BASELINE-SAVE.md), stages release binaries, and installs native components. Use only disposable client copies for testing. `New-Multiplayer-Session.cmd` starts a new local session; the other shortcuts attempt to recover existing identities.

## Focused validation

Run the test related to your change. Examples that don't start the game:
```powershell
node .\tools\test-network-server.js
node .\tools\test-network-client.js
node .\tools\test-runtime-profile.js
node .\tools\test-game-version-policy.js
node .\tools\test-interaction-decisions.js
```
Once the local references are prepared, `node .\tools\build-player-spawn-package.js --without-nointro --output artifacts\github-build\test.package` compiles the DLL, bundler, and package. The bridge uses `.\native\build_ring_bridge.cmd test`; for overlay, layout and S3MM, follow [SETUP-AND-BUILD.md](docs/SETUP-AND-BUILD.md). These commands write to `artifacts/`, not Git. Do not run the old `install-v*` or `deploy-bridge-v*` scripts to test a current change.

For loading music, artwork, or captions, follow [LOADING-ASSETS.md](docs/LOADING-ASSETS.md). `node .\scripts\create-loading-assets.js --help` shows the three builders. Each run creates an isolated output directory and can select the package in local configuration; report the source format, package SHA-256, and what you observed on both loading screens. FFmpeg, s3pe/s3pi, and the .NET Framework compiler are required for these asset builds.

Before sending code:
```powershell
git status --short
git diff --check
git diff
```
Also run `node .\scripts\check-github-readiness.js` to review Git candidates. Do not add other `artifacts/`, saves, EA DLLs, third-party binaries, logs, dumps, or tokens to pull requests. The tracked baseline and reviewed packages/binaries under `release/` are the binary exceptions. Report a real-game test using disposable save copies, an exact version, reproducible actions, and the actual observations. Redact session IDs, credentials, and personal information from logs.

## How to choose a task

The main outstanding work is to capture and restore live state consistently for late input without `SaveGame` and without canceling all ongoing interaction. See [LIVE-STATE-RESUME.md](docs/LIVE-STATE-RESUME.md). Other tasks: reproduce the build from one's own installation, validate `/2` on two physical PCs, test remaining UI/Buy/Build paths, harden accepted game commands and imported packages before open public rooms, and document content limits. A temporary HTTPS/WSS invitation has passed specific same-PC game tests; see [DIRECT-LINK-TEST.md](docs/DIRECT-LINK-TEST.md). The graphical launcher, room choices and undeployed directory are documented in [LAUNCHER.md](docs/LAUNCHER.md). Do not expand support for EA App 1.69 by just changing the version check; the native bridge depends on the analyzed Steam build.

For TS3 API investigations, read [NRAAS-REFERENCE.md](docs/NRAAS-REFERENCE.md) first. NRaas is a code reference, not proof of this build's behavior. Record the version, file and method, static or runtime evidence, and the limits of the conclusion.
