const {spawnSync} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const {extractMethod} = require('./csharp-method-source');
const root = path.resolve(__dirname, '..');
const production = path.join(root, 'probe', 'NetworkInventory.cs');
const fixture = path.join(root, 'artifacts', 'InventoryCommitSafetyProduction.fixture.cs');
const executable = path.join(root, 'artifacts', 'InventoryCommitSafetyHarness.exe');
const benchmarking = process.argv.includes('--benchmark');
const signatures = ['private static bool CanCommitNetworkInventory(Sim actor)',
  'private static string NetworkInventoryCommitDeferReason(Sim actor)',
  'private static string NetworkInventoryPlayerDeferReason(Sim actor, Inventory replacing)',
  'private static bool NetworkInventoryReferenceInUse(object value, Inventory replacing)',
  'private static bool NetworkInventoryFieldsReference(object value, Inventory replacing)',
  'private static FieldInfo[] NetworkInventoryReferenceFields(Type type)',
  'private static bool NetworkInventoryInteractionReferences(InteractionInstance interaction, Inventory replacing)'];
const methods = signatures.map(signature => extractMethod(production, signature));
fs.writeFileSync(fixture, `using System; using System.Reflection; using System.Collections.Generic; using Sims3.Gameplay; using Sims3.Gameplay.Actors;
using Sims3.Gameplay.CAS; using Sims3.Gameplay.Interfaces; using Sims3.Gameplay.Interactions; using Sims3.Gameplay.Abstracts; using Sims3.SimIFace;
namespace TS3MultiplayerObservation { public partial class Bootstrap {
private static readonly Dictionary<Type, FieldInfo[]> sNetworkInventoryReferenceFields = new Dictionary<Type, FieldInfo[]>();
${methods.join('\n')} } }
`);
const built = spawnSync('C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe',
  ['/nologo', ...(benchmarking ? ['/define:INVENTORY_REFERENCE_PERF'] : []), '/out:' + executable, path.join(root, 'tools/tests/InventoryCommitSafetyHarness.cs'), fixture], {stdio: 'inherit'});
if (built.error) throw built.error;
if (built.status !== 0) process.exit(built.status === null ? 1 : built.status);
const tested = spawnSync(executable, [], {stdio: benchmarking ? 'pipe' : 'inherit', encoding: 'utf8'});
if (tested.error) throw tested.error;
if (benchmarking) {
  process.stdout.write(tested.stdout || ''); process.stderr.write(tested.stderr || '');
  if (tested.status === 0) fs.writeFileSync(path.join(root, 'artifacts/performance-inventory-reference.txt'), tested.stdout, 'utf8');
}
if (tested.status === 0) { fs.unlinkSync(fixture); fs.unlinkSync(executable); }
process.exitCode = tested.status === null ? 1 : tested.status;
