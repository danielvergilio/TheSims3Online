const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),relative='artifacts/save-resume-investigation/runtime/1793747481927',dir=path.join(root,relative);
const log=fs.readFileSync(path.join(dir,'multiplayer.log'),'utf8'),hook=fs.readFileSync(path.join(dir,'s3mm.log'),'utf8');
assert(hook.includes('queue id=5038 flags=0 atHome=False'));
assert(hook.includes('TS3MP_GOHOME_PROBE queued=True'));
assert(hook.includes('type=Sims3.Gameplay.Core.GoHome'));
assert(hook.includes('observation id=5038 failed=False cancelled=False atHome=True queueCount=0 current=none'));
assert(!hook.includes('TS3MP_GOHOME_PROBE FAILED'));
const events=['rich capture sim=6076256740943331329 id=4294972334','rich command sent sim=6076256740943331329 id=4294972334',
  'rich command server-committed sim=6076256740943331329 id=4294972334','rich interaction started sim=6076256740943331329 id=4294972334',
  'rich interaction completed sim=6076256740943331329 id=4294972334 local=5038 status=2 cancelled=False',
  'rich group local-drained sim=6076256740943331329 id=4294972334','rich group server-finalized sim=6076256740943331329 id=4294972334'];
let previous=-1;
for(const event of events){const index=log.indexOf(event);assert(index>previous,event);previous=index;}
assert(!log.includes('INVENTORY_COMMAND_PREPARE'));
const integrity=JSON.parse(fs.readFileSync(path.join(dir,'save-integrity.json'),'utf8'));
assert(integrity.baselineUnchanged&&integrity.copyUnchanged);
const receipt=JSON.parse(fs.readFileSync(path.join(root,'artifacts/gate-yield-fix/go-home-install/installation.json'),'utf8'));
assert.equal(receipt.status,'removed');assert(!fs.existsSync(receipt.target));
const summary={verifiedAt:new Date().toISOString(),run:relative,flags:0,startedAwayFromHome:true,serverCommitPrecedesStart:true,
  returnedHome:true,completed:true,drained:true,serverFinalized:true,noPrepareTimeout:true,saveFilesUnchanged:true,diagnosticRemoved:true,
  limits:['One client and isolated server; peer replication not exercised','Setup moves idle Sim to an empty lot entry without routing'],
  logs:['s3mm.log','multiplayer.log'].map(file=>({file,sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,file))).digest('hex')}))};
fs.writeFileSync(path.join(root,'artifacts/gate-yield-fix/gohome-validation.json'),JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify(summary,null,2));
