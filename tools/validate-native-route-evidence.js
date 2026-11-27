const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),run='artifacts/save-resume-investigation/runtime/1793747659724',dir=path.join(root,run);
const log=fs.readFileSync(path.join(dir,'s3mm.log'),'utf8'),native=fs.readFileSync(path.join(dir,'native-proof.log'),'utf8');
assert(log.includes('TS3MP_NATIVE_ROUTE write result=0'));
assert(log.includes('header bytes=164 magic=NOBJ version=257 objects=1 resources=0 class=0x0535970a source-mutated-and-released=True'));
assert(log.includes('TS3MP_NATIVE_ROUTE read objects=1 passed=True'));
assert(log.includes('TS3MP_NATIVE_ROUTE PASS one native route memory roundtrip'));
assert(log.includes('TS3MP_NATIVE_ROUTE cleanup controller-destroy'));
assert(!log.includes('TS3MP_NATIVE_ROUTE FAILED'));
assert(native.includes('PASS route factory decode owner/AGS/options preserved; source mutated and unregistered; decoded handle=0 paths=0'));
assert(!native.includes('FAULT'));
const integrity=JSON.parse(fs.readFileSync(path.join(dir,'save-integrity.json'),'utf8'));
assert(integrity.baselineUnchanged&&integrity.copyUnchanged);
for(const kind of ['route','routeasi']){
  const receipt=JSON.parse(fs.readFileSync(path.join(root,'artifacts/save-resume-investigation/native-persist/installation-'+kind+'.json'),'utf8'));
  assert.equal(receipt.status,'removed');assert(!fs.existsSync(receipt.target));
}
const receipt=JSON.parse(fs.readFileSync(path.join(dir,'native-proof.log.receipt.json'),'utf8'));
assert(receipt.sourceRemoved);assert(!fs.existsSync(receipt.source));
const summary={verifiedAt:new Date().toISOString(),run,bytes:164,objects:1,resources:0,sourceMutatedAndDestroyed:true,
  factoryReconstruction:true,ownerAgeGenderSpeciesAndOptionFieldsPreserved:true,decodedHandle:0,paths:0,diagnosticsRemoved:true,saveFilesUnchanged:true,
  limits:['Same-process unplanned route, selected baseline Sim','No owner remapping, route execution, native yield or interaction restoration'],
  logs:['s3mm.log','native-proof.log'].map(file=>({file,sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,file))).digest('hex')}))};
fs.writeFileSync(path.join(root,'artifacts/save-resume-investigation/native-route-validation.json'),JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify(summary,null,2));
