const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),run='artifacts/gate-yield-fix/pair-runtime/1793747853508',dir=path.join(root,run);
const logs=[1,2].map(n=>fs.readFileSync(path.join(dir,'player-'+n+'.log'),'utf8'));
const key='sim=6076256740943331330 id=4294972334';
assert(logs[1].indexOf('rich command server-committed '+key)>=0);
assert(logs[1].indexOf('rich command server-committed '+key)<logs[1].indexOf('rich interaction started '+key));
assert(logs[0].includes('rich command applied '+key+' local=5045 definition=Sims3GameplaySystems|Sims3.Gameplay.Core.GoHome+Definition equivalentCandidates=1 reconstructed=False parameters=0'));
const positions=[];
for(let i=0;i<2;i++){
  assert(!logs[i].includes('INVENTORY_COMMAND_PREPARE'));
  assert(!logs[i].includes('FATAL'));
  const completion=logs[i].split(/\r?\n/).find(line=>line.includes('rich interaction completed '+key));
  assert(completion?.includes('status=2 cancelled=False cancelReason=None exitReason=None'));
  positions.push(/position=(\([^\r\n]+\))$/.exec(completion)[1]);
  assert(logs[i].includes('rich group local-drained '+key+' reporter='+(i+1)));
  assert(logs[i].includes('rich group server-finalized '+key+' order=47'));
}
assert.equal(positions[0],positions[1]);
const integrity=JSON.parse(fs.readFileSync(path.join(dir,'save-integrity.json'),'utf8'));
assert(integrity.baselineUnchanged&&integrity.copiesUnchanged);
const receipt=JSON.parse(fs.readFileSync(path.join(root,'artifacts/gate-yield-fix/go-home-pair-install/installation.json'),'utf8'));
assert.equal(receipt.status,'removed');assert(!fs.existsSync(receipt.target));
const summary={verifiedAt:new Date().toISOString(),run,clients:2,serverTransport:'/2',ownerSlot:2,flagsReceived:0,
  ownerCommitBeforeStart:true,replicaRebuiltAndStarted:true,bothCompletedWithoutCancellation:true,finalPosition:positions[0],
  bothDrainedAndServerFinalized:true,noPrepareTimeout:true,saveFilesUnchanged:true,diagnosticRemoved:true,
  limits:['Two processes on one PC, not two physical PCs','One GoHome action; not late-join restoration or exhaustive interaction coverage','The 40-second probe observation preceded completion; EA completion receipts establish final result'],
  logs:[1,2].map(n=>({file:'player-'+n+'.log',sha256:crypto.createHash('sha256').update(logs[n-1]).digest('hex')}))};
fs.writeFileSync(path.join(root,'artifacts/gate-yield-fix/gohome-pair-validation.json'),JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify(summary,null,2));
