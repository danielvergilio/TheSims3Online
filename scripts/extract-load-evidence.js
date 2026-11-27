const fs = require('node:fs');
const path = process.argv[2] || 'evidencias-rea-rede-nativa.json';
const root = JSON.parse(fs.readFileSync(path, 'utf8'));
for (const record of root.records || []) {
  const p = JSON.stringify(record.parameters || {});
  const n = JSON.stringify(record.normalized_result || '');
  if ((record.operation || '').includes('function') || (record.operation || '').includes('procedure')) {
    if (/0x743680|0x742a50|0x743680|0x742a50|FUN_00743680|FUN_00742a50/.test(p + n)) {
      console.log(JSON.stringify({evidence_id:record.evidence_id,operation:record.operation,parameters:record.parameters,normalized_result:record.normalized_result}, null, 2));
    }
  }
}
