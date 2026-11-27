// Isolated runtime experiment. Uses the official /2 launcher/profile path.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {execFileSync}=require('node:child_process');
const {resolveSave} = require('./game-startup');
const {loadConfig,prepareNetworkClient} = require('./network-client');
const {startConfiguredServer} = require('./start-network-server');
const {assertGamesClosed,applyPendingPackage,assertRuntimeInstalled,launchClient,releaseClients,finishRuntimeProfile} = require('./network-launcher');
const {createRuntimeProfile} = require('./runtime-profile');
const root=path.resolve(__dirname,'..');
function inventory(directory, relative='') {
  return fs.readdirSync(path.join(directory,relative),{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name)).flatMap(entry=>{
    const file=path.join(relative,entry.name);
    if(entry.isSymbolicLink())throw Error('Unexpected symlink in diagnostic save');
    if(entry.isDirectory())return inventory(directory,file);
    return [{file,sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(directory,file))).digest('hex')}];
  });
}
async function run() {
  assertGamesClosed();
  const config=loadConfig(), run=path.join(root,'artifacts/save-resume-investigation/runtime',String(Date.now()));
  fs.mkdirSync(run,{recursive:true});
  config.room='task-resume-probe'; config.serverUrl='http://127.0.0.1:49649';
  config.identityDirectory=path.join(run,'identities');
  config.server={...config.server,bind:'127.0.0.1',httpPort:49649,eventPort:49647,chatPort:49648,storageDirectory:path.join(run,'server')};
  const baseline=config.server.worldDirectory ? path.resolve(config.server.worldDirectory) : path.join(config.documents,'Electronic Arts/The Sims 3/Saves',resolveSave(config.documents));
  const baselineBefore=inventory(baseline);
  applyPendingPackage(config,[]);
  await assertRuntimeInstalled(config,[]);
  const {server}=await startConfiguredServer(config);
  const clients=[]; let profile,game,isolatedHook=false;
  const stableManager=path.join(root,'artifacts/save-resume-investigation/durable-interaction-hook/tools/manage-isolated.js');
  try {
    profile=createRuntimeProfile(config.documents);
    await assertRuntimeInstalled(config,[profile.documents]);
    const client=await prepareNetworkClient(config,{documents:profile.documents,identityDocuments:path.join(run,'identity-documents'),newSession:true});clients.push(client);
    const copyBefore=inventory(client.saveDirectory);
    if(process.argv.includes('--stable')){
      execFileSync(process.execPath,[stableManager,'install'],{cwd:root,stdio:'inherit'});isolatedHook=true;
    }
    game=launchClient(config,client,{runtimeProfile:profile});
    await game.started;
    fs.writeFileSync(path.join(run,'run.json'),JSON.stringify({pid:game.child.pid,documents:profile.documents,run},null,2)+'\n');
    console.log(JSON.stringify({pid:game.child.pid,run,documents:profile.documents}));
    await game.done;
    const baselineAfter=inventory(baseline),copyAfter=inventory(client.saveDirectory);
    const verification={baseline,baselineBefore,baselineAfter,copyBefore,copyAfter,baselineUnchanged:JSON.stringify(baselineBefore)===JSON.stringify(baselineAfter),copyUnchanged:JSON.stringify(copyBefore)===JSON.stringify(copyAfter)};
    fs.writeFileSync(path.join(run,'save-integrity.json'),JSON.stringify(verification,null,2)+'\n');
    const s3mmLog=path.join(config.documents,'Electronic Arts/The Sims 3/S3MM/S3MM.log');
    if(fs.existsSync(s3mmLog))fs.copyFileSync(s3mmLog,path.join(run,'s3mm.log'));
    console.log(JSON.stringify({baselineUnchanged:verification.baselineUnchanged,copyUnchanged:verification.copyUnchanged}));
    if(!verification.baselineUnchanged||!verification.copyUnchanged)throw Error('Save changed during diagnostic');
    const log=path.join(profile.documents,'Electronic Arts/The Sims 3/TS3MultiplayerObservation.log');
    if(fs.existsSync(log)) fs.copyFileSync(log,path.join(run,'multiplayer.log'));
    await finishRuntimeProfile(client,profile);profile=null;
  } finally {
    if(game && game.child.exitCode===null && game.child.signalCode===null) {
      game.child.kill();
      await game.done.catch(()=>{});
    }
    if(isolatedHook)execFileSync(process.execPath,[stableManager,'remove'],{cwd:root,stdio:'inherit'});
    await releaseClients(clients);
    if(profile) profile.dispose();
    await server.close();
  }
}
run().catch(e=>{console.error(e.stack);process.exitCode=1;});
