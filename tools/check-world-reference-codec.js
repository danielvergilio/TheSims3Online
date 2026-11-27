const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'probe/InteractionWireCodec.cs'), 'utf8');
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
  'private sealed class WireWorldReference',
  'private sealed class WirePersonalPhoneReference',
  'private sealed class WireWriter', 'private sealed class WireReader',
  'private static string WireTypeId(', 'private static bool WireAssemblyAllowed(', 'private static bool WireClosedTypeAllowed(',
  'private static string WireEncodeString(', 'private static string WireBase64Encode(', 'private static byte[] WireBase64Decode(',
  'private static string WireWorldKey(', 'private static WireWorldReference WireCaptureWorldReference(',
  'private static void WireWriteWorldReference(', 'private static WireWorldReference WireReadWorldReference(',
  'private static void WireValidateWorldReference(', 'private static void WireValidateWorldReferenceCodec(',
  'private static IPhoneCell WireMatchPersonalPhone(', 'private static void WireWritePersonalPhone(',
  'private static WirePersonalPhoneReference WireReadPersonalPhone(', 'private static void WireValidatePersonalPhoneCodec(',
].map(member);
const generated = path.join(root, 'artifacts/WorldReferenceCodecSelection.cs');
fs.writeFileSync(generated, `using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text;
using Sims3.Gameplay.Core;
using Sims3.Gameplay.Controllers;
using Sims3.Gameplay.Interfaces;
using Sims3.SimIFace;
internal static class WorldReferenceCodecSelection {
private const int WireLimit = 1048576;
private const string WireBase64Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
${methods.join('\n')}
public static string WorldKey(WorldName world, string file) { return WireWorldKey(world, file); }
public static object Capture(IGameObject value, string world) { return WireCaptureWorldReference(value, world); }
public static string Encode(object value) { WireWriter writer = new WireWriter(); WireWriteWorldReference(writer, (WireWorldReference)value); return writer.Text.ToString(); }
public static object Decode(string value) { WireReader reader = new WireReader(value); object result = WireReadWorldReference(reader, reader.Token()); reader.End(); return result; }
public static void Validate(object value, string world, IGameObject candidate) { WireValidateWorldReference((WireWorldReference)value, world, candidate); }
public static string TypeId(Type type) { return WireTypeId(type); }
public static IPhoneCell MatchPhone(IPhoneCell match, IPhoneCell candidate, string type, bool owned) { return WireMatchPersonalPhone(match, candidate, type, owned); }
public static void SelfTest() { WireValidateWorldReferenceCodec(); WireValidatePersonalPhoneCodec(); }
}
`, 'utf8');
const executable = path.join(root, 'artifacts/WorldReferenceCodec-tests.exe');
const references = ['SimIFace', 'ScriptCore', 'Sims3GameplaySystems', 'Sims3GameplayObjects', 'UI'];
const build = spawnSync('C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe', [
  '/nologo', '/target:exe', '/out:' + executable,
  ...references.map(name => '/reference:' + path.join(root, 'artifacts/references', name + '.dll')),
  generated, path.join(root, 'tools/tests/WorldReferenceCodecHarness.cs'),
], {cwd: root, stdio: 'inherit'});
if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status || 1);
const test = spawnSync(executable, [path.join(root, 'artifacts/references')], {cwd: root, stdio: 'inherit'});
if (test.error) throw test.error;
process.exitCode = test.status === 0 ? 0 : 1;
