const fs = require('node:fs');
for (const p of ['artifacts/probe-v7-check/073FAA07-00000000-5ED0A094DD0ACAAF.s3sa', 'artifacts/existing-package-check/073FAA07-00000000-82975A0C699E00E5.s3sa']) {
  const bytes = fs.readFileSync(p);
  console.log(`${p}: size=${bytes.length} first64=${bytes.subarray(0, 64).toString('hex')}`);
}
