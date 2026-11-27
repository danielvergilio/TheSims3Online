const fs = require('node:fs');

for (const file of fs.readdirSync('.').filter(name => /^evidencias-rea.*\.json$/i.test(name))) {
  const root = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const record of root.records || []) {
    if (record.operation !== 'search_strings') continue;
    const rows = Array.isArray(record.normalized_result) ? record.normalized_result : [];
    const matches = rows.filter(row => /LoadSaveManager|UTFFoundation\/CommandLine|EACommandLine|WorldFileMetadata/i.test(row.value || ''));
    if (matches.length) console.log(JSON.stringify({file, evidence_id: record.evidence_id, parameters: record.parameters, matches}, null, 2));
  }
}
