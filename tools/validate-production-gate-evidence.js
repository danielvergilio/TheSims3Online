const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),run=path.join(root,'artifacts/save-resume-investigation/runtime/1793746931343');
const log=fs.readFileSync(path.join(run,'s3mm.log'),'utf8');
assert(log.includes('TS3MP_PRODUCTION_GATE before-sleep yielding=True'));
assert(log.includes('TS3MP_PRODUCTION_GATE after-sleep yielding=True'));
assert(log.includes('TS3MP_PRODUCTION_GATE actual-hook result=False entered=True resumed=True body=0 passed=True'));
assert(log.includes('TS3MP_PRODUCTION_GATE cleanup restored=True'));
assert(!log.includes('TS3MP_PRODUCTION_GATE FAILED'));
const integrity=JSON.parse(fs.readFileSync(path.join(run,'save-integrity.json'),'utf8'));
assert(integrity.baselineUnchanged&&integrity.copyUnchanged);
const receipt=JSON.parse(fs.readFileSync(path.join(root,'artifacts/gate-yield-fix/installation.json'),'utf8'));
assert.equal(receipt.status,'removed');assert(!fs.existsSync(receipt.target));
const status=require('./manage-s3mm-interaction-observer').status();
assert.equal(status.status,'installed');assert(status.files.every(x=>x.matches));
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex');
const summary={verifiedAt:new Date().toISOString(),actualProductionHookYieldAndDenyPassed:true,diagnosticRemoved:true,
  baselineAndCopyUnchanged:true,limits:['Does not exercise GoHome routing or B0 server commit','Does not fix baked-frame persistence identity'],
  files:['probe/NetworkInteractions.cs','probe/S3MMInteractionObserver.cs','probe/InteractionDecisionSync.cs','artifacts/TS3MultiplayerObservation-v35.package','artifacts/s3mm-interaction-observer/TS3MP.S3MMInteractionObserver.dll'].map(file=>({file,sha256:hash(file)}))};
fs.writeFileSync(path.join(root,'artifacts/gate-yield-fix/validation.json'),JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify(summary,null,2));
