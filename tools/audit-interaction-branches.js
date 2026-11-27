// Static evidence only. Reads existing EA IL; never starts or attaches to TS3.
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const root = path.resolve(__dirname, '..');
const inventory = JSON.parse(fs.readFileSync(path.join(root, 'artifacts/interaction-coverage-audit.json'), 'utf8'));
const knownTypes = new Map(inventory.types.map(type => [`${type.assembly}|${type.name}`, type.kind]));
const sources = [
  ['Sims3GameplaySystems', 'artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il'],
  ['Sims3GameplayObjects', 'artifacts/cli-arguments/managed-Sims3GameplayObjects.il'],
  ['Sims3StoreObjects', 'artifacts/cli-arguments/managed-Sims3StoreObjects.il'],
];
const rules = {
  managedRandom: /\bcall(?:virt)?\s.*(?:Sims3\.Gameplay\.Core\.RandomUtil|Sims3\.SimIFace\.RandomGen).*::/,
  systemRandom: /\b(?:call(?:virt)?|newobj)\s.*System\.Random\/\*.*::(?:Next|NextDouble|\.ctor)/,
  pickerOrDialog: /\bcall(?:virt)?\s.*Sims3\.UI\.[^:]*?(?:Picker|Dialog)[^:]*::Show\b/,
  engineEvent: /\bcall(?:virt)?\s.*Sims3\.Gameplay\.EventSystem\.EventTracker.*::SendEvent\b/,
  continuation: /\bcall(?:virt)?\s.*::(?:TryPushAsContinuation|AddNext|PushAsContinuation|PushAsContinuationAfter|PushAsContinuationWithResult|LinkTo|AddInteractionToQueue|PushAsContinuationWithCallbacks)\b/,
};

async function inspect([assembly, relative]) {
  const classes = [], methods = [];
  let active = null, number = 0;
  const input = readline.createInterface({input: fs.createReadStream(path.join(root, relative)), crlfDelay: Infinity});
  for await (const line of input) {
    ++number;
    if (/^\s*\.class\b/.test(line)) {
      const text = line.replace(/\/\*.*?\*\//g, '').trim();
      const name = text.substring(text.lastIndexOf(' ') + 1).replace(/^'|'$/g, '');
      const parent = classes.length ? classes[classes.length - 1] : null;
      const fullName = /\bnested\b/.test(text) && parent ? `${parent}+${name}` : name;
      classes.push(fullName);
    }
    if (/^\s*\.method\b/.test(line)) {
      active = {type: classes[classes.length - 1], startLine: number, occurrences: {}};
    }
    if (active && /\b(?:call|callvirt|newobj)\s/.test(line)) {
      for (const [category, pattern] of Object.entries(rules)) {
        if (!pattern.test(line)) continue;
        (active.occurrences[category] ||= []).push({line: number, instruction: line.trim()});
      }
    }
    if (active && /\/\/ end of method /.test(line)) {
      active.method = line.substring(line.indexOf('// end of method ') + 17).trim();
      active.endLine = number;
      active.kind = knownTypes.get(`${assembly}|${active.type}`) || 'helper';
      if (Object.keys(active.occurrences).length) methods.push(active);
      active = null;
    }
    if (/\/\/ end of class /.test(line)) classes.pop();
  }
  const totals = {};
  for (const category of Object.keys(rules)) {
    const matched = methods.filter(method => method.occurrences[category]);
    const interactions = matched.filter(method => method.kind === 'instance');
    totals[category] = {
      callSites: matched.reduce((sum, method) => sum + method.occurrences[category].length, 0),
      methods: matched.length,
      directInteractionTypes: new Set(interactions.map(method => method.type)).size,
      directInteractionCallSites: interactions.reduce((sum, method) => sum + method.occurrences[category].length, 0),
    };
  }
  return {assembly, source: relative, totalLines: number, totals, methods};
}

Promise.all(sources.map(inspect)).then(results => {
  const output = path.join(root, 'artifacts', 'interaction-branch-audit-v34.json');
  fs.writeFileSync(output, JSON.stringify({
    scope: 'Static direct managed IL call sites, including helpers; not a runtime coverage or compatibility guarantee.',
    limitations: [
      'System.Random instances bypass the RandomGen IRandom provider.',
      'Native Jazz/animation randomness and tasks without a proven interaction lineage are not intercepted.',
      'UI pickers after enqueue require semantic adapters; only Phone.CallChat receiver is validated by this change.',
      'Direct counts exclude inherited/helper call graphs and do not imply that every path executes in multiplayer.',
      'Event journal is observational; events are not re-emitted because doing so duplicates gameplay side effects.',
    ], results,
  }, null, 2) + '\n');
  console.log(JSON.stringify({output, results: results.map(({assembly, totals, methods}) => ({assembly, totals,
    directSystemRandom: methods.filter(method => method.kind === 'instance' && method.occurrences.systemRandom)
      .map(method => ({type: method.type, method: method.method, lines: method.occurrences.systemRandom.map(site => site.line)})),
  }))}, null, 2));
}).catch(error => {console.error(error); process.exitCode = 1;});
