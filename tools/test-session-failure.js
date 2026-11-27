const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { extractMethod } = require('./csharp-method-source');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'artifacts', 'SessionFailureHarness.exe');
const uiFixture = path.join(root, 'artifacts', 'SessionFailureUiTick.fixture.cs');
const observation = path.join(root, 'probe', 'Observation.cs');
const uiMethods = ['private static void SubscribeUiTick()', 'private static void UnsubscribeUiTick()',
  'private static void OnUiTick(WindowBase sender, UIEventArgs args)'].map(signature => extractMethod(observation, signature));
fs.writeFileSync(uiFixture, `using Sims3.UI;\nnamespace TS3MultiplayerObservation { public partial class Bootstrap {\n${uiMethods.join('\n')}\n} }\n`);
const sources = ['tools/tests/SessionFailureHarness.cs', 'probe/SessionFailure.cs', 'probe/NetworkPump.cs', 'probe/SessionPolicy.cs', uiFixture];
const result = spawnSync('C:\\Windows\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe',
  ['/nologo', '/unsafe', '/out:' + output, ...sources.map(source => path.resolve(root, source))], { stdio: 'inherit' });
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status || 1);
const test = spawnSync(output, [], { stdio: 'inherit' });
if (test.error) throw test.error;
if (test.status === 0) { fs.unlinkSync(output); fs.unlinkSync(uiFixture); }
process.exit(test.status || 0);
