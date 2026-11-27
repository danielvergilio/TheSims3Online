const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const dir = path.join(root, 'artifacts/multiplayer-options');
const read = p => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const catalog = read('artifacts/cli-arguments/catalog.json');
const managed = read('artifacts/cli-arguments/managed-inventory.json');
const evidence = read('artifacts/cli-arguments/managed-evidence.json');
const sha = p => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
assert.equal(sha(catalog.artifact), catalog.sha256);
for(const asm of ['SimIFace','Sims3GameplaySystems']) {
  const ref=managed.assemblies.find(x=>x.assembly===asm);
  assert.equal(sha(path.join(root,ref.file)),ref.sha256);
}
const getMethod=token=>{
  const method=evidence.methods.find(m=>m.id===`Sims3GameplaySystems:${token}`);
  assert.ok(method,`Missing method ${token}`); return method;
};
const simulate=getMethod('0x0600E6CD');
assert.match(simulate.il,/IL_0012:\s+ldc\.i4\.5/);
assert.match(simulate.il,/StopWatch.*::Create/);
assert.match(simulate.il,/::GetElapsedTime\(\)/);
assert.match(simulate.il,/::mSaveInterval/);
assert.match(simulate.il,/::SaveGame\(bool,/);
const simifacePath=path.join(root,'artifacts/autoload-managed/managed-flow-SimIFace-all.il');
const simiface=fs.readFileSync(simifacePath,'utf8');
const begin=simiface.indexOf('  .class /*020001AD*/');
const end=simiface.indexOf('  } // end of class TickStyles',begin);
assert.ok(begin>=0&&end>begin);
const enumIL=simiface.slice(begin,end+'  } // end of class TickStyles'.length);
assert.match(enumIL,/Seconds = int32\(0x00000005\)/);
fs.mkdirSync(dir,{recursive:true});
fs.writeFileSync(path.join(dir,'AutoSave-Simulate.il'),simulate.il+'\n');
fs.writeFileSync(path.join(dir,'StopWatch-TickStyles.il'),enumIL+'\n');
const definitions=[
  ['gameflow','bootstrap','tipo,assembly','Seleciona a string de tipo de gameflow; ela é encaminhada pela tarefa 0x76ae80 ao host de scripts.','Tipo precisa existir e obedecer ao contrato do motor; não há bootstrap multiplayer pronto.'],
  ['allscripts','bootstrap','diretório','Raiz de fallback para os conjuntos de scripts do motor.','Não é um caminho genérico para executar qualquer DLL.'],
  ['systemscripts','bootstrap','diretório','Raiz usada para scripts.package e simcore.package.','Precisa de um conjunto compatível com o jogo.'],
  ['gameplayscripts','bootstrap','diretório','Raiz usada para gameplay.package, Gameplay/GameplayData.package e também Jazz/JazzData.package em outro consumidor.','Não permite apontar apenas para um DLL solto.'],
  ['script','harness','nome de classe','Seleciona o nome do script do caminho de testes; padrão TestObjects.SimulationTest.','A execução efetiva de um harness próprio ainda não foi validada.'],
  ['simtest','harness','presença','Ativa o indicador nativo de teste 0x11ffbdc.','Não é modo de servidor de rede comprovado.'],
  ['NoRender','renderer','presença','Modifica configuração do renderer, via getters/setters 0x6e8410 e 0x6e8430.','Servidor sem UI/Direct3D e continuidade dos callbacks do mod não demonstrados.'],
  ['RenderNoFill','renderer','presença','Grava true no campo de renderer +0x276.','Ganho de CPU/GPU e efeito visual completo não medidos.'],
  ['disableInGameAds','serviços','booleano','Junto de Impressions/Disable, controla o campo +0x4c0 do serviço obtido em 0x9e5310.','Não demonstra bloqueio de todos os serviços online do jogo.'],
  ['enableLifeEvents','simulação','booleano','Define sIsLifeEventManagerEnabled.','Muda gameplay/registro de eventos; não é somente desempenho.'],
  ['enableLifeEventSharing','simulação','booleano','Define sIsLifeEventSharingEnabled.','Sharing é do sistema original; não é a rede do mod.'],
  ['enableLifeEventLightweightMode','simulação','booleano','Define sIsLifeEventLightweightModeOn.','Benefício de memória/CPU precisa ser medido.'],
  ['soaknsave','persistência','inteiro em segundos do StopWatch','Agenda AutoSave; Simulate escolhe TickStyles.Seconds=5 e compara GetElapsedTime ao intervalo.','Muda SaveName e chama SaveGame; cadência real, pausas e autoridade de salvamento precisam de teste.'],
  ['ForceShowSaveDialog','persistência','presença','Força o ramo de escolha de nome no salvamento síncrono.','Não fornece autoridade de salvamento entre peers.'],
  ['MT','diagnóstico','booleano','Força verdadeiro um indicador de multithreading.','Não estabelece ganho de desempenho ou determinismo.'],
  ['ST','diagnóstico','booleano','Força falso esse indicador de multithreading.','Não bloqueia toda concorrência do processo.'],
  ['SP','diagnóstico','booleano','Seleciona afinidade com um bit de CPU.','Não significa story progression nem singleplayer.'],
  ['DBCacheSubdirName','recursos','nome de subpasta','Substitui a configuração padrão DCCache.','Não isola automaticamente Saves, Options.ini ou todo o perfil.'],
  ['InstalledWorldsSubdirName','recursos','nome de subpasta','Substitui a configuração padrão InstalledWorlds.','Não define o save a carregar.'],
];
const details=definitions.map(([name,group,syntax,observed,limitation])=>{
  const e=catalog.entries.find(e=>e.name.toLowerCase()===name.toLowerCase());
  assert.ok(e,`Unknown catalog key ${name}`);
  return {name:e.name,group,syntax,observed,limitation,evidence:'static',runtimeVerified:false,native:e.native,managed:e.managed};
});
const disassembly=['ec6370-ec64d0','ec64d0-ec6610','76ae80-76af40','7695d0-769820','eca020-eca120','ecbe80-ecc030','ec9e20-ec9eb0','6e83d0-6e8490','ecb960-ecb9f0'].map(range=>{
  const file=path.join(root,`artifacts/cli-arguments/native-${range}.asm.txt`);
  assert.ok(fs.existsSync(file)); return {file,sha256:sha(file)};
});
const report={created:'2026-10-30',artifact:catalog.artifact,sha256:catalog.sha256,details,autosaveUnit:{value:5,enumName:'Seconds',method:simulate.id,source:simulate.source,line:simulate.startLine,nativeCadenceMeasured:false},disassembly,limits:['Sem execução de jogo ou aplicação destes argumentos.','Consumidores indiretos, precedência posterior e tipos próprios de script não foram resolvidos integralmente.']};
fs.writeFileSync(path.join(dir,'cli-details.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({verified:true,additionalKeys:details.length,artifactSha256:report.sha256,autosaveUnit:report.autosaveUnit.enumName,runtime:false,output:'artifacts/multiplayer-options/cli-details.json'}));
