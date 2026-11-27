const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const wanted = /EACommandLine|UTFFoundation[\\/]CommandLine|GameUtils_GetCommandLineSwitch|GameUtils_RemoveStartupScreen|FindSwitch/;
for (const file of process.argv.slice(2)) {
  const doc = JSON.parse(fs.readFileSync(path.resolve(root, file), 'utf8'));
  for (const record of doc.records || []) {
    const result = record.normalized_result;
    if (record.operation === 'analyze_function') {
      const code = result?.pseudocode || '';
      if (wanted.test(code)) console.log(JSON.stringify({file, evidenceId: record.evidence_id, operation: record.operation, parameters: record.parameters, pseudocode: code}));
    } else if (Array.isArray(result)) {
      const matches = result.filter(row => wanted.test(row.value || row.name || ''));
      if (matches.length) console.log(JSON.stringify({file, evidenceId: record.evidence_id, operation: record.operation, parameters: record.parameters, matches}));
    }
  }
}
