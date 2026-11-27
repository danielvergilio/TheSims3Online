// Pure production state/codec functions run with real EA scalar types.
// No game process or native game service is invoked.
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
function member(source, signature) {
  const start = source.indexOf(signature);
  if (start < 0) throw Error('Missing production member ' + signature);
  let end = source.indexOf('{', start), depth = 1;
  for (++end; depth && end < source.length; ++end) {
    if (source[end] === '{') ++depth;
    if (source[end] === '}') --depth;
  }
  if (depth) throw Error('Unclosed production member ' + signature);
  return source.slice(start, end);
}
const source = fs.readFileSync(path.join(root, 'probe/PlayerSessionState.cs'), 'utf8');
const codec = fs.readFileSync(path.join(root, 'probe/InteractionWireCodec.cs'), 'utf8');
// The existing codec fixture supplies managed object/world lookup boundaries.
const prepare = spawnSync(process.execPath, [path.join(root, 'tools/check-inventory-reference-codec.js')], {cwd: root, stdio: 'inherit'});
if (prepare.error) throw prepare.error;
if (prepare.status !== 0) process.exit(prepare.status || 1);
const signatures = [
  'private sealed class PlayerFundsSnapshot', 'private sealed class PlayerRelationshipSnapshot',
  'private static void ReceivePlayerSessionState(', 'private static FieldInfo[] PlayerRelationshipScalarFields(',
  'private static void WritePlayerRelationshipFields(', 'private static object[] ReadPlayerRelationshipFields(',
  'private static string PlayerRelationshipPath(', 'private static string PlayerRelationshipPairKey(',
  'private static string PlayerRelationshipPath(int slot,',
  'private static string EncodePlayerRelationship(', 'private static PlayerRelationshipSnapshot DecodePlayerRelationship(',
  'private static object PlayerRelationshipOrientedValue(',
];
const generated = path.join(root, 'artifacts/PlayerSessionStateSelection.cs');
fs.writeFileSync(generated, `using System;using System.Reflection;using System.Globalization;using System.Collections.Generic;
using Sims3.Gameplay.CAS;using Sims3.Gameplay.Socializing;using Sims3.Gameplay.Utilities;
namespace TS3MultiplayerObservation { public partial class Bootstrap {
${signatures.map(signature => member(source, signature)).join('\n')}
${member(codec, 'private static ulong WireHash(')}
} }\n`);
const executable = path.join(root, 'artifacts/PlayerSessionState-tests.exe');
const names = ['SimIFace', 'ScriptCore', 'Sims3GameplaySystems', 'Sims3GameplayObjects', 'UI'];
const compiled = spawnSync('C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe', [
  '/nologo', '/unsafe', '/target:exe', '/main:PlayerSessionStateTestProgram', '/out:' + executable,
  ...names.map(name => '/reference:' + path.join(root, 'artifacts/references', name + '.dll')),
  path.join(root, 'artifacts/InventoryReferenceCodecSelection.cs'),
  path.join(root, 'tools/tests/InventoryReferenceCodecHarness.cs'), generated,
  path.join(root, 'tools/tests/PlayerSessionStateHarness.cs'),
], {cwd: root, stdio: 'inherit'});
if (compiled.error) throw compiled.error;
if (compiled.status !== 0) process.exit(compiled.status || 1);
const result = spawnSync(executable, [path.join(root, 'artifacts/references')], {cwd: root, stdio: 'inherit'});
if (result.error) throw result.error;
process.exitCode = result.status === 0 ? 0 : 1;
