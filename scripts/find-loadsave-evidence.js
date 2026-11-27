const fs = require('node:fs');

for (const file of fs.readdirSync('.').filter(name => /^evidencias-rea.*\.json$/i.test(name))) {
  const root = JSON.parse(fs.readFileSync(file, 'utf8'));
  const records = Array.isArray(root.records) ? root.records : [];
  for (const record of records) {
    const text = JSON.stringify(record.normalized_result || '');
    if (/LoadSaveManager|UTFFoundation\/CommandLine|EACommandLine|WorldFileMetadata/i.test(text)) {
      const result = Array.isArray(record.normalized_result)
        ? record.normalized_result.filter(x => /LoadSaveManager|UTFFoundation\/CommandLine|EACommandLine|WorldFileMetadata/i.test(JSON.stringify(x)))
        : record.normalized_result;
      console.log(JSON.stringify({file, evidence_id: record.evidence_id, operation: record.operation, parameters: record.parameters, result}, null, 2));
    }
  }
}
