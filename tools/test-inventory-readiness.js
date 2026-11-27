const {spawnSync} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const {extractMethod} = require('./csharp-method-source');
const root = path.resolve(__dirname, '..');
const fixture = path.join(root, 'artifacts', 'InventoryReadinessProduction.fixture.cs');
const executable = path.join(root, 'artifacts', 'InventoryReadinessHarness.exe');
const resolver = extractMethod(path.join(root, 'probe', 'NetworkInventory.cs'),
  'private static void ResolveImportedInventoryItems(List<InventoryReplicaItem> items, Inventory stage, ObjectIdTable objects)');
fs.writeFileSync(fixture, `using System; using System.Collections.Generic; using Sims3.Gameplay;
using Sims3.Gameplay.Interfaces; using Sims3.Gameplay.Abstracts; using Sims3.SimIFace; using Sims3.SimIFace.CustomContent;
namespace TS3MultiplayerObservation { public partial class Bootstrap { ${resolver} } }
`);
const built = spawnSync('C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe',
  ['/nologo', '/out:' + executable, path.join(root, 'tools/tests/InventoryReadinessHarness.cs'), fixture], {stdio: 'inherit'});
if (built.error) throw built.error;
if (built.status !== 0) process.exit(built.status === null ? 1 : built.status);
const tested = spawnSync(executable, [], {stdio: 'inherit'});
if (tested.error) throw tested.error;
if (tested.status === 0) { fs.unlinkSync(fixture); fs.unlinkSync(executable); }
process.exitCode = tested.status === null ? 1 : tested.status;
