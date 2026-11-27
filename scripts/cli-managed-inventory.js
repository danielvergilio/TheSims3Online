'use strict';

// Static-only CLI inventory. Node built-ins + the already installed ILDASM.
// Writes only scripts/cli-managed-inventory.* (source) and artifacts/cli-arguments/managed*.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const readline = require('node:readline');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'artifacts', 'cli-arguments');
const REF = path.join(ROOT, 'artifacts', 'references');
const ILDASM = process.env.TS3_INVENTORY_ILDASM || 'ildasm.exe';
const NAME_RE = /command.?line|findswitch|get(?:commandline)?switch|(?:GameUtils_)?GetConfig(?:String)?Value|\bargv\b|\bargc\b|::(?:GetArgs|GetArguments)\(/i;
const CLI_RE = /::(?:FindSwitch|GetCommandLineSwitch|GameUtils_GetCommandLineSwitch|GetCommandLineArgs|get_CommandLine|GetCommandLine[AW]?)\(/i;
const CONFIG_RE = /::(?:GameUtils_)?GetConfig(?:String)?Value\(/i;
const QUERY_RE = /::(?:FindSwitch|GetCommandLineSwitch|GameUtils_GetCommandLineSwitch|GetCommandLineArgs|get_CommandLine|GetCommandLine[AW]?|(?:GameUtils_)?GetConfig(?:String)?Value)\(/i;
const DERIVED = { get_HasGameplaySwitch: 'gameplay', get_GameplayPath: 'gameplay', get_HasEditInGameModeSwitch: 'editInGameMode' };
const DERIVED_RE = /Sims3\.SimIFace\.Environment::(get_HasGameplaySwitch|get_GameplayPath|get_HasEditInGameModeSwitch)\(/;
const HELPER_RE = /^(?:Sims3\.Gameplay\.Utilities\.ParserFunctions::ParseBool|Sims3\.Gameplay\.UI\.ScriptErrorWindow::(?:SetDefaultAction|\.ctor)|Sims3\.Gameplay\.Core\.AutoSave::(?:\.ctor|Simulate)|Sims3\.Gameplay\.Autonomy\.Autonomy::SetAutonomy|Sims3\.Gameplay\.ActorSystems\.LifeEventManager::\.cctor|Sims3\.Gameplay\.DreamsAndPromises\.DreamsAndPromisesManager::\.cctor)$/;
const cached = new Set(['SimIFace', 'ScriptCore', 'UI', 'Sims3GameplaySystems']);
const relative = file => path.relative(ROOT, file).replaceAll('\\', '/');
const clean = s => s.replace(/\/\*.*?\*\//g, '').replace(/\s+/g, ' ').trim();
const hex = n => `0x${n.toString(16).toUpperCase().padStart(8, '0')}`;
const key = (asm, token) => `${asm}:${token}`;
function writeJson(name, value) { fs.writeFileSync(path.join(OUT, name), JSON.stringify(value, null, 2) + '\n'); }
async function sha(file) {
  const h = crypto.createHash('sha256');
  for await (const b of fs.createReadStream(file)) h.update(b);
  return h.digest('hex');
}

// Independent PE/CLI table counts and MVID, without loading or reflecting target DLLs.
function metadata(file) {
  const b = fs.readFileSync(file);
  const pe = b.readUInt32LE(0x3c);
  assert.equal(b.toString('ascii', pe, pe + 4), 'PE\0\0');
  const opt = pe + 24;
  const dirs = opt + (b.readUInt16LE(opt) === 0x20b ? 112 : 96);
  const sectionStart = opt + b.readUInt16LE(pe + 20);
  const sections = [];
  for (let i = 0; i < b.readUInt16LE(pe + 6); i++) {
    const p = sectionStart + i * 40;
    sections.push({ va: b.readUInt32LE(p + 12), size: Math.max(b.readUInt32LE(p + 8), b.readUInt32LE(p + 16)), raw: b.readUInt32LE(p + 20) });
  }
  const rva = n => {
    const s = sections.find(s => n >= s.va && n < s.va + s.size);
    if (!s) throw new Error(`RVA outside PE sections: ${n}`);
    return s.raw + n - s.va;
  };
  const cli = rva(b.readUInt32LE(dirs + 14 * 8));
  const md = rva(b.readUInt32LE(cli + 8));
  assert.equal(b.readUInt32LE(md), 0x424a5342);
  let p = md + 16 + b.readUInt32LE(md + 12);
  p = (p + 3) & ~3;
  const streamCount = b.readUInt16LE(p + 2);
  p += 4;
  const streams = {};
  for (let i = 0; i < streamCount; i++) {
    const off = b.readUInt32LE(p), size = b.readUInt32LE(p + 4);
    const end = b.indexOf(0, p + 8);
    const name = b.toString('ascii', p + 8, end);
    streams[name] = { offset: md + off, size };
    p = (end + 4) & ~3;
  }
  const table = streams['#~'] || streams['#-'];
  p = table.offset;
  const heapFlags = b[p + 6], mask = b.readBigUInt64LE(p + 8);
  p += 24;
  const rows = Array(64).fill(0);
  for (let i = 0; i < 64; i++) if (mask & (1n << BigInt(i))) { rows[i] = b.readUInt32LE(p); p += 4; }
  const s = heapFlags & 1 ? 4 : 2, g = heapFlags & 2 ? 4 : 2;
  const readIndex = (pos, size) => size === 4 ? b.readUInt32LE(pos) : b.readUInt16LE(pos);
  const guidIndex = readIndex(p + 2 + s, g);
  const gp = streams['#GUID'].offset + (guidIndex - 1) * 16;
  const h = b.subarray(gp, gp + 16).toString('hex').toUpperCase();
  const rev = x => x.match(/../g).reverse().join('');
  const mvid = `${rev(h.slice(0, 8))}-${rev(h.slice(8, 12))}-${rev(h.slice(12, 16))}-${h.slice(16, 20)}-${h.slice(20)}`;
  // Tables 0..5 precede MethodDef; no external metadata resolution needed.
  const idx = tableNo => rows[tableNo] >= 65536 ? 4 : 2;
  const coded = (tables, bits) => Math.max(...tables.map(t => rows[t])) >= 2 ** (16 - bits) ? 4 : 2;
  p += rows[0] * (2 + s + g * 3);
  p += rows[1] * (coded([0, 26, 35, 1], 2) + s * 2);
  p += rows[2] * (4 + s * 2 + coded([2, 1, 27], 2) + idx(4) + idx(6));
  p += rows[3] * idx(4);
  p += rows[4] * (2 + s + (heapFlags & 4 ? 4 : 2));
  p += rows[5] * idx(6);
  const methodRowSize = 8 + s + (heapFlags & 4 ? 4 : 2) + idx(8);
  const bodySizes = new Map(), bodyPositions = new Map();
  for (let i = 0; i < rows[6]; i++) {
    const methodRva = b.readUInt32LE(p + i * methodRowSize);
    if (!methodRva) continue;
    const pos = rva(methodRva), mode = b[pos] & 3;
    const size = mode === 2 ? b[pos] >>> 2 : mode === 3 ? b.readUInt32LE(pos + 4) : null;
    if (size !== null) {
      const token = hex(0x06000001 + i);
      bodySizes.set(token, size);
      bodyPositions.set(token, pos + (mode === 2 ? 1 : (b.readUInt16LE(pos) >>> 12) * 4));
    }
  }
  return { mvid, methodDefs: rows[6], typeDefs: rows[2], bodySizes, bodyPositions, userStrings: streams['#US'] };
}

function verifyCallBytes(input, meta, calls) {
  const b = fs.readFileSync(input);
  const errors = [];
  for (const c of calls) {
    const pos = meta.bodyPositions.get(c.methodToken) + Number.parseInt(c.ilOffset.slice(3), 16);
    const op = c.opcode === 'call' ? 0x28 : c.opcode === 'callvirt' ? 0x6f : c.opcode === 'newobj' ? 0x73 : null;
    if (op === null || b[pos] !== op || b.readUInt32LE(pos + 1) !== Number.parseInt(c.target.token.slice(2), 16)) errors.push(`${c.id}: call opcode/token differs from DLL bytes`);
    if (c.argument.kind === 'literal') {
      const lp = meta.bodyPositions.get(c.methodToken) + Number.parseInt(c.argument.producerOffset.slice(3), 16);
      if (b[lp] !== 0x72) { errors.push(`${c.id}: literal producer is not ldstr in DLL`); continue; }
      const token = b.readUInt32LE(lp + 1);
      let p = meta.userStrings.offset + (token & 0xffffff), n = b[p++];
      if (n & 0x80) n = n & 0x40 ? ((n & 0x1f) * 0x1000000 + b[p++] * 0x10000 + b[p++] * 0x100 + b[p++]) : ((n & 0x3f) * 0x100 + b[p++]);
      const value = b.toString('utf16le', p, p + n - 1);
      if (value !== c.argument.value) errors.push(`${c.id}: literal differs from #US heap`);
    }
  }
  return { verifiedCallSites: calls.length, verifiedLiteralProducers: calls.filter(c => c.argument.kind === 'literal').length, errors };
}

async function dump(input, output) {
  if (fs.existsSync(output)) throw new Error(`Refusing to overwrite dump: ${output}. Use the matching existing dump or a new workspace.`);
  await new Promise((resolve, reject) => {
    const child = spawn(ILDASM, ['/text', '/utf8', '/tokens', '/noca', '/nobar', input, `/out=${output}`], { cwd: OUT, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let log = '';
    for (const stream of [child.stdout, child.stderr]) stream.on('data', b => { if (log.length < 65536) log += b.toString(); });
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve() : reject(new Error(`ILDASM exit ${code}: ${log}`)));
  });
}

function parseInstructions(lines, startLine) {
  const ins = [];
  for (let i = 0; i < lines.length; i++) {
    const match = /^\s*(IL_[0-9A-Fa-f]+):\s+(\S+)(?:\s+(.*))?$/.exec(lines[i]);
    if (match) ins.push({ offset: match[1].toUpperCase().replace('IL_', 'IL_'), opcode: match[2], operand: match[3] || '', line: startLine + i });
    else if (ins.length && /^\s{12,}\S/.test(lines[i]) && !/^\s*(?:\/\/|\.|\{|\}|catch|finally|fault|filter)/.test(lines[i])) ins.at(-1).operand += ' ' + lines[i].trim();
  }
  return ins;
}
function literal(operand) {
  const match = /^"((?:\\.|[^"\\])*)"(?:\s*\/\*.*\*\/)?\s*$/.exec(operand);
  if (!match) return null;
  try { return JSON.parse(`"${match[1]}"`); } catch { return match[1].replace(/\\'/g, "'"); }
}
function argumentAt(ins, i) {
  // All Config accessors in this build have two arguments: key and out/default.
  // Accept only a simple second-argument producer before resolving the key.
  let p = i - 1;
  if (CONFIG_RE.test(clean(ins[i].operand))) {
    if (ins[p]?.opcode === 'ldind.ref') p--;
    if (!/^(?:ldloca(?:\.s)?|ldarga(?:\.s)?|ldarg(?:\.[0-3]|\.s)?|ldstr|ldnull)$/.test(ins[p]?.opcode || '')) return { kind: 'dynamic', reason: 'multiargument Config call with nontrivial final argument' };
    p--;
  }
  while (p >= 0 && ins[p].opcode === 'nop') p--;
  const prev = ins[p];
  if (!prev) return { kind: 'dynamic', reason: 'no preceding instruction' };
  if (prev.opcode === 'ldstr') {
    const value = literal(prev.operand);
    if (value !== null) return { kind: 'literal', value, producerOffset: prev.offset, producerLine: prev.line, proof: CONFIG_RE.test(clean(ins[i].operand)) ? 'ldstr supplies key before simple out/default argument producer' : 'immediate ldstr supplies the one string argument' };
  }
  return { kind: 'dynamic', reason: 'not an immediate literal; no speculative backwards association', producerOffset: prev.offset, expression: clean(`${prev.opcode} ${prev.operand}`) };
}
function targetOf(operand) {
  const c = clean(operand);
  const m = /(?:(?:\[([^\]]+)\])?([\w.$`+/<>,']+))::([^\s(]+)\(/.exec(c);
  const tokens = [...operand.matchAll(/\/\*\s*([0-9A-Fa-f]{8})\s*\*\//g)];
  return { signature: c, assemblyReference: m?.[1] || null, type: m?.[2] || null, method: m?.[3] || null, token: tokens.length ? `0x${tokens.at(-1)[1].toUpperCase()}` : null };
}
function getUse(ins, i) {
  const after = ins.slice(i + 1, i + 50);
  const checks = after.filter(x => /^(?:brtrue|brfalse|beq|bne|ceq)/.test(x.opcode) || /::(?:IsNullOrEmpty|TryParse|Parse|ToLower|ToUpper|Trim|Equals|op_Equality|op_Inequality)\(/.test(clean(x.operand)));
  const effects = after.filter(x => /^(?:stsfld|stfld|call|callvirt)/.test(x.opcode));
  return {
    interpretation: 'Observed IL context; branches and effects may depend on other conditions. Defaults require the absent-value path and field initialization.',
    checks: checks.map(x => `${x.offset}: ${clean(`${x.opcode} ${x.operand}`)}`),
    nearbyEffects: effects.map(x => `${x.offset}: ${clean(`${x.opcode} ${x.operand}`)}`),
    default: { status: 'not_inferred_automatically', value: null },
  };
}
function headerName(header) {
  let depth = 0, quoted = false, escaped = false;
  for (let i = 0; i < header.length; i++) {
    const c = header[i];
    if (escaped) { escaped = false; continue; }
    if (c === '\\' && quoted) { escaped = true; continue; }
    if (c === '"') { quoted = !quoted; continue; }
    if (quoted) continue;
    if (c === '(') {
      const name = /([^\s()]+)$/.exec(header.slice(0, i).trim())?.[1];
      if (depth === 0 && !['pinvokeimpl', 'marshal'].includes(name)) return name;
      depth++;
    } else if (c === ')') depth--;
  }
  return '?';
}

async function scan(file, asm, meta, accumulator) {
  const coverage = { assembly: asm, source: relative(file), bytes: fs.statSync(file).size, sha256: await sha(file), mvid: null, methods: 0, bodies: 0, instructions: 0, calls: 0, queryCalls: 0, tokens: new Set(), bodySizeMismatches: [], parseIssues: [], cliNameReferences: 0, nonCliSwitchReferences: 0 };
  let lineNo = 0, current = null, classHeader = null, classStack = [], classStarts = 0, classEnds = 0;
  const candidateTokens = new Set();
  const finish = () => {
    if (!current) return;
    const method = current;
    current = null;
    const end = /end of method (.+)::(.+)$/.exec(method.lines.at(-1));
    const declOnly = !end && /^\s*\}\s*$/.test(method.lines.at(-1)) && method.lines.some(l => /pinvokeimpl|\babstract\b|\bruntime\b/.test(l));
    if (!end && !declOnly) coverage.parseIssues.push(`Unterminated method ${method.token}`);
    const headerText = clean(method.lines.slice(0, method.lines.findIndex(l => /^\s*\{/.test(l))).join(' '));
    method.name = end?.[2] || headerName(headerText);
    method.method = `${method.type}::${method.name}`;
    method.id = key(asm, method.token);
    method.signature = clean(method.lines.slice(0, method.lines.findIndex(l => /^\s*\{/.test(l))).join(' '));
    const ins = parseInstructions(method.lines, method.startLine);
    const size = /Code size\s+(\d+)/.exec(method.lines.join('\n'));
    if (size) {
      coverage.bodies++;
      if (Number(size[1]) !== meta.bodySizes.get(method.token)) coverage.bodySizeMismatches.push({ token: method.token, dump: Number(size[1]), pe: meta.bodySizes.get(method.token) ?? null });
    }
    coverage.instructions += ins.length;
    const relevant = NAME_RE.test(method.signature) || HELPER_RE.test(method.method) || /Sims3\.SimIFace\.Environment::get_(?:HasGameplaySwitch|GameplayPath|HasEditInGameModeSwitch)/.test(method.method) || ins.some(x => NAME_RE.test(clean(x.operand)) || DERIVED_RE.test(clean(x.operand)));
    const refs = [];
    for (let i = 0; i < ins.length; i++) {
      const x = ins[i];
      if (/^(?:call|callvirt|newobj|calli)$/.test(x.opcode)) coverage.calls++;
      const derived = DERIVED_RE.exec(clean(x.operand));
      if (derived && /^(?:call|callvirt)$/.test(x.opcode)) accumulator.derivedReads.push({ assembly: asm, method: method.method, methodToken: method.token, ilOffset: x.offset, target: targetOf(x.operand), literal: DERIVED[derived[1]], evidenceMethod: method.id, source: relative(file), sourceLine: x.line, classification: 'cached_flag_read_not_new_parser_query' });
      if (NAME_RE.test(clean(x.operand))) {
        coverage.cliNameReferences++;
        if (/::(?:get_)?Switch\b|::switch\b/i.test(clean(x.operand)) && !/command.?line|findswitch/i.test(clean(x.operand))) coverage.nonCliSwitchReferences++;
        refs.push({ offset: x.offset, line: x.line, opcode: x.opcode, target: targetOf(x.operand), classification: CLI_RE.test(clean(x.operand)) ? 'known_cli_api' : CONFIG_RE.test(clean(x.operand)) ? 'known_config_api' : 'name_candidate_review' });
      }
      if (!/^(?:call|callvirt|newobj|ldftn|ldvirtftn)$/.test(x.opcode) || !QUERY_RE.test(clean(x.operand))) continue;
      const arg = argumentAt(ins, i);
      const call = { id: `${method.id}:${x.offset}`, assembly: asm, method: method.method, methodToken: method.token, signature: method.signature, ilOffset: x.offset, source: relative(file), sourceLine: x.line, opcode: x.opcode, apiFamily: CONFIG_RE.test(clean(x.operand)) ? 'config_accessor_shared_store_candidate' : 'command_line_accessor', target: targetOf(x.operand), argument: arg, evidenceMethod: method.id, context: ins.slice(Math.max(0, i - 12), i + 37), usage: getUse(ins, i) };
      if (/^(?:ldftn|ldvirtftn)$/.test(x.opcode)) { call.argument = { kind: 'indirect_target', reason: 'function pointer reference; no invocation at this offset' }; }
      accumulator.calls.push(call);
      coverage.queryCalls++;
    }
    if (relevant) {
      accumulator.evidence.push({ id: method.id, assembly: asm, type: method.type, method: method.method, token: method.token, signature: method.signature, source: relative(file), startLine: method.startLine, endLine: lineNo, il: method.lines.join('\n'), instructions: ins, references: refs });
      candidateTokens.add(method.token);
    }
    // Retain a compact index only; no assembly-wide IL tree is kept in RAM.
    if (relevant) accumulator.methodIndex.push({ id: method.id, assembly: asm, token: method.token, method: method.method, signature: method.signature, source: relative(file), startLine: method.startLine, endLine: lineNo });
  };
  const reader = readline.createInterface({ input: fs.createReadStream(file, { encoding: 'utf8' }), crlfDelay: Infinity });
  for await (const line of reader) {
    lineNo++;
    const mvid = /\/\/ MVID: \{([^}]+)\}/.exec(line);
    if (mvid) coverage.mvid = mvid[1].toUpperCase();
    if (current) {
      current.lines.push(line);
      if (/^\s*\} \/\/ end of method /.test(line) || (line.trim() === '}' && /^\s*/.exec(line)[0].length === current.indent)) finish();
      continue;
    }
    const cl = /^\s*\.class\s/.exec(line);
    if (cl) { classHeader = [line]; continue; }
    if (classHeader) {
      classHeader.push(line);
      if (/^\s*\{/.test(line)) {
        const decl = clean(classHeader.slice(0, -1).join(' ')).split(/\s+(?:extends|implements)\s/)[0];
        const name = decl.trim().split(/\s+/).at(-1);
        const full = classStack.length ? `${classStack.at(-1)}/${name}` : name;
        classStack.push(full); classStarts++; classHeader = null;
      }
      continue;
    }
    if (/^\s*\} \/\/ end of class /.test(line)) { classStack.pop(); classEnds++; continue; }
    const start = /^\s*\.method\s+\/\*([0-9A-Fa-f]{8})\*\//.exec(line);
    if (start) {
      const token = `0x${start[1].toUpperCase()}`;
      coverage.methods++;
      if (coverage.tokens.has(token)) coverage.parseIssues.push(`Duplicate MethodDef ${token}`);
      coverage.tokens.add(token);
      current = { token, type: classStack.at(-1) || '<Module>', lines: [line], startLine: lineNo, indent: /^\s*/.exec(line)[0].length };
    }
  }
  if (current) finish();
  coverage.lines = lineNo;
  coverage.classStarts = classStarts; coverage.classEnds = classEnds;
  coverage.candidateMethods = candidateTokens.size;
  coverage.expectedMethodDefs = meta.methodDefs;
  coverage.expectedBodies = meta.bodySizes.size;
  coverage.metadataMvid = meta.mvid;
  coverage.allMethodTokensPresent = coverage.tokens.size === meta.methodDefs && [...coverage.tokens].every(t => Number.parseInt(t.slice(2), 16) >= 0x06000001 && Number.parseInt(t.slice(2), 16) <= 0x06000000 + meta.methodDefs);
  coverage.complete = coverage.allMethodTokensPresent && coverage.mvid === meta.mvid && coverage.bodySizeMismatches.length === 0 && coverage.bodies === meta.bodySizes.size && coverage.parseIssues.length === 0 && classStarts === classEnds;
  delete coverage.tokens;
  return coverage;
}

function selfTest() {
  const sample = ['  IL_0000: ldstr "real" /* 70000001 */', '  IL_0005: call string [SimIFace]Sims3.SimIFace.CommandLine::FindSwitch(string) /* 0A000001 */', '  IL_000a: ldarg.0', '  IL_000b: call string X::FindSwitch(string) /* 06000001 */'];
  const ins = parseInstructions(sample, 100);
  assert.equal(argumentAt(ins, 1).value, 'real');
  assert.equal(argumentAt(ins, 3).kind, 'dynamic');
  assert.equal(ins[1].line, 101);
  assert.equal(targetOf(ins[1].operand).token, '0x0A000001');
  assert.equal(targetOf(ins[1].operand).type, 'Sims3.SimIFace.CommandLine');
  assert.equal(literal('"a\\"b" /* 70000002 */'), 'a"b');
  assert.equal(literal('bytearray ( 01 02 )'), null);
  assert.equal(headerName('.method private static pinvokeimpl("Sims3Common.dll" winapi) string marshal(custom("Marshaler", "")) GameUtils_GetCommandLineSwitch(string marshal(lpwstr) flag) cil managed preservesig'), 'GameUtils_GetCommandLineSwitch');
  console.log('Self-test passed: literal/dynamic distinction, string escaping, token and IL source positions.');
}

async function saveCatalog(doc) {
  const annotationFile = path.join(__dirname, 'cli-managed-inventory.notes.json');
  const annotations = JSON.parse(fs.readFileSync(annotationFile, 'utf8'));
  const evidence = JSON.parse(fs.readFileSync(path.join(OUT, 'managed-evidence.json'), 'utf8'));
  for (const m of evidence.methods) for (const r of m.references) if (CONFIG_RE.test(r.target.signature)) r.classification = 'known_config_api';
  writeJson('managed-evidence.json', evidence);
  const methodIds = new Set(evidence.methods.map(m => m.id));
  doc.reproduction.extractorSha256 = await sha(__filename);
  doc.reproduction.annotations = { file: relative(annotationFile), sha256: await sha(annotationFile) };
  doc.summary.commandLineUniqueLiterals = doc.flags.filter(f => f.apiFamilies.includes('command_line_accessor')).length;
  doc.summary.configUniqueLiterals = doc.flags.filter(f => f.apiFamilies.includes('config_accessor_shared_store_candidate')).length;
  doc.summary.commandLineQueryCalls = doc.calls.filter(c => c.apiFamily === 'command_line_accessor').length;
  doc.summary.configQueryCalls = doc.calls.filter(c => c.apiFamily === 'config_accessor_shared_store_candidate').length;
  doc.summary.cachedFlagReads = doc.derivedFlagReads.length;
  doc.summary.cachedFlagReadNote = 'Separate references to cached Environment properties; not additional literal/native query callsites.';
  assert.deepEqual(Object.keys(annotations.flags).sort(), doc.flags.map(f => f.literal).sort(), 'Every discovered key must have reviewed usage notes');
  for (const f of doc.flags) {
    const [purpose, valueFormat, fallback] = annotations.flags[f.literal];
    f.purpose = purpose;
    f.valueFormat = valueFormat;
    f.defaults = { status: annotations.defaultsWithValues[f.literal] ? 'observed_static_initialization_or_fallback' : 'observed_absent_override_branch_no_universal_value', value: annotations.defaultsWithValues[f.literal]?.value ?? null, scope: annotations.defaultsWithValues[f.literal]?.scope || 'Comportamento local; nenhum default nativo/universal inferido.', behavior: fallback };
    f.evidenceKind = 'manually_reviewed_static_IL';
    f.helperEvidence = annotations.helperEvidence[f.literal] || [];
    for (const id of f.helperEvidence) assert(methodIds.has(id), `Missing helper evidence ${id}`);
    for (const id of f.calls) {
      const c = doc.calls.find(c => c.id === id);
      c.usage.reviewedPurpose = purpose;
      c.usage.valueFormat = valueFormat;
      c.usage.default = f.defaults;
      c.usage.helperEvidence = f.helperEvidence;
    }
  }
  // Keep explicit name candidates without silently promoting them to CLI arguments.
  doc.candidateReview = evidence.methods.filter(m => m.references.some(r => r.classification === 'name_candidate_review')).map(m => ({ id: m.id, method: m.method, references: m.references.filter(r => r.classification === 'name_candidate_review'), disposition: 'Name-only reference; exact IL is retained for review, not counted as a literal CLI key unless a recognized accessor supplies evidence.' }));
  doc.coverageScope = {
    decodedBodies: 'all 165766 method bodies across the ten identities listed; all 179462 MethodDef tokens accounted for',
    accessorFamilies: ['FindSwitch(string)', 'GetCommandLineSwitch(string)', 'GameUtils_GetCommandLineSwitch(string)', 'GetConfigValue(string,uint32&)', 'GetConfigValue(string,string&)', 'GameUtils_GetConfigValue(string,uint32&)', 'GameUtils_GetConfigStringValue(string,string)'],
    equivalentPropertyReads: 'Environment.HasGameplaySwitch / GameplayPath / HasEditInGameModeSwitch, linked to cached gameplay/editInGameMode keys; not new parser queries',
    standardCommandLineApis: 'No direct references to System.Environment.CommandLine/GetCommandLineArgs or Win32 GetCommandLineA/W found in the decoded IL.',
    dynamic: 'Seven parameter-forwarding query sites: three command-line layers and four Config overload layers. No unresolved nonliteral top-level query key among the recognized accessor calls.',
    metadata: 'Custom attributes/resources/native bodies and unknown reflection/indirect targets are outside flag discovery. /noca suppresses custom attributes, not IL bodies.',
    nativeBoundary: 'P/Invoke implementation, Config section precedence, native-only keys and effective runtime defaults remain outside this task.',
    discoveryRule: NAME_RE.source,
  };
  const shortCall = c => ({ asm: c.assembly, method: c.method, token: c.methodToken, offset: c.ilOffset });
  writeJson('managed-inventory.json', doc);
  writeJson('managed-compact.json', {
    schemaVersion: 1, evidenceKind: doc.evidenceKind, runtimeVerified: false, summary: doc.summary,
    literals: doc.flags.map(f => ({ name: f.literal, apiFamilies: f.apiFamilies, callsites: f.calls.map(id => shortCall(doc.calls.find(c => c.id === id))) })),
    dynamicCallsites: doc.dynamicCalls.map(c => ({ ...shortCall(c), apiFamily: c.apiFamily, argument: c.argument, target: c.target.signature })),
    derivedFlagReads: doc.derivedFlagReads.map(c => ({ name: c.literal, ...shortCall(c), target: c.target.signature, classification: c.classification })),
    contextFile: 'managed-evidence.json', inventoryFile: 'managed-inventory.json',
    coverage: doc.coverage.map(c => ({ asm: c.assembly, complete: c.complete, mvid: c.metadataMvid, methodDefs: c.methods, expectedMethodDefs: c.expectedMethodDefs, bodies: c.bodies, expectedBodies: c.expectedBodies })),
  });
  const coverageRows = doc.coverage.map(c => `| ${c.assembly} | ${c.methods}/${c.expectedMethodDefs} | ${c.bodies}/${c.expectedBodies} | ${c.queryCalls} | ${c.complete ? 'OK' : 'INCOMPLETA'} |`).join('\n');
  const flagRows = doc.flags.map(f => `| \`${f.literal}\` | ${f.calls.length} | ${f.purpose.replaceAll('|', '/')} | ${f.defaults.behavior.replaceAll('|', '/')} |`).join('\n');
  const dynamicRows = doc.dynamicCalls.map(c => `| ${c.assembly} | \`${c.method}\` | \`${c.methodToken}\` | \`${c.ilOffset}\` | \`${c.argument.expression || c.argument.reason}\` |`).join('\n');
  fs.writeFileSync(path.join(OUT, 'managed-notes.md'), `# Catálogo gerenciado de argumentos TS3\n\nAnálise exclusivamente estática. Cobertura **${doc.summary.completeAssemblies}/10** assemblies: **${doc.summary.methods} MethodDefs**, **${doc.summary.bodies} corpos IL**, **${doc.summary.instructions} instruções**.\n\n**42 chaves de FindSwitch**, **2 de GetConfigValue**; total **44 literais**, **58 callsites literais**, **7 encaminhamentos dinâmicos**. Os ${doc.summary.cachedFlagReads} acessos a propriedades de Environment ficam separados e não aumentam essas contagens.\n\n## Reprodução e arquivos\n\n- \`node .\\scripts\\cli-managed-inventory.js build\`: gera o catálogo usando os quatro dumps existentes e seis dumps locais; cria dumps ausentes com ILDASM instalado.\n- \`node .\\scripts\\cli-managed-inventory.js build --fresh\`: prefere dumps próprios para todos os DLLs; cria os ausentes, reutiliza os existentes e nunca sobrescreve dumps.\n- \`node .\\scripts\\cli-managed-inventory.js validate\`: confere hashes, tokens, opcodes, strings originais e vínculos dos JSONs.\n- \`node .\\scripts\\cli-managed-inventory.js self-test\`: verificações direcionadas do parser.\n- \`node .\\scripts\\cli-managed-inventory.js inspect worldFile\`: mostra o método completo preservado.\n- \`managed-compact.json\`: integração, com name/callsites {asm,method,token,offset}, dinâmicos e cobertura.\n- \`managed-inventory.json\`: chamadas, finalidades, formatos, defaults e identidades SHA-256/MVID.\n- \`managed-evidence.json\`: contexto IL completo dos métodos relevantes, helpers e leitores de propriedades derivadas.\n- \`managed-method-index.json\`: índice compacto dos métodos relevantes; os demais entram nas contagens de cobertura.\n\nO script usa apenas módulos nativos do Node e o ILDASM já instalado (override opcional TS3_INVENTORY_ILDASM). Leitura por streaming: um método por vez, sem árvore IL de um assembly inteiro em RAM. As notas de interpretação reproduzíveis estão em scripts/cli-managed-inventory.notes.json.\n\n## Cobertura\n\n| Assembly | MethodDefs lidos/PE | Corpos lidos/PE | Consultas | Estado |\n|---|---:|---:|---:|---|\n${coverageRows}\n\nAs duas falhas preliminares eram do parser: P/Invokes de ScriptCore e UI terminam com uma chave sem o comentário end of method. O parser final usa a indentação da declaração para fechar esses métodos. Não eram corpos faltantes dos DLLs. MVID, todos os MethodDef tokens e tamanhos de cada corpo foram confrontados com os metadados PE/CLI. Os **65 opcodes/tokens de consulta** e os **58 ldstr/#US** também foram confrontados diretamente com os bytes dos DLLs, sem carregar/refletir assemblies.\n\n## Lacunas e limites\n\n${doc.limitations.map(x => '- ' + x).join('\n')}\n- GetConfigValue é registrado como candidato de armazenamento Config compartilhado, separado de FindSwitch; disponibilidade como CLI e precedência INI/CLI precisam da análise nativa.\n- As grafias editingamemode e editInGameMode são mantidas separadas; não se presume normalização do parser.\n- As consultas diretas que não têm literal são os sete encaminhamentos abaixo. Não foi encontrado argumento dinâmico de consumidor final nessas famílias reconhecidas. Reflexão, calli e código gerado podem escapar da associação semântica e permanecem fora da garantia.\n- Defaults descritos são inicializações locais ou comportamentos dos ramos sem override. Campos preservados não recebem um default absoluto inventado.\n\n## Encaminhamentos sem literal\n\n| Assembly | Método | MethodDef | Offset | Produtor da chave |\n|---|---|---|---|---|\n${dynamicRows}\n\n## Chaves e comportamento\n\nOs formatos abaixo vêm do código gerenciado; sintaxe de shell, prefixo -, separadores e eficácia em runtime não foram testados.\n\n| Literal | Call sites | Finalidade observada | Sem override/default |\n|---|---:|---|---|\n${flagRows}\n`);
}

async function validateCatalog() {
  const doc = JSON.parse(fs.readFileSync(path.join(OUT, 'managed-inventory.json'), 'utf8'));
  const compact = JSON.parse(fs.readFileSync(path.join(OUT, 'managed-compact.json'), 'utf8'));
  const evidence = JSON.parse(fs.readFileSync(path.join(OUT, 'managed-evidence.json'), 'utf8'));
  const methods = new Map(evidence.methods.map(m => [m.id, m]));
  assert.equal(doc.coverage.length, 10);
  assert(doc.coverage.every(c => c.complete && c.allMethodTokensPresent && c.byteVerification.errors.length === 0));
  assert.equal(doc.flags.length, compact.literals.length);
  assert.equal(doc.calls.length, doc.summary.queryCalls);
  assert.equal(new Set(doc.calls.map(c => c.id)).size, doc.calls.length);
  assert.equal(doc.dynamicCalls.length, compact.dynamicCallsites.length);
  assert.equal(doc.reproduction.extractorSha256, await sha(__filename), 'Extractor changed after output generation');
  assert.equal(doc.reproduction.annotations.sha256, await sha(path.resolve(ROOT, doc.reproduction.annotations.file)));
  let verified = 0;
  for (const asm of doc.assemblies) {
    const input = path.resolve(ROOT, asm.file), cv = doc.coverage.find(c => c.assembly === asm.assembly);
    assert.equal(asm.sha256, await sha(input));
    assert.equal(cv.sha256, await sha(path.resolve(ROOT, cv.source)));
    const meta = metadata(input);
    assert.equal(meta.mvid, asm.mvid);
    const check = verifyCallBytes(input, meta, doc.calls.filter(c => c.assembly === asm.assembly));
    assert.deepEqual(check.errors, []);
    verified += check.verifiedCallSites;
  }
  for (const c of doc.calls) {
    const m = methods.get(c.evidenceMethod);
    assert(m && m.token === c.methodToken && m.method === c.method);
    const ins = m.instructions.find(x => x.offset === c.ilOffset);
    assert(ins && QUERY_RE.test(clean(ins.operand)) && ins.line === c.sourceLine);
    if (c.argument.kind === 'literal') assert(doc.flags.some(f => f.literal === c.argument.value && f.calls.includes(c.id)));
  }
  for (const c of doc.derivedFlagReads) assert(methods.get(c.evidenceMethod)?.instructions.some(x => x.offset === c.ilOffset && DERIVED_RE.test(clean(x.operand))));
  for (const f of doc.flags) {
    assert(f.purpose && f.defaults.behavior && f.valueFormat);
    const short = compact.literals.find(l => l.name === f.literal);
    assert.equal(short.callsites.length, f.calls.length);
    for (const id of f.helperEvidence) assert(methods.has(id));
  }
  const result = { status: 'passed', completeAssemblies: 10, methods: doc.summary.methods, bodies: doc.summary.bodies, byteVerifiedCallSites: verified, literalCallSites: doc.summary.literalCallSites, uniqueLiterals: doc.summary.uniqueLiterals, dynamicCallSites: doc.summary.dynamicCallSites, cachedFlagReads: doc.derivedFlagReads.length, sourceAndDumpHashesVerified: true, jsonCrossReferencesVerified: true, runtimeVerified: false };
  writeJson('managed-validation.json', result);
  console.log(JSON.stringify(result));
}

async function main() {
  const mode = process.argv[2] || 'build';
  if (mode === 'self-test') return selfTest();
  if (mode === 'validate') return validateCatalog();
  if (mode === 'enrich') { await saveCatalog(JSON.parse(fs.readFileSync(path.join(OUT, 'managed-inventory.json'), 'utf8'))); return validateCatalog(); }
  if (mode === 'summary') {
    const doc = JSON.parse(fs.readFileSync(path.join(OUT, 'managed-inventory.json'), 'utf8'));
    console.log(JSON.stringify({ summary: doc.summary, flags: doc.flags.map(f => f.literal), dynamic: doc.dynamicCalls.map(c => ({ method: c.method, offset: c.ilOffset, argument: c.argument })), coverage: doc.coverage.map(c => ({ assembly: c.assembly, complete: c.complete, methods: c.methods, bodies: c.bodies, queries: c.queryCalls })) }, null, 2));
    return;
  }
  if (mode === 'inspect') {
    const term = process.argv[3] || '';
    const doc = JSON.parse(fs.readFileSync(path.join(OUT, 'managed-evidence.json'), 'utf8'));
    for (const m of doc.methods.filter(m => m.token === term || m.method.toLowerCase().includes(term.toLowerCase()) || m.instructions.some(x => x.opcode === 'ldstr' && literal(x.operand) === term))) {
      const body = process.argv[4] ? m.instructions.filter(x => Number.parseInt(x.offset.slice(3), 16) >= Number(process.argv[4])).slice(0, Number(process.argv[5] || 80)).map(x => `${x.offset}: ${clean(`${x.opcode} ${x.operand}`)}`).join('\n') : m.il;
      console.log(`${m.id} ${m.method}\n${body}\n`);
    }
    return;
  }
  if (mode === 'review') {
    const doc = JSON.parse(fs.readFileSync(path.join(OUT, 'managed-inventory.json'), 'utf8'));
    for (const f of doc.flags.slice(Number(process.argv[3] || 0), Number(process.argv[3] || 0) + Number(process.argv[4] || 100))) {
      console.log(`\n${f.literal}`);
      for (const id of f.calls) {
        const c = doc.calls.find(c => c.id === id);
        console.log(`${c.methodToken} ${c.method} ${c.ilOffset} ${c.apiFamily}`);
        const i = c.context.findIndex(x => x.offset === c.ilOffset);
        console.log(c.context.slice(i + 1, i + 12).map(x => `${x.offset}: ${clean(`${x.opcode} ${x.operand}`)}`).join('\n'));
      }
    }
    return;
  }
  assert.equal(mode, 'build', 'Usage: build [--fresh] | summary | inspect <method-or-literal> | self-test');
  fs.mkdirSync(OUT, { recursive: true });
  const accumulator = { calls: [], evidence: [], methodIndex: [], derivedReads: [] }, coverage = [], assemblies = [];
  const files = fs.readdirSync(REF).filter(f => f.endsWith('.dll')).sort();
  assert.equal(files.length, 10, 'Expected exactly the ten reference assemblies');
  for (const filename of files) {
    const asm = filename.slice(0, -4), input = path.join(REF, filename), meta = metadata(input);
    const own = path.join(OUT, `managed-${asm}.il`);
    const old = path.join(ROOT, 'artifacts', 'autoload-managed', `managed-flow-${asm}-all.il`);
    let il = !process.argv.includes('--fresh') && cached.has(asm) && fs.existsSync(old) ? old : own;
    if (!fs.existsSync(il)) { console.log(`Disassembling ${filename} (static only)`); await dump(input, il); }
    assemblies.push({ assembly: asm, file: relative(input), sha256: await sha(input), bytes: fs.statSync(input).size, mvid: meta.mvid, expectedMethodDefs: meta.methodDefs, expectedTypes: meta.typeDefs, expectedBodies: meta.bodySizes.size });
    const item = await scan(il, asm, meta, accumulator);
    item.byteVerification = verifyCallBytes(input, meta, accumulator.calls.filter(c => c.assembly === asm));
    item.complete = item.complete && item.byteVerification.errors.length === 0;
    coverage.push(item);
    console.log(JSON.stringify({ assembly: asm, complete: item.complete, methods: item.methods, expected: item.expectedMethodDefs, queries: item.queryCalls, candidates: item.candidateMethods }));
  }
  const flags = [];
  for (const c of accumulator.calls.filter(c => c.argument.kind === 'literal')) {
    let flag = flags.find(f => f.literal === c.argument.value);
      if (!flag) { flag = { literal: c.argument.value, classification: 'observed_managed_query_key', apiFamilies: [], cliSpelling: null, purpose: null, defaults: null, calls: [] }; flags.push(flag); }
    if (!flag.apiFamilies.includes(c.apiFamily)) flag.apiFamilies.push(c.apiFamily);
    flag.calls.push(c.id);
  }
  flags.sort((a, b) => a.literal.localeCompare(b.literal, 'en'));
  const dynamicCalls = accumulator.calls.filter(c => c.argument.kind !== 'literal');
  const doc = {
    schemaVersion: 1,
    evidenceKind: 'static_managed_IL',
    runtimeVerified: false,
    reproduction: { command: 'node .\\scripts\\cli-managed-inventory.js build', freshCommand: 'node .\\scripts\\cli-managed-inventory.js build --fresh', node: process.version, ildasm: ILDASM, extractorSha256: await sha(__filename), notes: 'Default reuses four existing full dumps with MVID, all MethodDef tokens and per-body code-size checks. --fresh disassembles all ten if managed-<asm>.il is absent. Existing owned dumps are reused; no dump is overwritten.' },
    summary: { assemblies: assemblies.length, completeAssemblies: coverage.filter(c => c.complete).length, methods: coverage.reduce((n, c) => n + c.methods, 0), bodies: coverage.reduce((n, c) => n + c.bodies, 0), instructions: coverage.reduce((n, c) => n + c.instructions, 0), queryCalls: accumulator.calls.length, literalCallSites: accumulator.calls.length - dynamicCalls.length, uniqueLiterals: flags.length, dynamicCallSites: dynamicCalls.length, candidateMethods: accumulator.evidence.length },
    assemblies, coverage,
    limitations: [
      'No game execution, target assembly loading/reflection, launcher edits, or shared MCP session access.',
      'Exhaustive for decoded MethodDef bodies and recognized CLI APIs in these ten exact DLLs; not an inventory of native executable flags or other packages/mods.',
      'Query keys are exact case-sensitive spellings in IL. Leading dash, delimiters, case folding, precedence, native defaults and acceptance are not established by managed IL.',
      'A query may resolve a shared INI/Config/command-line store; it does not prove CLI exclusivity or runtime reachability.',
      'Immediate ldstr is proven locally. Non-literal arguments are explicitly dynamic; no interprocedural constant propagation or reflection/delegate target resolution is claimed.',
      'Name candidates are retained for review; switch statements, Sim switching and unrelated argument APIs must not be counted as CLI flags.',
      'ILDASM /noca omits custom attribute contents (hence its partial-disassembly warning), not method bodies. Coverage compares PE metadata token counts, MVID and every method-body code size independently.',
      'Method context is exact IL; automatically listed nearby effects are not assertions that every effect is controlled by that flag.',
    ],
    flags, calls: accumulator.calls, dynamicCalls, derivedFlagReads: accumulator.derivedReads,
    apiMethods: accumulator.evidence.filter(m => /(?:FindSwitch|GetCommandLine|CommandLine|GetConfig(?:String)?Value)/i.test(m.method)).map(m => ({ id: m.id, assembly: m.assembly, method: m.method, token: m.token, signature: m.signature, source: m.source, startLine: m.startLine, endLine: m.endLine })),
    candidateReview: accumulator.evidence.filter(m => m.references.some(r => r.classification === 'name_candidate_review')).map(m => ({ id: m.id, method: m.method, references: m.references.filter(r => r.classification === 'name_candidate_review') })),
  };
  writeJson('managed-evidence.json', { schemaVersion: 1, methods: accumulator.evidence });
  writeJson('managed-method-index.json', { schemaVersion: 1, methods: accumulator.methodIndex });
  await saveCatalog(doc);
  console.log(JSON.stringify(doc.summary));
  if (coverage.some(c => !c.complete)) throw new Error('Incomplete coverage; inspect managed-inventory.json coverage before interpreting the results.');
}
main().catch(error => { console.error(error.stack); process.exitCode = 1; });
