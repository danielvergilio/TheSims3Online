// Executes selected production codec bodies with real extracted EA types and
// fixture lookup boundaries. It never invokes or attaches to TS3W.exe.
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'probe/InteractionWireCodec.cs'), 'utf8');
const inventorySource = fs.readFileSync(path.join(root, 'probe/NetworkInventory.cs'), 'utf8');
function member(text, signature) {
  const start = text.indexOf(signature);
  if (start < 0) throw new Error('Production member missing: ' + signature);
  const brace = text.indexOf('{', start);
  let depth = 1, end = brace + 1;
  while (depth && end < text.length) {
    if (text[end] === '{') ++depth;
    if (text[end] === '}') --depth;
    ++end;
  }
  if (depth) throw new Error('Unclosed production member: ' + signature);
  return text.slice(start, end);
}
let selected = source.slice(0, source.indexOf('        private static bool TryCaptureInteraction('));
if (!selected || selected.length < 20000) throw new Error('Codec selection unexpectedly short');
// Keep write/read bodies verbatim; replace only the native environment lookups.
for (const signature of ['private static IPhoneCell WireFindPersonalPhone(', 'private static WirePersonalPhoneReference WireCapturePersonalPhone('])
  selected = selected.replace(member(source, signature), '');
for (const signature of ['private sealed class InventoryObjectIdentity', 'private static string InventoryIdentityKey(', 'private static void RememberNetworkInventoryObject('])
  selected += '\n' + member(inventorySource, signature);
selected += '\n    }\n}\n';
const generated = path.join(root, 'artifacts/InventoryReferenceCodecSelection.cs');
fs.writeFileSync(generated, selected, 'utf8');
const executable = path.join(root, 'artifacts/InventoryReferenceCodec-tests.exe');
const references = ['SimIFace', 'ScriptCore', 'Sims3GameplaySystems', 'Sims3GameplayObjects', 'UI'];
const build = spawnSync('C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe', [
  '/nologo', '/unsafe', '/target:exe', '/out:' + executable,
  ...references.map(name => '/reference:' + path.join(root, 'artifacts/references', name + '.dll')),
  generated, path.join(root, 'tools/tests/InventoryReferenceCodecHarness.cs'),
], {cwd: root, stdio: 'inherit'});
if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status || 1);
const test = spawnSync(executable, [path.join(root, 'artifacts/references')], {cwd: root, stdio: 'inherit'});
if (test.error) throw test.error;
process.exitCode = test.status === 0 ? 0 : 1;
