const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const evidenceDir = path.join(root, 'artifacts', 'autoload-managed');
fs.mkdirSync(evidenceDir, {recursive:true});
const ildasm = process.env.TS3_INVENTORY_ILDASM || 'ildasm.exe';
const args = process.argv.slice(2);

if (args[0] === 'dump') {
  const input = path.resolve(root, args[1]);
  const type = args[2];
  const outputName = type === 'all' ? `${path.basename(input, '.dll')}-all` : type.replace(/[^a-z0-9]/gi, '_');
  const output = path.resolve(evidenceDir, `managed-flow-${outputName}.il`);
  if (fs.existsSync(output)) throw new Error(`Refusing to overwrite ${output}`);
  const result = spawnSync(ildasm, ['/text', '/utf8', '/tokens', '/noca', '/nobar', ...(type === 'all' ? [] : [`/item:${type}`]), input, `/out=${output}`], {
    cwd: evidenceDir, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024,
  });
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || `ildasm exited ${result.status}`);
  console.log(JSON.stringify({input, sha256: crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'), type, output, bytes: fs.statSync(output).size}));
} else if (args[0] === 'extract') {
  const input = path.resolve(root, args[1]);
  const type = args[2];
  const output = path.resolve(evidenceDir, `managed-flow-extracted-${type.replace(/[^a-z0-9]/gi, '_')}.il`);
  if (fs.existsSync(output)) throw new Error(`Refusing to overwrite ${output}`);
  const lines = fs.readFileSync(input, 'utf8').split(/\r?\n/);
  const start = lines.findIndex(line => line.startsWith('.class ') && line.endsWith(` ${type}`));
  if (start < 0) throw new Error(`Type ${type} not found in ${input}`);
  const end = lines.findIndex((line, index) => index > start && line === `} // end of class ${type}`);
  if (end < 0) throw new Error(`Type end not found: ${type}`);
  const body = [`// Extracted from ${input}`, `// Original lines ${start + 1}-${end + 1}; IL and tokens unchanged.`, ...lines.slice(start, end + 1), ''].join('\n');
  fs.writeFileSync(output, body, {encoding: 'utf8', flag: 'wx'});
  console.log(JSON.stringify({input, type, output, sourceStartLine: start + 1, sourceEndLine: end + 1}));
} else if (args[0] === 'inventory') {
  const input = path.resolve(root, args[1]);
  const output = path.resolve(evidenceDir, `managed-flow-${path.basename(input, '.dll')}-inventory.il`);
  if (fs.existsSync(output)) throw new Error(`Refusing to overwrite ${output}`);
  const result = spawnSync(ildasm, ['/text', '/utf8', '/tokens', '/noca', '/nobar', '/noil', '/classlist', input, `/out=${output}`], {
    cwd: evidenceDir, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024,
  });
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || `ildasm exited ${result.status}`);
  console.log(JSON.stringify({input, output, bytes: fs.statSync(output).size}));
} else if (args[0] === 'identity') {
  for (const directory of args.slice(1)) {
    for (const entry of fs.readdirSync(path.resolve(root, directory))) {
      if (!entry.endsWith('.dll')) continue;
      const input = path.resolve(root, directory, entry);
      console.log(JSON.stringify({input, bytes: fs.statSync(input).size, sha256: crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex')}));
    }
  }
} else if (args[0] === 'lines') {
  const input = path.resolve(root, args[1]);
  const start = Number(args[2]);
  const end = Number(args[3]);
  const stream = fs.createReadStream(input, {encoding: 'utf8'});
  const reader = require('node:readline').createInterface({input: stream, crlfDelay: Infinity});
  let lineNumber = 0;
  reader.on('line', line => {
    lineNumber++;
    if (lineNumber >= start && lineNumber <= end) console.log(`${lineNumber}: ${line}`);
    if (lineNumber >= end) {
      reader.close();
      stream.destroy();
    }
  });
} else {
  throw new Error('Usage: dump <assembly> <type|all> | extract <IL> <type> | inventory <assembly> | identity <directories...> | lines <file> <start> <end>');
}
