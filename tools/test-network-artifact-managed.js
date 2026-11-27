const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {extractMethod} = require('./csharp-method-source');
const root = path.resolve(__dirname, '..');
const selected = ['private static unsafe bool PlayerConfigurationReady',
  'private static unsafe bool PlayerNetworkTransportEnabled', 'private static string PlayerMarker(int slot)']
  .map(signature => extractMethod(path.join(root, 'probe/PlayerBootstrap.cs'), signature));
const generated = path.join(root, 'artifacts/NetworkArtifactConfiguration.cs');
const output = path.join(root, 'artifacts/NetworkArtifactHarness.exe');
fs.writeFileSync(generated, `using System;namespace TS3MultiplayerObservation{public partial class Bootstrap{${selected.join('\n')}}}\n`);
const compiler = 'C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe';
const result = spawnSync(compiler, ['/nologo', '/unsafe', '/target:exe', '/out:' + output,
  path.join(root, 'probe/NativeBridgeInterop.cs'), generated,
  path.join(root, 'tools/tests/NetworkArtifactHarness.cs')], {stdio: 'inherit'});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status || 1);
const test = spawnSync(output, [], {stdio: 'inherit'});
if (test.error) throw test.error;
if (test.status === 0) {fs.unlinkSync(output);fs.unlinkSync(generated);}
process.exitCode = test.status || 0;
