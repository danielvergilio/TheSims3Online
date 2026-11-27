const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const readline = require('node:readline');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'artifacts/multiplayer-options');
fs.mkdirSync(out, { recursive:true });
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
async function streamHash(file) {
  const digest=crypto.createHash('sha256');
  for await(const chunk of fs.createReadStream(file))digest.update(chunk);
  return digest.digest('hex');
}
async function extract() {
  const source = path.join(root,'artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il');
  const type = 'Sims3.Gameplay.StoryProgression.StoryProgressionService';
  const output = path.join(out,'StoryProgressionService.il');
  const stream = fs.createReadStream(source,{encoding:'utf8'});
  const reader = readline.createInterface({input:stream,crlfDelay:Infinity});
  let line=0,begin=0,end=0,lines=[];
  for await(const text of reader) {
    line++;
    if(!begin&&text.startsWith('.class ')&&text.endsWith(` ${type}`)) begin=line;
    if(begin)lines.push(text);
    if(begin&&text===`} // end of class ${type}`){end=line;break;}
  }
  reader.close();stream.destroy();
  if(!begin||!end)throw new Error('Type boundaries not found');
  fs.writeFileSync(output,lines.join('\n')+'\n');
  const asm=path.join(root,'artifacts/references/Sims3GameplaySystems.dll');
  const manifest={artifact:asm,sha256:await streamHash(asm),source,sourceSha256:await streamHash(source),type,begin,end,output,outputSha256:hash(output)};
  fs.writeFileSync(path.join(out,'story-extraction.json'),JSON.stringify(manifest,null,2)+'\n');
  console.log(JSON.stringify(manifest));
}
function profiles() {
  const docs=[path.join(process.env.USERPROFILE,'Documents'),path.join(root,'artifacts/second-game/Documents')];
  const keys=['enablestoryprogression','enableaging','autonomylevel','petautonomylevel','disableautonomyforselectedsim','enableintrotutorial','enabletutorial','agingstagelength','lessonthreshold','enableinteractiveloading'];
  const data=docs.map(doc=>{
    const dir=path.join(doc,'Electronic Arts/The Sims 3'),file=path.join(dir,'Options.ini');
    const text=fs.existsSync(file)?fs.readFileSync(file,'utf8'):'';
    const settings=Object.fromEntries(keys.map(k=>[k,[...text.matchAll(new RegExp(`^${k}[ \\t]*=[ \\t]*([^\\r\\n]*)`,'gim'))].map(m=>m[1])]));
    const packages=path.join(dir,'Mods/Packages');
    const files=fs.existsSync(packages)?fs.readdirSync(packages):[];
    const mod=path.join(packages,'TS3MultiplayerObservation.package');
    return {dir,settings,modSha256:fs.existsSync(mod)?hash(mod):null,packages:files};
  });
  const json=JSON.stringify(data,null,2)+'\n';
  const before=path.join(out,'profiles-before.json');
  if(!fs.existsSync(before))fs.writeFileSync(before,json,{flag:'wx'});
  fs.writeFileSync(path.join(out,'profiles-current.json'),json);
  console.log(JSON.stringify(data));
}
if(process.argv[2]==='extract')extract().catch(e=>{console.error(e);process.exitCode=1;});
else if(process.argv[2]==='profiles')profiles();
else throw new Error('Use extract or profiles');
