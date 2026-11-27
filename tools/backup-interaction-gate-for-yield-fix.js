const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const output=path.join(root,'artifacts/gate-yield-fix/before');
const files=['probe/NetworkInteractions.cs','probe/S3MMInteractionObserver.cs','probe/InteractionDecisionSync.cs','tools/tests/InteractionDecisionHarness.cs'];
fs.mkdirSync(output,{recursive:true});
const manifest=[];
for(const file of files){
  const bytes=fs.readFileSync(path.join(root,file)),target=path.join(output,file);
  fs.mkdirSync(path.dirname(target),{recursive:true});
  if(fs.existsSync(target))throw Error('Existing baseline preserved: '+target);
  fs.writeFileSync(target,bytes,{flag:'wx'});
  manifest.push({file,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
}
fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
console.log('Preserved '+manifest.length+' source files before any gate change');
