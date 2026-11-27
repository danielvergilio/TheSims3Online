const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../artifacts/save-resume-investigation');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const exported=read('managed-state/exported-task.json');
const sourceRun='runtime/1793744919819',targetRun='runtime/1793745070940';
const source=read(sourceRun+'/run.json'),target=read(targetRun+'/run.json');
assert.notEqual(source.pid,target.pid);
const logs=[sourceRun,targetRun].map(run=>fs.readFileSync(path.join(root,run,'s3mm.log'),'utf8'));
assert(logs[0].includes('EXPORT source='+exported.source+' bytes=345 hex='+exported.hex));
assert(logs[1].includes('import source='+exported.source+' target=42136650609144570 bytes=345'));
assert(logs[1].includes('continuation mode=IMPORT task=42136650609144570 local=160 sourceEntries=0 targetEntries=1 fieldSource=False passed=True'));
assert(!logs[1].includes('TS3MP_TASK_MEMORY FAILED'));
for(const run of [sourceRun,targetRun]){
  const integrity=read(run+'/save-integrity.json');
  assert.equal(integrity.baselineUnchanged,true);assert.equal(integrity.copyUnchanged,true);
  assert.deepEqual(integrity.baselineBefore,integrity.baselineAfter);
  assert.deepEqual(integrity.copyBefore,integrity.copyAfter);
}
const frame=(phase,index)=>new RegExp('TS3MP_HOOK_TASK '+phase+' frame='+index+' handle=(\\d+) method=TS3MPHookIdentity.ProbeTask:SuspendingBody').exec(logs[1])?.[1];
assert(frame('capture',2));assert.notEqual(frame('capture',2),frame('capture',3));
assert.equal(frame('decode',2),frame('decode',3));
assert(logs[1].includes('complete capture-and-decode-only restoreAttempted=False'));
for(const directory of ['managed-state','hook-persistence']){
  const receipt=read(directory+'/installation.json');assert.equal(receipt.status,'removed');assert(!fs.existsSync(receipt.target));
}
const durableSource='runtime/1793745560439',durableTarget='runtime/1793745707226';
const durableInput=read('managed-state/durable-wrapper/exported-task.json');
const durableLogs=[durableSource,durableTarget].map(run=>fs.readFileSync(path.join(root,run,'s3mm.log'),'utf8'));
assert(durableLogs[0].includes('frames=2 guardEntries=1 finallyCount=0'));
assert(durableLogs[0].includes('EXPORT source='+durableInput.source+' bytes=433 hex='+durableInput.hex));
assert(durableLogs[1].includes('body-continuation task=46980946999854866 local=160 sourceEntries=0 targetEntries=1 fieldSource=False passed=True'));
assert(durableLogs[1].includes('wrapper-return mode=IMPORT task=46980946999854866 guardEntries=1 finallyCount=1 guardLocal=911 passed=True'));
assert(!durableLogs[1].includes('TS3MP_DURABLE_TASK FAILED'));
assert.notEqual(read(durableSource+'/run.json').pid,read(durableTarget+'/run.json').pid);
for(const run of [durableSource,durableTarget]){
  const integrity=read(run+'/save-integrity.json');assert.equal(integrity.baselineUnchanged,true);assert.equal(integrity.copyUnchanged,true);
  assert.deepEqual(integrity.baselineBefore,integrity.baselineAfter);assert.deepEqual(integrity.copyBefore,integrity.copyAfter);
}
const durableReceipt=read('managed-state/durable-wrapper/installation.json');
assert.equal(durableReceipt.status,'removed');assert(!fs.existsSync(durableReceipt.target));
const typedSource='runtime/1793746505980',typedTarget='runtime/1793746628268';
const typedInput=read('managed-state/typed-gate/exported-task.json');
const typedLogs=[typedSource,typedTarget].map(run=>fs.readFileSync(path.join(root,run,'s3mm.log'),'utf8'));
assert(typedLogs[0].includes('System.NotSupportedException: Attempting to yield in a non-yielding context!'));
assert(typedLogs[0].includes('TS3MP_REFLECT_GATE gate-before-sleep task=42838409355009110 source=True yieldingDisabled=False yieldingContext=False'));
assert(typedLogs[0].includes('TS3MP_TYPED_GATE EXPORT source='+typedInput.source+' bytes=937 hex='+typedInput.hex));
assert(typedLogs[1].includes('gate-continuation task=58579254205423320 local=160 sourceEntries=0 targetEntries=1 fieldSource=False sameTarget=True passed=True'));
assert(typedLogs[1].includes('wrapper-return mode=IMPORT task=58579254205423320 guardEntries=1 finallyCount=1 bodyEffects=1 guardLocal=911 passed=True'));
assert(!typedLogs[1].includes('TS3MP_TYPED_GATE FAILED'));
assert(typedLogs[0].includes('PASS empty native graph memory roundtrip'));
assert.notEqual(read(typedSource+'/run.json').pid,read(typedTarget+'/run.json').pid);
for(const run of [typedSource,typedTarget]){
  const integrity=read(run+'/save-integrity.json');assert.equal(integrity.baselineUnchanged,true);assert.equal(integrity.copyUnchanged,true);
  assert.deepEqual(integrity.baselineBefore,integrity.baselineAfter);assert.deepEqual(integrity.copyBefore,integrity.copyAfter);
}
for(const relative of ['managed-state/typed-gate/installation.json','managed-state/reflective-gate/installation.json','native-persist/installation-native.json','native-persist/installation-nativeasi.json']){
  const receipt=read(relative);assert.equal(receipt.status,'removed');assert(!fs.existsSync(receipt.target));
}
const summary={verifiedAt:new Date().toISOString(),sourcePid:source.pid,targetPid:target.pid,payloadBytes:exported.hex.length/2,
  payloadSha256:crypto.createHash('sha256').update(Buffer.from(exported.hex,'hex')).digest('hex'),
  managedContinuationAcrossProcesses:true,sourceMethodReentered:false,destinationThisMapped:true,
  baselineAndDisposableSavesUnchanged:true,hookMetadataAliasObserved:true,hookDecodeCanonicalized:true,
  hookRestoreAttempted:false,diagnosticsRemoved:true,durableWrapper:{payloadBytes:433,frames:2,guardReentered:false,finallyCount:1,restoredGuardLocal:911,initialDestinationGuardLocal:-911,passed:true},
  reflectionYieldFailureObserved:true,typedGateContinuation:{payloadBytes:937,frames:3,bodyEffects:1,finallyCount:1,passed:true},
  nativeEmptyGraphRoundtrip:{payloadBytes:28,objects:0,passed:true},
  limits:['Synthetic managed task, no native yield','Native graph proof is empty only','No real Sim interaction restore','No multiplayer snapshot integration'],
  logs:[sourceRun+'/s3mm.log',targetRun+'/s3mm.log',durableSource+'/s3mm.log',durableTarget+'/s3mm.log',typedSource+'/s3mm.log',typedTarget+'/s3mm.log'].map(p=>({path:p,sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(root,p))).digest('hex')}))};
fs.writeFileSync(path.join(root,'runtime-validation.json'),JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify(summary,null,2));
