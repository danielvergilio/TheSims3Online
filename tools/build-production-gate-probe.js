const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'artifacts/gate-yield-fix');
const name=process.argv.includes('--go-home')?'GoHomeAdmissionProbe':'ProductionGateProbe';
const pair=process.argv.includes('--pair');
const refs=['mscorlib','SimIFace','Sims3GameplaySystems','UI'].map(n=>'/reference:'+path.join(root,'artifacts/references',n+'.dll'));
const result=spawnSync('C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe',[
  '/nologo','/noconfig','/target:library','/platform:x86','/nostdlib+',...(pair?['/define:PAIR']:[]),...refs,
  '/reference:'+path.join(root,'artifacts/s3mm-interaction-observer/S3MM.Helper.dll'),
  '/out:'+path.join(dir,'TS3MP.'+(pair?'Pair':'')+name+'.dll'),path.join(dir,name+'.cs')
],{cwd:root,encoding:'utf8'});
process.stdout.write(result.stdout||'');process.stderr.write(result.stderr||'');
if(result.error)throw result.error;if(result.status!==0)process.exit(result.status);
// Upgrade the production observer before installing a diagnostic alongside it.
const {loadConfig}=require('./network-client');
const config=loadConfig();
require('./network-launcher').assertGamesClosed();
require('./network-launcher').applyPendingPackage(config,[]);
console.log('Production gate probe compiled; production observer updated.');
