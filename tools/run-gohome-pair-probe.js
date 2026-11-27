const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {resolveSave}=require('./game-startup');
const {loadConfig,prepareNetworkClient}=require('./network-client');
const {startConfiguredServer}=require('./start-network-server');
const {assertGamesClosed,applyPendingPackage,assertRuntimeInstalled,launchClient,releaseClients,finishRuntimeProfile}=require('./network-launcher');
const {createRuntimeProfile}=require('./runtime-profile');
const root=path.resolve(__dirname,'..');
function inventory(directory,relative=''){
  return fs.readdirSync(path.join(directory,relative),{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name)).flatMap(entry=>{
    const file=path.join(relative,entry.name);if(entry.isSymbolicLink())throw Error('Unexpected save symlink');
    return entry.isDirectory()?inventory(directory,file):[{file,sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(directory,file))).digest('hex')}];
  });
}
async function run(){
  assertGamesClosed();const config=loadConfig(),dir=path.join(root,'artifacts/gate-yield-fix/pair-runtime',String(Date.now()));
  fs.mkdirSync(dir,{recursive:true});config.room='gohome-pair-probe';config.serverUrl='http://127.0.0.1:49649';
  config.identityDirectory=path.join(dir,'identities');config.server={...config.server,bind:'127.0.0.1',httpPort:49649,eventPort:49647,chatPort:49648,storageDirectory:path.join(dir,'server')};
  const baseline=config.server.worldDirectory?path.resolve(config.server.worldDirectory):path.join(config.documents,'Electronic Arts/The Sims 3/Saves',resolveSave(config.documents));
  const baselineBefore=inventory(baseline),clients=[],profiles=[],games=[],before=[];
  applyPendingPackage(config,[]);await assertRuntimeInstalled(config,[]);
  const {server}=await startConfiguredServer(config);
  try{
    for(let i=0;i<2;i++){
      const profile=createRuntimeProfile(config.documents);profiles.push(profile);await assertRuntimeInstalled(config,[profile.documents]);
      const client=await prepareNetworkClient(config,{documents:profile.documents,identityDocuments:path.join(dir,'identity-'+i),newSession:i===0});clients.push(client);before.push(inventory(client.saveDirectory));
    }
    for(let i=0;i<2;i++){const game=launchClient(config,clients[i],{runtimeProfile:profiles[i]});games.push(game);await game.started;}
    const record={dir,clients:games.map((game,i)=>({pid:game.child.pid,slot:clients[i].identity.slot,documents:profiles[i].documents}))};
    fs.writeFileSync(path.join(dir,'run.json'),JSON.stringify(record,null,2)+'\n');console.log(JSON.stringify(record));
    await Promise.all(games.map(g=>g.done));
    const baselineAfter=inventory(baseline),copies=clients.map((c,i)=>({before:before[i],after:inventory(c.saveDirectory)}));
    const integrity={baselineBefore,baselineAfter,copies,baselineUnchanged:JSON.stringify(baselineBefore)===JSON.stringify(baselineAfter),copiesUnchanged:copies.every(c=>JSON.stringify(c.before)===JSON.stringify(c.after))};
    fs.writeFileSync(path.join(dir,'save-integrity.json'),JSON.stringify(integrity,null,2)+'\n');
    for(let i=0;i<2;i++){
      const log=path.join(profiles[i].documents,'Electronic Arts/The Sims 3/TS3MultiplayerObservation.log');
      if(fs.existsSync(log))fs.copyFileSync(log,path.join(dir,'player-'+clients[i].identity.slot+'.log'));
      await finishRuntimeProfile(clients[i],profiles[i]);profiles[i]=null;
    }
    const hook=path.join(config.documents,'Electronic Arts/The Sims 3/S3MM/S3MM.log');if(fs.existsSync(hook))fs.copyFileSync(hook,path.join(dir,'s3mm.log'));
    if(!integrity.baselineUnchanged||!integrity.copiesUnchanged)throw Error('Save changed');
    console.log(JSON.stringify({baselineUnchanged:true,copiesUnchanged:true}));
  }finally{
    for(const game of games)if(game.child.exitCode===null&&game.child.signalCode===null)game.child.kill();
    await Promise.allSettled(games.map(g=>g.done));await releaseClients(clients);
    for(const profile of profiles)if(profile)profile.dispose();await server.close();
  }
}
run().catch(error=>{console.error(error.stack);process.exitCode=1;});
