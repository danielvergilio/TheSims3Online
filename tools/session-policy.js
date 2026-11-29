const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

// INI values are UI settings. In particular autonomy=0 maps to enum One;
// SessionPolicy.cs separately enforces OffForAllSims in the simulator.
const SESSION_POLICY = Object.freeze({
  autonomylevel: '0',
  petautonomylevel: '0',
  disableautonomyforselectedsim: '1',
  enablestoryprogression: '0',
  enableaging: '0',
  enablepets: '0',
  enablecelebrities: '0',
  fogenabled: '0',
  rainenabled: '0',
  snowenabled: '0',
  hailenabled: '0',
  summerenabled: '1',
  fallenabled: '0',
  winterenabled: '0',
  springenabled: '0',
  enablelunarcycle: '0',
  enablelunarphase: '0',
  lunarphaselength: '4',
  enabletutorial: '0',
  enableintrotutorial: '0',
  enableinteractiveloading: '0',
  simwhileminimized: '1',
});

function parseOptions(text) {
  const values = new Map();
  for (const line of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const match = /^\s*([^;#=\s][^=]*?)\s*=\s*(.*?)\s*$/.exec(line);
    if (!match) continue;
    const key = match[1].trim().toLowerCase();
    if (values.has(key)) throw Error(`Opcao duplicada no perfil: ${key}`);
    values.set(key, match[2]);
  }
  return values;
}

function policyFor({fullscreen = false} = {}) {
  return fullscreen ? {...SESSION_POLICY, fullscreen: '1'} : SESSION_POLICY;
}

function applyPolicyText(original, options = {}) {
  parseOptions(original); // Validate every profile before writing anything.
  const policy = policyFor(options);
  const bom = original.startsWith('\uFEFF') ? '\uFEFF' : '';
  const newline = original.includes('\r\n') ? '\r\n' : '\n';
  const seen = new Set();
  const lines = original.replace(/^\uFEFF/, '').split(/\r?\n/).map(line => {
    const match = /^(\s*)([^;#=\s][^=]*?)(\s*=\s*)(.*?)\s*$/.exec(line);
    if (!match) return line;
    const key = match[2].trim().toLowerCase();
    if (!Object.hasOwn(policy, key)) return line;
    seen.add(key);
    return `${match[1]}${match[2]}${match[3]}${policy[key]}`;
  });
  // Append missing entries inside the existing Options section, before another
  // section if present. TS3 profiles normally contain only [Options].
  const missing = Object.entries(policy).filter(([key]) => !seen.has(key)).map(([key, value]) => `${key} = ${value}`);
  if (missing.length) {
    const optionsSection = lines.findIndex(line => /^\s*\[options\]\s*$/i.test(line));
    if (optionsSection < 0) throw Error('Secao [Options] ausente no perfil.');
    let insert = lines.findIndex((line, index) => index > optionsSection && /^\s*\[.*\]\s*$/.test(line));
    if (insert < 0) insert = lines.length;
    while (insert > optionsSection + 1 && lines[insert - 1] === '') insert--;
    lines.splice(insert, 0, ...missing);
  }
  const result = bom + lines.join(newline);
  validatePolicyText(result, options);
  return result;
}

function validatePolicyText(text, options = {}) {
  const values = parseOptions(text);
  for (const [key, expected] of Object.entries(policyFor(options)))
    if (values.get(key) !== expected) throw Error(`Politica multiplayer divergente: ${key}=${values.get(key)}`);
  return true;
}

function ensureSessionPolicy(documentsRoots) {
  if (!Array.isArray(documentsRoots) || documentsRoots.length === 0) throw Error('Informe ao menos um perfil de documentos.');
  const stamp = `${Date.now()}-${crypto.randomUUID()}`;
  const unique = [...new Set(documentsRoots.map(documents => path.resolve(documents)))];
  const plan = unique.map(documents => {
    const file = path.join(documents, 'Electronic Arts', 'The Sims 3', 'Options.ini');
    const original = fs.readFileSync(file, 'utf8');
    return {file, original, updated: applyPolicyText(original), backup: `${file}.before-multiplayer-policy-${stamp}.bak`};
  });
  // Backups are outside the .ini extension and created exclusively before writes.
  for (const item of plan) if (item.updated !== item.original) fs.writeFileSync(item.backup, item.original, {encoding: 'utf8', flag: 'wx'});
  const changed = [];
  try {
    for (const item of plan) {
      if (fs.readFileSync(item.file, 'utf8') !== item.original) throw Error(`Perfil alterado durante preflight: ${item.file}`);
      if (item.updated !== item.original) { fs.writeFileSync(item.file, item.updated, 'utf8'); changed.push(item); }
      validatePolicyText(fs.readFileSync(item.file, 'utf8'));
    }
  } catch (error) {
    for (const item of changed) fs.writeFileSync(item.file, item.original, 'utf8');
    throw error;
  }
  return plan.map(item => ({file: item.file, changed: item.updated !== item.original, backup: item.updated !== item.original ? item.backup : null}));
}

module.exports = {SESSION_POLICY, parseOptions, applyPolicyText, validatePolicyText, ensureSessionPolicy};
