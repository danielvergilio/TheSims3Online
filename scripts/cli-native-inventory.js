const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const input = 'C:/Program Files (x86)/Steam/steamapps/common/The Sims 3/Game/Bin/TS3W.exe';
const dumpbin = 'C:/Program Files (x86)/Microsoft Visual Studio/2022/BuildTools/VC/Tools/MSVC/14.44.35207/bin/Hostx64/x86/dumpbin.exe';
const out = path.join(root, 'artifacts/cli-arguments');
fs.mkdirSync(out, { recursive: true });
const bytes = fs.readFileSync(input);
const pe = bytes.readUInt32LE(0x3c), opt = pe + 24;
const base = bytes.readUInt32LE(opt + 28);
const st = opt + bytes.readUInt16LE(pe + 20);
const sections = Array.from({ length: bytes.readUInt16LE(pe + 6) }, (_, i) => {
  const p = st + i * 40;
  return { name: bytes.subarray(p, p + 8).toString('ascii').replace(/\0/g, ''), rva: bytes.readUInt32LE(p + 12), raw: bytes.readUInt32LE(p + 20), size: bytes.readUInt32LE(p + 16), flags: bytes.readUInt32LE(p + 36) };
});
const hex = n => `0x${n.toString(16)}`;
function off(va) { const s = sections.find(s => va >= base + s.rva && va < base + s.rva + s.size); return s ? s.raw + va - base - s.rva : -1; }
function va(p) { const s = sections.find(s => p >= s.raw && p < s.raw + s.size); return s ? base + s.rva + p - s.raw : null; }
function str(addr) {
  const p = off(addr); if (p < 0) return null;
  let end = p;
  if (bytes[p + 1] === 0 && bytes[p] >= 32) {
    while (end < Math.min(p + 1024, bytes.length - 1) && bytes.readUInt16LE(end) >= 32 && bytes.readUInt16LE(end) <= 126) end += 2;
    return end > p && bytes.readUInt16LE(end) === 0 ? { encoding: 'utf16le', text: bytes.subarray(p, end).toString('utf16le'), va: hex(addr) } : null;
  }
  while (end < Math.min(p + 1024, bytes.length) && bytes[end] >= 32 && bytes[end] <= 126) end++;
  return end > p && bytes[end] === 0 ? { encoding: 'ascii', text: bytes.subarray(p, end).toString('ascii'), va: hex(addr) } : null;
}
function dump(start, end, label) {
  const output = path.join(out, `native-${label || `${start.toString(16)}-${end.toString(16)}`}.asm.txt`);
  if (!fs.existsSync(output)) {
    const r = spawnSync(dumpbin, ['/disasm:bytes', `/range:${hex(start)},${hex(end)}`, input], { encoding: 'utf8', windowsHide: true, maxBuffer: 32 * 1024 * 1024 });
    if (r.error || r.status !== 0) throw r.error || new Error(r.stderr || r.stdout);
    fs.writeFileSync(output, r.stdout);
  }
  const text = fs.readFileSync(output, 'utf8');
  const strings = new Map();
  for (const m of text.matchAll(/\b(?:0x)?([0-9A-Fa-f]{6,8})h?\b/g)) {
    const item = str(parseInt(m[1], 16)); if (item) strings.set(item.va, item);
  }
  return { path: path.relative(root, output), text, strings: [...strings.values()] };
}
function xrefs(target) {
  const refs = [];
  for (const s of sections.filter(s => s.flags & 0x20000000)) {
    for (let p = s.raw; p < s.raw + s.size - 5; p++) {
      if (bytes[p] !== 0xe8 && bytes[p] !== 0xe9) continue;
      const address = va(p); if (address + 5 + bytes.readInt32LE(p + 1) === target) refs.push({ va: hex(address), opcode: bytes[p] === 0xe8 ? 'call' : 'jmp' });
    }
  }
  return refs;
}
const queryApis = [
  [0x58a8d0, 'presence', 2, false], [0x58a900, 'string', 3, false],
  [0x58a930, 'string', 2, true], [0x58aad0, 'boolean', 3, false],
  [0x58aba0, 'integer', 3, false], [0x58abf0, 'float', 3, false],
  [0x58ac30, 'float2', 3, false], [0x58acc0, 'float3', 3, false],
  [0x58ad60, 'boolean', 2, true], [0x58ad80, 'integer', 2, true],
  [0x58b040, 'float4', 3, false], [0x58b100, 'boolean', 2, true],
  [0x58b160, 'float3', 2, true], [0x58b1c0, 'integer', 2, true],
  [0x58b250, 'string', 2, true], [0x58c380, 'raw-query', 3, false]
];
function instructions(text) {
  return [...text.matchAll(/^[ \t]+([0-9A-F]{8}): ((?:[0-9A-F]{2} )+)[ \t]+([a-z][a-z0-9]*)[ \t]*(.*?)[ \t]*\r?$/gm)]
    .map(m => ({ va: parseInt(m[1], 16), op: m[3], arg: m[4] }));
}
function callArgs(text, at, count) {
  const regs = new Map(), stack = [];
  const immediate = s => /^(?:[0-9A-F]+h|[0-9]+)$/i.test(s) ? parseInt(s, /h$/i.test(s) ? 16 : 10) : null;
  function value(s) {
    s = s.trim();
    if (regs.has(s)) return regs.get(s);
    const n = immediate(s); if (n !== null) return { value: n, string: str(n) };
    const m = s.match(/^dword ptr (?:ds:)?\[([0-9A-F]+)h\]$/i);
    if (m) { const p = off(parseInt(m[1], 16)); if (p >= 0) { const n = bytes.readUInt32LE(p); return { value: n, string: str(n), loadedFrom: hex(parseInt(m[1], 16)) }; } }
    return { expression: s };
  }
  for (const ins of instructions(text)) {
    if (ins.va === at) return Array.from({ length: count }, (_, i) => stack[stack.length - 1 - i] || { expression: 'unresolved' });
    const a = ins.arg.split(/,\s*/);
    if (ins.op === 'push') stack.push(value(ins.arg));
    else if (ins.op === 'pop') regs.set(ins.arg, stack.pop() || { expression: 'unknown pop' });
    else if (ins.op === 'mov' && /^[a-z]{2,3}$/.test(a[0])) regs.set(a[0], value(a[1] || ''));
    else if (ins.op === 'xor' && a[0] === a[1]) regs.set(a[0], { value: 0 });
    else if (ins.op === 'lea') regs.set(a[0], { expression: a[1] });
    else if (ins.op === 'sub' && a[0] === 'esp') { for (let i = 0; i < Math.min((immediate(a[1]) || 0) / 4, 100); i++) stack.push({ expression: 'stack allocation' }); }
    else if (ins.op === 'add' && a[0] === 'esp') { for (let i = 0; i < Math.min((immediate(a[1]) || 0) / 4, 100); i++) stack.pop(); }
    else if (ins.op === 'call') { stack.length = 0; for (const r of ['eax', 'ecx', 'edx']) regs.delete(r); }
    else if (['ret', 'int'].includes(ins.op)) { stack.length = 0; regs.clear(); }
    else if (['add', 'sub', 'imul', 'and', 'or', 'movzx', 'movsx'].includes(ins.op)) regs.delete(a[0]);
  }
  return null;
}
const [command, ...args] = process.argv.slice(2);
if (command === 'augment') {
  const entries = [];
  const add = (name, type, call, stringVa, note, extra = {}) => {
    if (stringVa && str(stringVa)?.text !== name) throw new Error(`String identity changed: ${name}`);
    entries.push({ name, section:'Config', type, call, stringVa: stringVa ? hex(stringVa) : null, note, resolution:'reviewed-data-flow', ...extra });
  };
  add('SimWhileMinimized','boolean','0x76b3e6',0x1007c50,'Literal copied to the local stack with rep movs before the Config boolean query.',{default:false});
  add('InvertHorizontalRotation','boolean','0x96b76a',0x10451f4,'Local UTF-16 literal copy before query.',{default:false});
  add('InvertVerticalRotation','boolean','0x96b782',0x10451c4,'Local UTF-16 literal copy before query.',{default:false});
  add('MaxActiveLots','integer','0xc60c48',0xfcc0e4,'Local UTF-16 literal copy before query.',{default:4});
  add('PlatformMaxActiveLots','integer','0xc60c60',0x10789f4,'Local UTF-16 literal copy before query; clamps MaxActiveLots.',{default:4});
  add('CameraSpeedThreshold','float','0xc60c88',0x10789c8,'Local UTF-16 literal copy before query.',{default:1});
  add('AudioQuality','integer','0x865aa5',0x10285f4,'Local copied literal in 0x865890 audio configuration.',{default:3});
  add('AudioOutputMode','integer','0x865b0d',0x10285bc,'Local copied literal in 0x865890 audio configuration.',{default:1});
  add('FocusMute','boolean','0x865b78',0x1028574,'Local copied literal in 0x865890 audio configuration.');
  for (const [name,p] of [['VoiceMute',0x1028544],['SoundFXMute',0x102852c],['MusicMute',0x1028518],['AmbientMute',0x1028500]]) add(name,'boolean','0x8656c1',p,'Mute-key parameter to helper 0x8656b0; caller 0x865890 constructs four channel key pairs.',{default:false});
  for (const [name,p] of [['VoiceLevel',0x10285dc],['SoundFXLevel',0x10285a0],['MusicLevel',0x1028588],['AmbientLevel',0x1028558]]) add(name,'float','0x8656e6',p,'Level-key parameter to helper 0x8656b0; clamps normalized level to 0..1.',{default:1});
  for (let i=0;i<4;i++) {
    const tableVa=0x115b4dc+i*4, p=bytes.readUInt32LE(off(tableVa));
    const name=str(p)?.text; if (!/^RenderTree(?:Large|Small|Shrub|Ground)LODDistances$/.test(name||'')) throw new Error('Tree LOD table changed');
    add(name,'float4','0x713503',p,'Four-key loop through table 0x115b4dc.',{tableVa:hex(tableVa)});
  }
  const prefixes=[];
  for(let i=0;i<64;i++) {
    const p=bytes.readUInt32LE(off(0xffe530+i*4)); if (!p) break;
    const prefix=str(p)?.text; if(!/^Assets(?:Source(?:EP\d+|SP\d+)?|LocalWork)$/.test(prefix||'')) throw new Error('Asset prefix table changed');
    prefixes.push(prefix);
    add(`${prefix}Dir`,'string','0x7382ed',null,'Constructed from the table prefix and UTF-16 suffix Dir (0xffe524).',{prefixVa:hex(p),tableVa:hex(0xffe530+i*4)});
  }
  const families=[
    {pattern:'data%d',also:'data',type:'string',call:'0x5970a2',note:'Localizações de dados: nome base data e índices dataN, consultados no ramo sem InstallationRequired.'},
    {pattern:'CfgFullPath%d',type:'string',call:'0x738516',note:'Caminhos completos sequenciais, formatados com %d. Também consultados em 0x597c1c e alocados pelo helper 0x595720.'},
    ...prefixes.map(prefix=>({pattern:`${prefix}Cfg%d`,type:'string',call:'0x7383c9',note:'Prefixo de assets concatenado com Cfg%d (0xffe518). Começa em 0; o Dir correspondente precisa estar preenchido para entrar neste laço.'}))
  ];
  fs.writeFileSync(path.join(out,'native-reviewed.json'),JSON.stringify({sha256:crypto.createHash('sha256').update(bytes).digest('hex'),entries,families,limits:['Analyst-reviewed constant copies and finite prefix tables; no runtime execution of these switches.','Dynamic getters and indirect dispatch are not resolved globally.']},null,2)+'\n');
  console.log(JSON.stringify({reviewedEntries:entries.length,families:families.length,prefixes}));
} else if (command === 'resolve') {
  const addr = Number(args[0]); const d = dump(addr - 0x120, addr + 0x30, `query-${Number(args[1]).toString(16)}-${addr.toString(16)}`);
  console.log(JSON.stringify({instructions:instructions(d.text).filter(i=>i.va>addr-0x35&&i.va<=addr),arguments:callArgs(d.text,addr,3)}));
} else if (command === 'review') {
  const data = JSON.parse(fs.readFileSync(path.join(out, 'native-inventory.json'), 'utf8'));
  for (const c of data.calls.filter(c => (!c.name || !c.section) && Number(c.va) > 0x590000)) {
    const text = fs.readFileSync(path.join(root, c.path), 'utf8');
    const strings = [...new Map([...text.matchAll(/\b([0-9A-F]{6,8})h\b/g)].map(m => str(parseInt(m[1], 16))).filter(Boolean).map(s => [s.va, s])).values()];
    console.log(JSON.stringify({ va:c.va, api:c.api, section:c.section, name:c.name, arguments:c.arguments, strings }));
  }
} else if (command === 'inventory') {
  const calls = [];
  for (const [target, type, argc, config] of queryApis) {
    for (const ref of xrefs(target)) {
      if (ref.opcode !== 'call') continue;
      const addr = Number(ref.va), d = dump(addr - 0x120, addr + 0x30, `query-${target.toString(16)}-${addr.toString(16)}`);
      const arguments = callArgs(d.text, addr, argc);
      const section = config ? 'Config' : arguments?.[0]?.string?.text || null;
      const name = arguments?.[config ? 0 : 1]?.string?.text || null;
      calls.push({ api: hex(target), type, va: ref.va, path: d.path, section, name, arguments, resolution: name && section ? 'literal-local-trace' : 'unresolved-local-trace' });
    }
  }
  const result = { artifact: input, sha256: crypto.createHash('sha256').update(bytes).digest('hex'), analysis: 'Direct E8 reference scan of all executable PE sections; focused dumpbin disassembly and conservative local stack/register trace. Not a complete control-flow analysis.', queryApis: queryApis.map(([address, type, argc, config]) => ({ address: hex(address), type, argc, config })), calls };
  const file = path.join(out, 'native-inventory.json'); fs.writeFileSync(file, JSON.stringify(result, null, 2) + '\n');
  const resolved = calls.filter(c => c.name && c.section), config = resolved.filter(c => c.section === 'Config');
  console.log(JSON.stringify({ file, calls: calls.length, resolved: resolved.length, configKeys: [...new Set(config.map(c => c.name))].sort(), otherSections: [...new Set(resolved.filter(c => c.section !== 'Config').map(c => c.section))], unresolved: calls.filter(c => !c.name || !c.section).map(c => ({ api:c.api,va:c.va,path:c.path,name:c.name,section:c.section })) }));
} else if (command === 'range') {
  const d = dump(Number(args[0]), Number(args[1]));
  console.log(JSON.stringify({ path: d.path, strings: d.strings }));
} else if (command === 'contexts') {
  const result = { artifact: input, sha256: crypto.createHash('sha256').update(bytes).digest('hex'), targets: [] };
  for (const target of args.map(Number)) {
    const refs = xrefs(target), contexts = [];
    for (const ref of refs) {
      const addr = Number(ref.va), d = dump(addr - 0x90, addr + 0x35, `${target.toString(16)}-call-${addr.toString(16)}`);
      contexts.push({ ...ref, path: d.path, strings: d.strings });
    }
    result.targets.push({ target: hex(target), references: contexts });
  }
  const file = path.join(out, `native-contexts-${args.map(x => Number(x).toString(16)).join('-')}.json`);
  fs.writeFileSync(file, JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result));
} else if (command === 'read') {
  for (const arg of args) {
    const addr = Number(arg), p = off(addr);
    console.log(JSON.stringify({ address: arg, string: str(addr), words: p < 0 ? [] : Array.from({ length: 16 }, (_, i) => { const n = bytes.readUInt32LE(p + i * 4); return { value: hex(n), string: str(n) }; }) }));
  }
} else if (command === 'xrefs') {
  for (const arg of args) console.log(JSON.stringify({ target: arg, refs: xrefs(Number(arg)) }));
} else throw new Error('Use range <start> <end>, contexts <targets...>, xrefs <targets...> or read <addresses...>');
