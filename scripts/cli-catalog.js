const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'artifacts/cli-arguments');
const read = name => JSON.parse(fs.readFileSync(path.join(out, name), 'utf8'));
const native = read('native-inventory.json');
const managed = read('managed-inventory.json');
const evidence = read('managed-evidence.json');
const curated = {
  worldfile: ['Inicialização', 'nome.sims3 ou arquivo de mundo', 'Carrega o save pelo fluxo interno de MainMenuState.Startup; a forma com save foi validada em execução.'],
  w: ['Vídeo', 'presença', 'Solicita modo em janela. Validado no autoload.'],
  f: ['Vídeo', 'presença', 'Solicita tela cheia; é consultado antes de w.'],
  r: ['Vídeo', 'larguraxaltura', 'Resolução; parser nativo usa %ux%u, por exemplo 1280x720.'],
  l: ['Idioma', 'identificador de idioma', 'Override de idioma consultado na localização e no áudio; valores aceitos dependem dos recursos instalados.'],
  nosound: ['Áudio', 'booleano', 'Desabilita áudio no ramo de inicialização que consulta esta opção.'],
  nomusic: ['Áudio', 'booleano', 'Zera o canal de música durante a configuração de áudio.'],
  cas: ['Inicialização', 'presença', 'Sem worldFile, MainMenuState usa buildMode_test_venkat.world. Só essa consulta não comprova uma entrada direta no editor CAS; a existência do mundo de teste não foi confirmada.'],
  defaultworld: ['Inicialização', 'nome do mundo', 'Altera a escolha padrão do mundo nos menus; não equivale ao autoload de um save.'],
  nogameentry: ['Inicialização', 'presença', 'Faz GameEntryLive retornar falso, sujeito às demais condições do método. Não seleciona um save.'],
  noplayflow: ['Inicialização', 'presença', 'Faz PlayFlowEnabled retornar falso, sujeito às demais condições do método.'],
  tutorial: ['Tutorial', 'on ou off', 'Força as dicas de tutorial. Na ausência, consulta a opção EnableTutorial.'],
  tutorialintro: ['Tutorial', 'on ou off', 'on faz Completed retornar falso; off retorna verdadeiro. Na ausência, consulta EnableIntroTutorial. Não controla os vídeos da abertura.'],
  speed: ['Simulação', 'inteiro ou nome de GameSpeed', 'InWorldState tenta converter inteiro ou enum. Sua presença impede mudanças de velocidade em SetGameSpeed no contexto Gameplay=1; não bloqueia genericamente User=2 ou todos os contextos.'],
  autonomy: ['Simulação', 'texto; off é usado pelo próprio jogo', 'Repassado a SetAutonomy; quando não vazio também evita restaurar a opção salva em AutonomyManager.Startup.'],
  disablestoryprogression: ['Simulação', 'presença', 'Impede Initialize de chamar SetMode(Enabled). A instância nova começa no modo 0/Disabled. Não bloqueia chamadas posteriores da UI ou de comandos a SetMode.'],
  season: ['Simulação', 'nome do enum Season', 'Se a conversão for válida e diferir da estação atual, chama ForceStartSeason. Requer o sistema de estações.'],
  nodialogs: ['Interface', 'presença', 'Define ModalDialog.EnableModalDialogs pela ausência da opção. Altera todos os diálogos modais atingidos por esse mecanismo.'],
  hidetns: ['Interface', 'presença ou texto', 'Define NotificationManager.mSuppress; somente o texto exato false desativa a supressão quando a chave está presente.'],
  forceshowsavedialog: ['Interface', 'presença', 'Força o ramo de escolha do nome no salvamento síncrono.'],
  showvacationworlds: ['Interface', 'presença', 'Consultado na filtragem de mundos de férias na lista do menu.'],
  debugloadscreen: ['Diagnóstico', 'presença', 'Habilita campos de depuração da tela interativa quando as condições dessa tela são atendidas. Não elimina a carga do mundo.'],
  debugcrapui: ['Diagnóstico', 'presença', 'Seleciona a interface CASPetCreationDEBUG em ramos de CAS.'],
  editingamemode: ['Edição', 'booleano/presença conforme consumidor', 'Marca o modo de edição no jogo; também é consultado no registro de comandos e habilitação de testing cheats.'],
  saveingamemode: ['Edição', 'booleano', 'Ramo de salvamento no modo de edição, usado pelo código nativo.'],
  eigpauseoverride: ['Edição', 'presença', 'Permite passar pela restrição de pausa de editInGameMode em SetGameSpeed.'],
  enablecabediting: ['Diagnóstico', 'presença', 'Seleciona um ramo de depuração de partes do Sim no CAS.'],
  enablelifeevents: ['Simulação', 'booleano em texto', 'ParseBool define sIsLifeEventManagerEnabled quando o valor não é vazio.'],
  enablelifeeventsharing: ['Simulação', 'booleano em texto', 'ParseBool define sIsLifeEventSharingEnabled quando o valor não é vazio.'],
  enablelifeeventlightweightmode: ['Simulação', 'booleano em texto', 'ParseBool define sIsLifeEventLightweightModeOn quando o valor não é vazio.'],
  enablespawnerwarnings: ['Diagnóstico', 'presença', 'Ativa ObjectSpawner.EnableSpawnerWarnings.'],
  opportunitiesvalidation: ['Diagnóstico', 'on', 'Ativa OpportunityManager.sDoValidation quando o valor é on, ignorando caixa na comparação.'],
  savednphistory: ['Diagnóstico', 'presença', 'Ativa DreamsAndPromisesManager.sSaveHistory.'],
  assertonretestingdnpnodes: ['Diagnóstico', 'presença', 'Ativa sAssertWhenRetestingRemovesNodes em DreamsAndPromisesManager.'],
  verifydnpui: ['Diagnóstico', 'presença', 'Ativa a verificação de UI em alterações de DreamsAndPromisesModel.'],
  scripterroraction: ['Diagnóstico', 'texto', 'Repassado a ScriptErrorWindow.SetDefaultAction; o conjunto de ações não foi validado em execução.'],
  localchallengetest: ['Diagnóstico', 'presença', 'Altera ramos de reconciliação e manifesto de desafios locais.'],
  soaktest: ['Diagnóstico', 'presença', 'Consultado no registro de instanciação de Sims.'],
  soaknsave: ['Diagnóstico', 'uint opcional em segundos', 'Cria AutoSave após a carga. Vazio ou inválido usa 3600. Simulate escolhe StopWatch.TickStyles.Seconds=5, altera SaveName e chama SaveGame; cadência real e pausas ainda não foram testadas.'],
  createobjectdefault: ['Diagnóstico', 'lista separada por vírgulas', 'Configura a lista sMedatorInstances do comando de criação de objetos do terreno.'],
  ccinstall: ['Conteúdo', 'texto/lista do fluxo de conteúdo', 'Seleciona instalação de conteúdo e a interface correspondente. O protocolo completo de valores não foi testado.'],
  ccuninstall: ['Conteúdo', 'texto/lista do fluxo de conteúdo', 'Seleciona desinstalação de conteúdo. O protocolo completo de valores não foi testado.'],
  ccenable: ['Conteúdo', 'texto do fluxo de conteúdo', 'Seleciona habilitação/desabilitação de conteúdo.'],
  ccinstautoclose: ['Conteúdo', 'presença', 'Chama IContentManagerModel.Exit quando a instalação termina.'],
  ignoremods: ['Conteúdo', 'presença', 'Evita o ramo de inclusão do Resource.cfg de Mods.'],
  nocc: ['Conteúdo', 'presença', 'Consultado na configuração do serviço de conteúdo instalado.'],
  simwhileminimized: ['Simulação', 'booleano', 'Evita acrescentar a máscara de bloqueio 2 do relógio pelo evento de minimização examinado; padrão local false. Não ignora todos os motivos de pausa.'],
  simulatorrandomseed: ['Simulação', 'inteiro', 'Semente numérica consultada na inicialização do simulador.'],
  campos: ['Câmera', 'x,y,z', 'Vetor de posição; cruzado entre código nativo e restauração da câmera gerenciada.'],
  camtarget: ['Câmera', 'x,y,z', 'Vetor do alvo; usado com campos para SetPositionAndTarget.'],
  camfly: ['Câmera', 'texto', 'Consultado no ramo de fly-through da inicialização nativa.'],
  mt: ['Diagnóstico', 'booleano', 'Força verdadeiro o indicador de multithreading consultado em 0xec9c8e.'],
  st: ['Diagnóstico', 'booleano', 'Força falso o indicador de multithreading consultado em 0xec9cab.'],
  sp: ['Diagnóstico', 'booleano', 'Seleciona afinidade de processo com um único bit de CPU em 0xec9c2d.'],
  gameflow: ['Inicialização', 'tipo gerenciado,assembly', 'Substitui o tipo de gameflow; padrão nativo Sims3.Gameplay.Gameflow,Sims3GameplaySystems.'],
  allscripts: ['Inicialização', 'diretório', 'Raiz de fallback dos conjuntos de scripts. systemscripts e gameplayscripts podem substituí-la por conjunto.'],
  systemscripts: ['Inicialização', 'diretório', 'Raiz usada para scripts.package e simcore.package; sem valor próprio, usa allscripts ou a raiz recebida pelo carregador.'],
  gameplayscripts: ['Inicialização', 'diretório', 'Raiz usada para gameplay.package e Gameplay/GameplayData.package. Outro consumidor também a usa para Jazz/JazzData.package.'],
  script: ['Diagnóstico', 'nome de classe', 'Seleciona o nome do script do caminho de testes; padrão TestObjects.SimulationTest. Não foi validada a execução de uma classe própria.'],
  simtest: ['Diagnóstico', 'presença', 'Ativa o indicador nativo de teste em 0x11FFBDC. Não comprova um modo de servidor multiplayer.'],
  norender: ['Vídeo', 'presença', 'Seleciona um desvio que altera configuração do renderer via 0x6E8410/0x6E8430. Não foi provado um servidor sem UI ou Direct3D.'],
  rendernofill: ['Vídeo', 'presença', 'Grava true no campo +0x276 do renderer. O efeito visual completo e o ganho de desempenho não foram medidos.'],
  disableingameads: ['Conteúdo', 'booleano', 'Junto de Impressions/Disable, controla um campo de habilitação do serviço de anúncios na inicialização. Não comprova bloqueio de todos os serviços online.'],
  gameplay: ['Inicialização', 'caminho/texto', 'Override do caminho de gameplay consultado por Environment e pelo motor nativo.'],
  resetoptions: ['Diagnóstico', 'presença', 'Seleciona a redefinição de opções na configuração de vídeo/dispositivo.'],
  defaultresolution: ['Vídeo', 'texto de resolução', 'Config compartilhada de resolução padrão; também consultada pela UI.'],
  casrendertargetsize: ['Vídeo', 'inteiro', 'Tamanho da textura usado em CASLogic.SetDefaultBuilderValues.'],
};
function groupFor(name) {
  const key=name.toLowerCase(); if(curated[key]) return curated[key][0];
  if(/^(assets|data$|code|worldfiles|installed|exportbin|dbcache|override)/i.test(name)) return 'Recursos';
  if(/(render|shadow|texture|lod|fog|clipplane|resolution|cull|light|rtt|fsaalevel|aniso|trilinear|pixels|terrain|objecthiding|waterreflection|paint|swarm)/i.test(name)) return 'Vídeo';
  if(/(sound|music|voice|ambient|audio|focusmute)/i.test(name)) return 'Áudio';
  if(/(camera|scrolling|invert)/i.test(name)) return 'Câmera';
  if(/(video)/i.test(name)) return 'Gravação';
  if(/(script|pathplan|sim|avoidance|stroller|inactiveidle)/i.test(name)) return 'Simulação';
  return 'Internos';
}
function build() {
  if(managed.coverage.some(c=>!c.complete)) throw new Error('Managed method coverage incomplete');
  const reviewed=read('native-reviewed.json');
  if(reviewed.sha256!==native.sha256) throw new Error('Native artifact identity mismatch');
  const map=new Map();
  function entry(name) {
    const key=name.toLowerCase(); let e=map.get(key);
    if(!e) { e={name,spellings:[],group:groupFor(name),readTypes:[],syntax:curated[key]?.[1]||null,purpose:curated[key]?.[2]||null,runtimeVerified:['worldfile','w'].includes(key),native:[],managed:[]}; map.set(key,e); }
    if(!e.spellings.includes(name))e.spellings.push(name); return e;
  }
  for(const c of native.calls.filter(c=>c.section==='Config'&&c.name)) {
    const e=entry(c.name); if(!e.readTypes.includes(c.type))e.readTypes.push(c.type);
    e.native.push({va:c.va,api:c.api,type:c.type,path:c.path,resolution:c.resolution});
  }
  for(const c of reviewed.entries) { const e=entry(c.name); if(!e.readTypes.includes(c.type))e.readTypes.push(c.type); e.native.push(c); }
  for(const f of managed.flags) {
    const e=entry(f.literal); if(f.literal==='worldFile'||f.literal==='editInGameMode')e.name=f.literal;
    for(const c of managed.calls.filter(c=>f.calls.includes(c.id)))e.managed.push({assembly:c.assembly,method:c.method,token:c.methodToken,ilOffset:c.ilOffset,api:c.target.method,source:c.source,line:c.sourceLine,queryId:c.id});
  }
  const entries=[...map.values()].sort((a,b)=>a.name.localeCompare(b.name,'en'));
  const otherIni=native.calls.filter(c=>c.name&&c.section&&c.section!=='Config');
  const unresolved=native.calls.filter(c=>(!c.name||!c.section)&&!reviewed.entries.some(r=>r.call===c.va));
  const result={schemaVersion:1,created:'2026-10-30',artifact:native.artifact,sha256:native.sha256,scope:'Literal query names in the native Config accessors and ten extracted managed assemblies, plus explicitly reviewed finite key tables. Native coverage is partial; not all flags have been executed.',summary:{names:entries.length,nativeNames:entries.filter(e=>e.native.length).length,managedNames:entries.filter(e=>e.managed.length).length,managedExactSpellings:managed.flags.length,nativeCallsites:native.calls.length,managedCallsites:managed.summary.queryCalls,managedMethods:managed.summary.methods,managedBodies:managed.summary.bodies,managedAssemblies:managed.summary.assemblies,families:reviewed.families.length},entries,families:reviewed.families,otherIni,unresolvedNative:unresolved,managedCoverage:managed.coverage,limitations:['Native E8/E9 scanning and local trace do not establish full instruction-boundary, control-flow, indirect-call or reachability coverage.','Native unresolved calls are retained, including forwarding APIs, generated indexed names and other INI sections.','Managed method-body coverage is complete for these ten exact extracted DLLs and recognized query APIs; reflection and other packages/mods are outside scope.','CLI values overwrite the Config namespace after INI loading. A reader found in Config may still depend on another condition before it executes.','Only worldFile with an existing .sims3 save and w were previously validated in real game execution. No other switch was run during this inventory.']};
  fs.writeFileSync(path.join(out,'catalog.json'),JSON.stringify(result,null,2)+'\n');
  const quote=s=>'"'+String(s??'').replaceAll('"','""')+'"';
  fs.writeFileSync(path.join(out,'catalog.csv'),'\ufeff'+[['nome','grafias','grupo','tipo_de_leitura','sintaxe_conhecida','finalidade_revisada','runtime_validado','enderecos_nativos','metodos_gerenciados'],...entries.map(e=>[e.name,e.spellings.join(' / '),e.group,e.readTypes.join('/'),e.syntax,e.purpose,e.runtimeVerified,e.native.map(c=>c.va||c.call).join(' / '),e.managed.map(c=>`${c.assembly}:${c.token}:${c.ilOffset}:${c.method}`).join(' / ')])].map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n');
  const md=[];
  md.push('# Argumentos do TS3W.exe — catálogo extraído do jogo','',`Análise de 30/10/2026. **${entries.length} nomes distintos**, reunindo consultas nativas e gerenciadas, e **${reviewed.families.length} famílias de nomes indexados**. Grafias que diferem só em caixa são agrupadas.`, '',
    '**Escopo:** esta é a lista de nomes recuperados do executável local e dos dez assemblies extraídos. A cobertura gerenciada foi verificada integralmente; a nativa inclui consultas diretas e tabelas revisadas, com lacunas explicitadas no fim. Não é uma alegação de que todas as opções funcionam nesta instalação nem de que não existam outros nomes dinâmicos.', '',
    'Aplicação prática e decisões para o mod: [MULTIPLAYER-OPTIONS.md](MULTIPLAYER-OPTIONS.md).','',
    '## Uso que já funcionou','', '```text','TS3W.exe -w -worldFile:"Sunset Valley.sims3"','```','',
    'Somente `worldFile` com um save existente e `w` possuem validação anterior em execução real. Os demais resultados abaixo são estáticos; não foram ativados em massa. O autoload completo está em [DIRECT-SAVE-STARTUP.md](DIRECT-SAVE-STARTUP.md).','',
    '## Como o parser funciona','',
    '- `0x58B65B` chama `0x58CD70` com a seção `Config`, após carregar os arquivos `.ini`. Os valores da linha de comando entram nessa seção.',
    '- O parser separa chave e valor por `:` ou `=` e remove um `-` inicial. A forma comprovada com espaços é `-worldFile:"Sunset Valley.sims3"`. Não foi demonstrado que `-chave valor`, `/chave` ou `--chave` sejam equivalentes.',
    '- Os acessores normalizam nomes de seção/chave em `0x455930`, que chama `tolower` importado de MSVCR80.dll. As grafias ASCII que diferem só em caixa consultam a mesma chave. Os valores podem ter comparações próprias sensíveis à caixa.',
    '- O getter booleano `0x58AAD0` reconhece `true`, `1` e valor vazio como verdadeiro; `false` e `0` como falso. Outros consumidores apenas testam se FindSwitch retorna não nulo: nesses, escrever `:false` ainda deixa a chave presente.',
    '- Não há uma enumeração fechada de nomes no parser: ele grava pares chave/valor. Um nome só produz comportamento se algum componente o consultar. Mods e outros assemblies podem acrescentar consumidores.', '',
    '## Opções com finalidade examinada','',
    '“Presença” significa que o consumidor testa a existência da chave. A descrição se limita ao ramo examinado; condições de outros modos e recursos continuam valendo.','',
    '| Argumento | Valor / forma | Comportamento encontrado |','|---|---|---|');
  for(const e of entries.filter(e=>e.purpose))md.push(`| \`-${e.name}\` | ${e.syntax} | ${e.purpose}${e.runtimeVerified?' **Validado em execução.**':''} |`);
  md.push('', '## Inventário completo dos nomes recuperados','',
    'O tipo abaixo é o **tipo do leitor no código**, não uma promessa sobre a forma final de uso. Um leitor string pode testar apenas presença. “Sem interpretação” significa que o nome/consulta foi recuperado, mas seu efeito completo não foi decompilado; não foi inventada uma descrição a partir do nome. O JSON preserva todos os locais, enquanto esta tabela mostra o primeiro de cada origem.','');
  for(const group of [...new Set(entries.map(e=>e.group))].sort()) {
    md.push(`### ${group}`,'','| Nome / grafias | Leitura | Evidência |','|---|---|---|');
    for(const e of entries.filter(e=>e.group===group)) {
      const n=e.native[0],m=e.managed[0];
      const loc=[n?`nativo \`${n.va||n.call}\``:null,m?`${m.assembly} \`${m.token}\` ${m.ilOffset}`:null].filter(Boolean).join('; ');
      md.push(`| ${e.spellings.map(s=>'`'+s+'`').join(' / ')} | ${e.readTypes.join(', ')||'FindSwitch / configuração'} | ${loc} |`);
    }
    md.push('');
  }
  md.push('## Famílias construídas em execução','',
    '`%d` representa o número que o código formata; não deve ser digitado literalmente. As séries são consultadas sequencialmente e podem parar no primeiro índice ausente. Elas não foram expandidas para uma quantidade arbitrária de argumentos.','',
    '| Padrão | Consumidor | Condição / origem |','|---|---|---|');
  for(const f of reviewed.families)md.push(`| \`${f.pattern}\`${f.also?' e `'+f.also+'`':''} | \`${f.call}\` | ${f.note} |`);
  md.push('', 'Os 22 prefixos de assets vêm da tabela terminada em zero em `0xFFE530`. O leitor concatena `Dir` ou `Cfg%d`. Os prefixos sozinhos não foram classificados como argumentos.','',
    '## Configurações de outras seções — separadas dos argumentos','',
    'As consultas abaixo usam o mesmo serviço, mas outra seção. Não foi demonstrado que acrescentar `-nome` à linha de comando configure essas seções. Elas são mantidas como evidência sem inflar a lista de argumentos.','',
    '| Seção | Chave | Endereço |','|---|---|---|');
  const seen=new Set(); for(const c of otherIni){const k=`${c.section}:${c.name}`;if(seen.has(k))continue;seen.add(k);md.push(`| ${c.section} | \`${c.name}\` | \`${c.va}\` |`);}
  md.push('', '## Cobertura, limites e reprodução','',
    `- EXE: \`${native.artifact}\`.`, `- SHA-256: \`${native.sha256}\`.`,
    `- Nativo: ${native.calls.length} referências de chamada direta aos ${native.queryApis.length} acessores escolhidos, com mapeamento de seções PE e disassembly contextual. ${reviewed.entries.length} entradas adicionais de cópias/tabelas foram revisadas; algumas coincidem com nomes já encontrados.`,
    `- Gerenciado: ${managed.summary.methods} MethodDefs, ${managed.summary.bodies} corpos e ${managed.summary.instructions} instruções nos dez assemblies; ${managed.summary.queryCalls} consultas às APIs reconhecidas, ${managed.flags.length} grafias literais e ${managed.dynamicCalls.length} encaminhamentos dinâmicos. Todas as dez coberturas passaram por contagem de tokens, MVID e tamanhos dos corpos.`,
    '- As consultas gerenciadas dinâmicas encontradas são wrappers que recebem o nome por parâmetro. Não foram transformadas em nomes fictícios.',
    `- Permanecem ${unresolved.length} registros nativos sem resolução literal local completa. Incluem wrappers conhecidos, famílias já descritas, parâmetros genéricos de GetConfigValue e consultas de outras seções. Não são ${unresolved.length} argumentos adicionais confirmados.`,
    '- Não houve análise global de todas as chamadas indiretas, reflexão, bibliotecas nativas externas ou todos os packages/mods. Portanto a parte nativa não prova ausência de outros argumentos.',
    '- Não foram testadas alterações de conteúdo, instalação/desinstalação, redefinição de opções ou salvamento automático para produzir esta lista. Esses efeitos são descritos porque seus consumidores foram encontrados.', '',
    '### Arquivos verificáveis','',
    '- [Catálogo estruturado e limitações](artifacts/cli-arguments/catalog.json).',
    '- [CSV para filtrar no Excel](artifacts/cli-arguments/catalog.csv).',
    '- [Consultas nativas e disassembly por endereço](artifacts/cli-arguments/native-inventory.json).',
    '- [Cópias, tabelas e famílias nativas revisadas](artifacts/cli-arguments/native-reviewed.json).',
    '- [Inventário gerenciado, hashes, MVIDs e cobertura](artifacts/cli-arguments/managed-inventory.json).',
    '- [Contexto IL exato das consultas](artifacts/cli-arguments/managed-evidence.json).',
    '- [Interpretação detalhada, formatos e defaults gerenciados](artifacts/cli-arguments/managed-notes.md).',
    '- [Evidências exportadas do REA](artifacts/cli-arguments/rea-evidence.json): inspeção do SimIFace e importações PE, incluindo o tolower usado na normalização.', '',
    '### Reproduzir no ambiente deste projeto','', '```powershell',
    'node .\\scripts\\cli-native-inventory.js inventory',
    'node .\\scripts\\cli-native-inventory.js augment',
    'node .\\scripts\\cli-managed-inventory.js build',
    'node .\\scripts\\cli-managed-inventory.js validate',
    'node .\\scripts\\cli-catalog.js build',
    'node .\\scripts\\cli-catalog.js validate',
    '```','',
    'Os scripts usam Node, dumpbin e ILDASM já instalados; não executam o TS3W.exe. Caminhos e hash são específicos desta instalação. Os dumps ficam em artifacts/cli-arguments. Nenhuma dependência adicional foi instalada.','');
  // Keep the historical Portuguese report local. The public guide is maintained in English.
  fs.writeFileSync(path.join(out,'TS3W-ARGUMENTS.generated.md'),md.join('\n'));
  console.log(JSON.stringify(result.summary));
}
if (process.argv[2] === 'validate') {
  const assert=require('node:assert/strict'),crypto=require('node:crypto');
  const result=read('catalog.json'),b=fs.readFileSync(result.artifact);
  assert.equal(crypto.createHash('sha256').update(b).digest('hex'),result.sha256);
  const pe=b.readUInt32LE(0x3c),opt=pe+24,base=b.readUInt32LE(opt+28),st=opt+b.readUInt16LE(pe+20);
  const sections=Array.from({length:b.readUInt16LE(pe+6)},(_,i)=>{const p=st+i*40;return {rva:b.readUInt32LE(p+12),raw:b.readUInt32LE(p+20),size:b.readUInt32LE(p+16)};});
  const off=addr=>{const s=sections.find(s=>addr>=base+s.rva&&addr<base+s.rva+s.size);assert.ok(s);return s.raw+addr-base-s.rva;};
  for(const c of native.calls){const p=off(Number(c.va));assert.equal(b[p],0xe8);assert.equal(Number(c.va)+5+b.readInt32LE(p+1),Number(c.api));assert.ok(fs.existsSync(path.join(root,c.path)));}
  assert.equal(new Set(result.entries.map(e=>e.name.toLowerCase())).size,result.summary.names);
  assert.equal(result.entries.length,result.summary.names);
  assert.equal(result.entries.filter(e=>e.native.length).length,result.summary.nativeNames);
  assert.ok(result.entries.every(e=>e.native.length||e.managed.length));
  assert.ok(result.managedCoverage.every(c=>c.complete));
  const md=fs.readFileSync(path.join(root,'TS3W-ARGUMENTS.md'),'utf8');
  assert.ok(md.includes(`**${result.summary.names} distinct names**`));
  for(const e of result.entries) for(const s of e.spellings) assert.ok(md.includes('`'+s+'`'),`Missing ${s}`);
  assert.equal(result.entries.filter(e=>e.runtimeVerified).map(e=>e.name.toLowerCase()).sort().join(','),'w,worldfile');
  const parse=require('node:child_process').spawnSync(process.execPath,[path.join(root,'scripts/cli-native-inventory.js'),'resolve','0x5ec539','0x58aba0'],{encoding:'utf8',windowsHide:true});
  assert.equal(parse.status,0); assert.equal(JSON.parse(parse.stdout).arguments[0].string.text,'Config');
  console.log(JSON.stringify({validated:true,nativeCallTargets:native.calls.length,names:result.summary.names,families:result.families.length,managedAssemblies:result.managedCoverage.length,checks:'EXE SHA256, E8 targets and PE mapping, disassembly files, names and counts, Markdown coverage, runtime-status boundary, ret/newline parser regression'}));
} else if (process.argv[2] === 'build') build();
else if (process.argv[2] === 'review-managed') {
  for (const flag of managed.flags) {
    const calls = managed.calls.filter(c => flag.calls.includes(c.id));
    console.log(JSON.stringify({ name:flag.literal, calls: calls.map(c => ({method:c.method,token:c.methodToken,offset:c.ilOffset,api:c.target.method,effects:c.usage.nearbyEffects.slice(0,3)})) }));
  }
} else if (process.argv[2] === 'method') {
  const target = process.argv[3];
  const methods = evidence.methods.filter(m => m.method.includes(target));
  for (const m of methods) console.log(JSON.stringify(m).slice(0,12000));
} else if (process.argv[2] === 'flag-context') {
  for (const c of managed.calls.filter(c => c.argument.value === process.argv[3])) {
    const at = c.context.findIndex(x => x.offset === c.ilOffset);
    console.log(JSON.stringify({name:c.argument.value,method:c.method,context:c.context.slice(at,at+20)}));
  }
} else if (process.argv[2] === 'native-short') {
  for (const c of native.calls.filter(c => c.section === 'Config' && c.name)) console.log(JSON.stringify({name:c.name,type:c.type,va:c.va,default:c.arguments.at(-1)}));
} else throw new Error('Use review-managed, method <substring>, native-short');
