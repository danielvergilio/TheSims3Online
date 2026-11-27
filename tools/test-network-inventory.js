const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'artifacts', 'inventory-tests');
fs.mkdirSync(output, {recursive: true});
const production = fs.readFileSync(path.join(root, 'probe', 'InteractionWireCodec.cs'), 'utf8');
function declaration(marker) {
  const start = production.indexOf(marker);
  if (start < 0) throw new Error('Missing production declaration: ' + marker);
  const open = production.indexOf('{', start);
  let depth = 1, quote = null, escaped = false;
  for (let i = open + 1; i < production.length; ++i) {
    const character = production[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === quote) quote = null;
    } else if (character === '"' || character === "'") quote = character;
    else if (character === '{') ++depth;
    else if (character === '}' && --depth === 0) return production.slice(start, i + 1);
  }
  throw new Error('Unbalanced production declaration: ' + marker);
}
const wire = `using System; using System.Collections.Generic; using System.Globalization; using System.Text;
namespace TS3MultiplayerObservation { public partial class Bootstrap {
private const int WireLimit = 1048576;
${declaration('private sealed class WireWriter')}
${declaration('private sealed class WireReader')}
} }
`;
const wirePath = path.join(output, 'ProductionWirePrimitives.cs');
fs.writeFileSync(wirePath, wire);
const executable = path.join(output, 'InventoryCodecTests.exe');
const result = spawnSync('C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe', [
  '/nologo', '/target:exe', '/out:' + executable,
  path.join(root, 'probe', 'InventoryWireCodec.cs'),
  path.join(root, 'tools', 'inventory-codec-tests.cs'), wirePath,
], {cwd: root, encoding: 'utf8'});
process.stdout.write(result.stdout || ''); process.stderr.write(result.stderr || '');
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status === null ? 1 : result.status);
const tested = spawnSync(executable, [], {cwd: root, stdio: 'inherit'});
if (tested.error) throw tested.error;
process.exitCode = tested.status === null ? 1 : tested.status;
