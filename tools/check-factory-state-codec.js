const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'probe/InteractionWireCodec.cs'), 'utf8');
// Execute the production field selector and assignment unchanged, against the
// actual extracted game types. The standalone wrapper avoids Bootstrap's live
// game startup and does not substitute a mock EA type hierarchy.
function member(signature) {
  const start = source.indexOf(signature);
  if (start < 0) throw new Error('Production member missing: ' + signature);
  const brace = source.indexOf('{', start);
  let depth = 1;
  let end = brace + 1;
  while (depth && end < source.length) {
    if (source[end] === '{') ++depth;
    if (source[end] === '}') --depth;
    ++end;
  }
  if (depth) throw new Error('Unclosed production member: ' + signature);
  return source.slice(start, end);
}
const methods = [
  'private static string WireTypeId(',
  'private static bool WireAssemblyAllowed(',
  'private static bool WireClosedTypeAllowed(',
  'private static List<FieldInfo> WireGetFields(',
  'private static bool WireIsInteractionInfrastructure(',
  'private static bool WireInstanceDataField(',
  'private static bool WireFactoryStateType(',
  'private static void WireValidateDefinitionAliases(',
  'private static void WireValidateFactoryFieldPolicy(',
  'private sealed class WireFieldValue',
  'private static void WireSetFields(',
].map(member);
const generated = path.join(root, 'artifacts/FactoryStateCodecSelection.cs');
fs.writeFileSync(generated, `using System;
using System.Collections.Generic;
using System.Reflection;
using Sims3.Gameplay.Actors;
using Sims3.Gameplay.Autonomy;
using Sims3.Gameplay.Core;
using Sims3.Gameplay.Interactions;
using Sims3.Gameplay.Socializing;
using Sims3.Gameplay.Utilities;
using Sims3.SimIFace;
internal static class FactoryStateCodecSelection {
private const BindingFlags WireFields = BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.DeclaredOnly;
${methods.join('\n')}
public static List<FieldInfo> Fields(Type type, bool interaction) { return WireGetFields(type, interaction); }
public static bool IsData(FieldInfo field) { return WireInstanceDataField(field); }
public static bool IsFactory(Type type) { return WireFactoryStateType(type, 0); }
public static void ValidateAliases(InteractionInstance instance) { WireValidateDefinitionAliases(instance); }
public static void ValidatePolicy() { WireValidateFactoryFieldPolicy(); }
public static void ApplyDefaults(object instance, List<FieldInfo> fields) {
  List<WireFieldValue> values = new List<WireFieldValue>();
  foreach (FieldInfo field in fields) values.Add(new WireFieldValue { Owner = WireTypeId(field.DeclaringType), Name = field.Name,
    Value = field.FieldType.IsValueType ? Activator.CreateInstance(field.FieldType) : null });
  WireSetFields(instance, fields, values);
}
}
`, 'utf8');
const refs = ['SimIFace', 'ScriptCore', 'Sims3GameplaySystems', 'Sims3GameplayObjects', 'UI'];
const executable = path.join(root, 'artifacts/FactoryStateCodec-tests.exe');
const build = spawnSync('C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe', [
  '/nologo', '/target:exe', '/nowarn:0649', '/out:' + executable,
  ...refs.map(name => '/reference:' + path.join(root, 'artifacts/references', name + '.dll')),
  generated, path.join(root, 'tools/tests/FactoryStateCodecHarness.cs'),
], {cwd: root, stdio: 'inherit'});
if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status || 1);
const test = spawnSync(executable, [path.join(root, 'artifacts/references')], {cwd: root, stdio: 'inherit'});
if (test.error) throw test.error;
process.exitCode = test.status === 0 ? 0 : 1;
