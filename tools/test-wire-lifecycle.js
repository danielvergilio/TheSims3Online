const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const {extractMethod} = require('./csharp-method-source');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'artifacts', 'WireLifecycleHarness.exe');
const bootstrapFixture = path.join(root, 'artifacts/WireLifecycleBootstrap.fixture.cs');
const bootstrapMethods = ['private static bool PlayerBootstrapComplete',
  'private static bool PrepareNetworkBootstrapForCommand(']
  .map(signature => extractMethod(path.join(root, 'probe/PlayerBootstrap.cs'), signature));
fs.writeFileSync(bootstrapFixture, `using System;using Sims3.Gameplay.Interactions;using Sims3.SimIFace;
namespace TS3MultiplayerObservation{public partial class Bootstrap{${bootstrapMethods.join('\n')}}}\n`);
const sources = ['tools/tests/WireLifecycleHarness.cs', 'probe/NetworkLifecycle.cs',
  'probe/NetworkInteractions.cs', 'probe/ServerCoordination.cs', 'probe/WireInteractionCallbacks.cs', 'probe/SessionFailure.cs', path.relative(root, bootstrapFixture)];
const result = spawnSync('C:\\Windows\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe',
  ['/nologo', '/unsafe', '/out:' + output, ...sources.map(source => path.join(root, source))], { stdio: 'inherit' });
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status || 1);
const test = spawnSync(output, [], { stdio: 'inherit' });
if (test.error) throw test.error;
if (test.status === 0) {fs.unlinkSync(output);fs.unlinkSync(bootstrapFixture);}
process.exit(test.status || 0);
