const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const base = path.join(root, 'artifacts', 'cli-arguments');
const mode = process.argv[2] || 'schema';
const files = ['catalog.json', 'managed-inventory.json', 'managed-evidence.json', 'native-inventory.json', 'native-reviewed.json'];
const binaryPath = 'C:/Program Files (x86)/Steam/steamapps/common/The Sims 3/Game/Bin/TS3W.exe';
const categories = {
  'Prioridade operacional': ['w', 'worldFile', 'SimWhileMinimized', 'tutorial', 'tutorialIntro'],
  'Complementar ao probe': ['autonomy'],
  'Laboratorio e diagnostico': ['SimulatorRandomSeed', 'campos', 'camtarget', 'camfly', 'DebugLoadScreen', 'enablespawnerwarnings', 'opportunitiesvalidation', 'soaktest', 'AssertOnRetestingDnPNodes', 'SaveDnPHistory', 'verifyDnPUI'],
  'Fora do preset por risco ou alteracao de politica': ['speed', 'nodialogs', 'hideTNS', 'ScriptErrorAction', 'ForceShowSaveDialog', 'soaknsave', 'season', 'enableLifeEvents', 'enableLifeEventSharing', 'enableLifeEventLightweightMode', 'editInGameMode', 'saveInGameMode', 'eigpauseoverride', 'NoGameEntry', 'NoPlayFlow', 'cas', 'gameflow', 'gameplay', 'ccinstall', 'ccuninstall', 'ccenable', 'ccinstautoclose', 'nocc', 'ignoreMods', 'LoadScriptStacks', 'SaveScriptStacks', 'ResetScriptState', 'DisableIncompleteScripts', 'allscripts', 'gameplayscripts', 'systemscripts', 'script', 'simtest', 'NoInactiveIdle', 'AllowSimIdle', 'NoRender', 'RenderNoFill', 'MT', 'ST', 'SP', 'resetOptions', 'createObjectDefault', 'DebugCrapUi', 'enableCABEditing', 'localChallengeTest', 'nopathplan', 'nopathplanload', 'nopathplanning', 'nopathplanningload'],
};
function triage() {
  const data = JSON.parse(fs.readFileSync(path.join(base, 'catalog.json'), 'utf8'));
  const seen = new Set();
  const result = [];
  for (const [category, names] of Object.entries(categories)) for (const name of names) {
    const e = data.entries.find(x => x.name.toLowerCase() === name.toLowerCase());
    if (!e || seen.has(e.name)) throw new Error(`Invalid or duplicate classification: ${name}`);
    seen.add(e.name);
    result.push({ name: e.name, group: e.group, category });
  }
  for (const e of data.entries.filter(x => !seen.has(x.name))) {
    const category = e.name === 'disablestoryprogression' ? 'Protecao inicial aplicada'
      : ['Vídeo', 'Áudio', 'Câmera', 'Gravação', 'Idioma'].includes(e.group) ? 'Preferencia local ou desempenho sem ganho de sync demonstrado'
      : 'Sem utilidade demonstrada; sem consumidor completo nesta revisao';
    result.push({ name: e.name, group: e.group, category });
  }
  if (result.length !== 239 || data.families.length !== 24) throw new Error('Inventory changed; review coverage again');
  return { entries: result, families: data.families };
}
function peFile() {
  const data = fs.readFileSync(binaryPath);
  const pe = data.readUInt32LE(0x3c), count = data.readUInt16LE(pe + 6), optSize = data.readUInt16LE(pe + 20);
  const imageBase = data.readUInt32LE(pe + 24 + 28), sections = [];
  for (let i = 0; i < count; i++) {
    const p = pe + 24 + optSize + i * 40;
    sections.push({ name: data.subarray(p, p + 8).toString('ascii').replaceAll('\0', ''), rva: data.readUInt32LE(p + 12), rawSize: data.readUInt32LE(p + 16), raw: data.readUInt32LE(p + 20), flags: data.readUInt32LE(p + 36) });
  }
  function offset(rva) {
    const s = sections.find(x => rva >= x.rva && rva < x.rva + x.rawSize);
    if (!s) throw new Error(`Unmapped RVA ${rva.toString(16)}`);
    return s.raw + rva - s.rva;
  }
  return { data, imageBase, sections, pe, offset };
}
function shape(value, depth = 0) {
  if (depth > 2) return Array.isArray(value) ? `array(${value.length})` : typeof value;
  if (Array.isArray(value)) return { length: value.length, first: value.length ? shape(value[0], depth + 1) : null };
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v, depth + 1)]));
  return typeof value === 'string' && value.length > 140 ? value.slice(0, 140) + '...' : value;
}
function walk(value, visit) {
  if (!value || typeof value !== 'object') return;
  visit(value);
  for (const v of Object.values(value)) if (v && typeof v === 'object') walk(v, visit);
}
if (mode === 'schema') {
  for (const file of files) {
    if (fs.existsSync(path.join(base, file))) console.log(file, JSON.stringify(shape(JSON.parse(fs.readFileSync(path.join(base, file), 'utf8'))), null, 2));
  }
} else if (mode === 'find') {
  const file = process.argv[3];
  if (!files.includes(file)) throw new Error('Unsupported evidence file');
  const wanted = new Set(process.argv.slice(4).map(x => x.toLowerCase()));
  const data = JSON.parse(fs.readFileSync(path.join(base, file), 'utf8'));
  walk(data, obj => {
    const key = obj.name || obj.literal;
    if (typeof key === 'string' && wanted.has(key.toLowerCase())) console.log(JSON.stringify(obj, null, 2));
  });
} else if (mode === 'names') {
  const data = JSON.parse(fs.readFileSync(path.join(base, 'catalog.json'), 'utf8'));
  const groups = {};
  for (const entry of data.entries) (groups[entry.group] ||= []).push(entry.name);
  console.log(JSON.stringify({ groups, families: data.families }, null, 2));
} else if (mode === 'select') {
  const data = JSON.parse(fs.readFileSync(path.join(base, 'catalog.json'), 'utf8'));
  const inv = JSON.parse(fs.readFileSync(path.join(base, 'managed-inventory.json'), 'utf8'));
  const wanted = new Set(process.argv.slice(3).map(x => x.toLowerCase()));
  for (const e of data.entries.filter(x => wanted.has(x.name.toLowerCase()))) {
    const m = inv.flags.find(x => x.literal.toLowerCase() === e.name.toLowerCase());
    console.log(JSON.stringify({ name: e.name, readTypes: e.readTypes, syntax: e.syntax, purpose: e.purpose,
      native: e.native, managed: m ? { purpose: m.purpose, defaults: m.defaults, calls: m.calls, helpers: m.helperEvidence } : e.managed }, null, 2));
  }
} else if (mode === 'methods') {
  const data = JSON.parse(fs.readFileSync(path.join(base, 'managed-evidence.json'), 'utf8'));
  const wanted = process.argv.slice(3);
  for (const m of data.methods) {
    if (wanted.some(x => m.id === x || m.method.includes(x))) {
      const { instructions, references, ...rest } = m;
      console.log(JSON.stringify(rest, null, 2));
    }
  }
} else if (mode === 'il-window') {
  const data = JSON.parse(fs.readFileSync(path.join(base, 'managed-evidence.json'), 'utf8'));
  const m = data.methods.find(x => x.id === process.argv[3]);
  if (!m) throw new Error('Unknown method');
  console.log(`${m.id} ${m.method} ${m.source}:${m.startLine}`);
  const lines = m.il.split('\n');
  const match = process.argv[4] || 'FindSwitch';
  const radius = Number(process.argv[5] || 12);
  const indices = new Set();
  for (let i = 0; i < lines.length; i++) if (lines[i].includes(match)) {
    for (let j = Math.max(0, i - radius); j <= Math.min(lines.length - 1, i + radius); j++) indices.add(j);
  }
  for (const i of [...indices].sort((a, b) => a - b)) console.log(lines[i]);
} else if (mode === 'sources') {
  const data = JSON.parse(fs.readFileSync(path.join(base, 'catalog.json'), 'utf8'));
  const wanted = new Set(process.argv.slice(3).map(x => x.toLowerCase()));
  for (const e of data.entries.filter(x => wanted.has(x.name.toLowerCase()))) {
    console.log(`${e.name}: ${e.native.map(x => `${x.va || x.call} ${x.path || 'native-reviewed.json'}`).join('; ')} ${JSON.stringify(e.managed)}`);
  }
} else if (mode === 'disasm') {
  const start = process.argv[3];
  const end = process.argv[4];
  if (![start, end].every(x => /^0x[\da-f]+$/i.test(x))) throw new Error('Expected explicit VA range');
  const dumpbin = 'C:/Program Files (x86)/Microsoft Visual Studio/2022/BuildTools/VC/Tools/MSVC/14.44.35207/bin/Hostx64/x86/dumpbin.exe';
  const binary = 'C:/Program Files (x86)/Steam/steamapps/common/The Sims 3/Game/Bin/TS3W.exe';
  const result = spawnSync(dumpbin, ['/disasm:bytes', `/range:${start},${end}`, binary], { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024, windowsHide: true });
  if (result.error || result.status !== 0) throw result.error || new Error(result.stderr);
  const target = path.join(__dirname, `mp-options-review.native-${start.slice(2)}-${end.slice(2)}.asm.txt`);
  if (!fs.existsSync(target)) fs.writeFileSync(target, result.stdout, { flag: 'wx' });
  else if (fs.readFileSync(target, 'utf8') !== result.stdout) throw new Error('Existing evidence differs');
  console.log(result.stdout);
} else if (mode === 'native-refs') {
  const pe = peFile();
  for (const literal of process.argv.slice(3)) {
    const value = Number(literal), hits = [];
    for (const s of pe.sections.filter(x => x.flags & 0x20000000)) {
      for (let p = s.raw; p <= s.raw + s.rawSize - 4; p++) if (pe.data.readUInt32LE(p) === value) {
        hits.push('0x' + (pe.imageBase + s.rva + p - s.raw).toString(16));
      }
    }
    console.log(literal, JSON.stringify(hits));
  }
} else if (mode === 'native-strings') {
  const pe = peFile();
  for (const literal of process.argv.slice(3)) {
    const rva = Number(literal) - pe.imageBase;
    const s = pe.sections.find(x => rva >= x.rva && rva < x.rva + x.rawSize);
    if (!s) throw new Error('Unmapped VA');
    const p = s.raw + rva - s.rva, bytes = pe.data.subarray(p, p + 200);
    console.log(literal, JSON.stringify({ ascii: bytes.toString('latin1').split('\0')[0], utf16: bytes.toString('utf16le').split('\0')[0] }));
  }
} else if (mode === 'native-imports') {
  const pe = peFile();
  const wanted = new Set(process.argv.slice(3).map(Number));
  const cString = rva => pe.data.toString('ascii', pe.offset(rva)).split('\0')[0];
  const importRva = pe.data.readUInt32LE(pe.pe + 24 + 96 + 8);
  let p = pe.offset(importRva);
  while (pe.data.readUInt32LE(p) || pe.data.readUInt32LE(p + 16)) {
    const lookup = pe.data.readUInt32LE(p) || pe.data.readUInt32LE(p + 16);
    const firstThunk = pe.data.readUInt32LE(p + 16), dll = cString(pe.data.readUInt32LE(p + 12));
    for (let i = 0; ; i++) {
      const nameRva = pe.data.readUInt32LE(pe.offset(lookup) + i * 4);
      if (!nameRva) break;
      const iat = pe.imageBase + firstThunk + i * 4;
      if (wanted.has(iat)) console.log(JSON.stringify({ iat: '0x' + iat.toString(16), dll, name: nameRva & 0x80000000 ? `ordinal ${nameRva & 0xffff}` : cString(nameRva + 2) }));
    }
    p += 20;
  }
} else if (mode === 'triage') {
  const data = triage(), counts = {}, groups = {};
  for (const x of data.entries) {
    counts[x.category] = (counts[x.category] || 0) + 1;
    const g = groups[x.group] ||= { total: 0, categories: {} };
    g.total++;
    (g.categories[x.category] ||= []).push(x.name);
  }
  const output=path.join(root,'artifacts/multiplayer-options/triage.json');
  const summary={names:data.entries.length,families:data.families.length,counts};
  fs.mkdirSync(path.dirname(output),{recursive:true});
  fs.writeFileSync(output,JSON.stringify({...summary,entries:data.entries,indexedFamilies:data.families,groups},null,2)+'\n');
  console.log(JSON.stringify({...summary,output}));
} else {
  throw new Error('Unknown mode');
}
