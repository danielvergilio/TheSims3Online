const fs = require('node:fs');
const doc = JSON.parse(fs.readFileSync('evidencias-rea-simulador.json', 'utf8'));
for (const [key, value] of Object.entries(doc)) {
  if (!Array.isArray(value)) continue;
  for (const item of value) {
    const result = item.normalized_result;
    if (!Array.isArray(result)) continue;
    const matches = result.filter((x) => x && typeof x.value === 'string' && x.value.length < 200 && /position|selectedsim|selected_sim/i.test(x.value));
    if (matches.length) console.log(JSON.stringify({ evidence: item.evidence_id, operation: item.operation, matches: matches.slice(0, 80) }));
  }
}
