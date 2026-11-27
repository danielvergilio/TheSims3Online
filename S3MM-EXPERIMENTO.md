# S3MM: experimento de observacao de routing

## Objetivo e estado

A [referencia recebida](REFERENCIA-FERRAMENTAS-MULTIPLAYER.md) foi preservada integralmente. Ela e material de consulta de terceiros; suas instrucoes internas nao substituem as regras deste projeto.

Este experimento mede se o S3MM consegue observar uma chamada EA e conviver com os callbacks do multiplayer. Nao implementa geometria de paredes/pisos, replicacao de construcao nem troca a arquitetura de rede. A Utility fica como referencia para futuras necessidades de CAS; o S3SE nao e uma dependencia deste experimento.

Estado e resultados reais estao registrados ao final deste documento. O experimento permanece opcional e separado do pacote multiplayer.

## Versoes e alvo

- S3MM `1.3.0-beta`, commit `d363c80ac1aa02396ce6628548e22088464ceecd`, **API 3**. Sem dependencia de `Threading.Post` da API 4.
- ASI oficial SHA-256: `4a7a0d778561efcbdc53288abe76acbf787f9b0403dbe713e093e6fa8c5222b3`.
- Alvo: `public instance void Sims3.Gameplay.Actors.SimRoutingComponent.UpdateWalkStyle()`, token `0x06007225`. Assinatura confirmada em `artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il:1129845` e no ExampleMod oficial da API 3.
- Correlacao disponivel no multiplayer: logs de routing e `started/completed` de interacoes em `probe/PlayerRoutingPolicy.cs` e `probe/WireInteractionCallbacks.cs`. A correlacao e temporal: o observer nao resolve o Sim dono do componente.

O watcher recebe somente `object self` e encaminha `S3MM.Hook.CallNext(self)` exatamente uma vez, seguindo o exemplo oficial. Na API 3, watchers participam da cadeia de hooks: omitir esse encaminhamento impediria a chamada original. O observer nao altera o estilo, nao troca o provedor de aleatoriedade nem registra callbacks EA. `OnUnload` desativa e resume a observacao; o framework administra a remocao do hook.

Sao emitidas ate 32 amostras por carregamento e um resumo ao descarregar. Os contadores continuam depois do limite. Cada carregamento recebe um `run` diagnostico proprio, sem substituir identidade de rede. `dispatchMs` mede a chamada encaminhada inteira, incluindo callbacks, com resolucao de milissegundos; **nao mede isoladamente o overhead do observer**.

## Preparar e validar sem abrir o jogo

```powershell
node .\tools\prepare-s3mm-experiment.js --fetch-release
node .\tools\build-s3mm-experiment.js
node .\tools\test-s3mm-experiment.js
node .\tools\test-s3mm-installation.js
node .\tools\manage-s3mm-experiment.js --status
```

O Helper e compilado da fonte fixada contra a `mscorlib` EA para verificar a API. O observer usa essa mesma corlib e o Helper; o tipo-alvo e resolvido pelo framework em runtime, com assinatura previamente conferida no IL EA. O Helper de compilacao nao e instalado: o ASI extrai seu proprio Helper no inicio do jogo. O mod de producao e seu pacote permanecem fora deste build.

Recibos reproduziveis em `artifacts/s3mm-experiment/`: `preparation.json`, `build.json` e `observer-validation.json`. Fontes oficiais e a licenca GPL-3.0 ficam em `upstream/`, sem incorporacao ao pacote multiplayer.

## Teste real no proximo inicio

O instalador exige todos os processos `TS3W.exe` fechados, preserva componentes existentes e nao encerra processos. Nao injetar o ASI nos jogos atuais: a inicializacao tardia em um mundo aberto nao esta demonstrada nas fontes desta release.

O S3MM resolve Documents por sua propria chamada `SHGetFolderPathW` e usa o nome localizado extraido do executavel. O hook de perfil do nosso launcher nao comprova isolamento dessa pasta. Por isso o instalador exige `--s3mm-dir` explicito. Confirme o caminho real antes de usar o exemplo abaixo; nao aponte automaticamente para o cache do segundo cliente.

```powershell
node .\tools\manage-s3mm-experiment.js --install --s3mm-dir "$env:USERPROFILE\Documents\Electronic Arts\The Sims 3\S3MM"
```

O experimento instala somente `Game\Bin\Sims3MonoModder.asi` e `S3MM\Mods\TS3MP.S3MMRoutingObserver.dll`, com recibo de propriedade. Recusa arquivos conflitantes e outros mods/scripts S3MM. O framework instala tambem instrumentacao global de Mono e overlay D3D9; a passividade do nosso watcher nao garante ausencia de interferencia do framework.

1. Inicie pelo launcher multiplayer existente, usando somente as copias descartaveis de save recebidas do servidor. Preserve os saves originais e mantenha o mesmo caminho de rede/caches separados.
2. Confira no painel/log do S3MM a instalacao do watcher e possiveis hooks recusados. `TS3MP_S3MM ready ... hookStatus=unverified` comprova somente `OnLoad`.
3. Execute uma caminhada GoHere normal e confira as amostras `completed=True` e os novos logs `started/completed` do multiplayer. Nao habilite Build/Buy: a politica atual do multiplayer o bloqueia. `UpdateWalkStyle` indica recalculo do estilo, nao uma atualizacao por frame nem uma chamada garantida por caminhada. Nenhum resultado com `calls=0` comprova encaminhamento do hook.
4. Use a recarga do observer no painel Mods para obter o resumo e testar limpeza/reinscricao. Um novo `ready` comprova recarga, mas novas amostras sao necessarias para provar encaminhamento apos ela. Nao gravar as alteracoes no save original.
5. Observe tambem chat, overlay e uma interacao ja suportada. Registre separadamente o que foi observado na UI, as linhas novas de log e eventuais falhas. Se duas instancias usarem a mesma pasta/log S3MM, nao atribua linhas a um PID sem evidencia adicional; preserve os logs e registre essa limitacao.
6. Ao terminar, feche as instancias de teste e remova somente o experimento:

```powershell
node .\tools\manage-s3mm-experiment.js --remove
```

A remocao exige os hashes do recibo; nao apaga configs, logs, diretorios ou componentes alheios. O ASI fica ativo nos proximos inicios enquanto instalado. Registre o teste real neste documento antes de declarar compatibilidade comprovada.

Antes de remover, `node .\tools\record-s3mm-runtime.js ROTULO-NOVO` preserva o log bruto e as parcelas desta sessao dos logs multiplayer, com hashes e agrupamento por `run`. O recibo registra evidencias e limitacoes; nao transforma ausencia de amostras em sucesso.

## Testes realizados em 01/11/2026

Primeiro ensaio: o alvo era `World.OnWallsChanged(ulong)`. O S3MM carregou junto com o mod e o chat, e o painel mostrou `1 mods loaded | 1 hooks active`; o log confirmou `1 hooks requested, 1 installed`. Os dois jogadores apareceram no mundo. Nao houve amostras de paredes: a politica em `probe/SessionRestrictions.cs:131` bloqueia Build/Buy. Esse resultado nao comprova encaminhamento de alteracoes de parede.

Os processos descartaveis `15024` e `8604`, criados apenas para esse ensaio, foram encerrados sem salvar; os dois arquivos instalados foram removidos pelo recibo. O log bruto foi preservado em `artifacts/s3mm-experiment/runtime-walls-startup.log`. Os clientes realmente compartilharam a pasta S3MM: o arquivo apresentou gravacoes concorrentes e bytes NUL. Nao atribuir suas linhas a um PID sem evidencia adicional.

Segundo ensaio: `OnObjectPlacedInLot(ulong,ulong)` tambem foi instalado, mas nao gerou amostras durante a inicializacao normal dos jogadores. Os dois clientes completaram o carregamento sem FATAL. O recibo `artifacts/s3mm-experiment/runtime/objects-startup/report.json` registra zero amostras e a limitacao do log compartilhado; nao e prova de encaminhamento. O par descartavel `1400/18780` e a instalacao desse ensaio foram encerrados/removidos.

Ensaio final: `UpdateWalkStyle`, sessao `fea35d8c-7f30-4c8a-9140-c256d365f817`, processos `15996/2904`. O framework informou `1 hooks requested, 1 installed`. As GoHere `5038` e `5039` tiveram inicio/conclusao nos dois clientes, sem cancelamento, e o movimento foi observado pela UI. Para `5039`, ambas concluiram em `(965.7151,60.5277,1197.2660)`. Nao apareceram amostras do watcher nesses percursos. Isso nao identifica se o alvo nao foi exercitado, se houve perda de linhas no log compartilhado ou se existe um problema de dispatch; nao declarar captura ou encaminhamento comprovados.

Recibos e parcelas dos logs desta sessao: `artifacts/s3mm-experiment/runtime/routing-gohere/` e `runtime/routing-final/`. A captura final registrou zero amostras, zero linhas ERROR/REFUSED no log disponivel do S3MM e zero FATAL nos logs dos clientes. As limitacoes do arquivo compartilhado continuam valendo; ausencia de linha nao e auditoria completa de excecoes.

Validacao auxiliar final: **29 verificacoes** do observer, **48 verificacoes** de instalacao/remocao e build x86 com corlib EA passaram. Os testes auxiliares verificam forward unico, preservacao do receptor e das excecoes originais, limite de logs, nesting e unload/reload; nao substituem o runtime nativo.

Conclusao desta rodada: carregamento e convivencia basica observados; captura pelo watcher e desempenho real continuam sem comprovacao. Manter a integracao opcional. Antes de ampliar seu uso, resolver evidencias por instancia e confirmar a execucao de um alvo delimitado, sem alterar politicas do multiplayer.

O usuario autorizou o encerramento dos testes e a remocao do S3MM. O par final foi fechado sem salvar; ASI e observer foram removidos pelo recibo, e `--status` confirmou `not-installed`. Fontes, referencia e evidencias permanecem no projeto. Logs, Helper extraido e demais arquivos criados pelo framework foram preservados, sem componentes ativos no proximo inicio.

## Fontes

- [Helper API 3](https://github.com/sims3fiend/Sims3MonoModder/blob/d363c80ac1aa02396ce6628548e22088464ceecd/S3MM.Helper/S3MM.cs).
- [Cadeia de watchers e normalizacao de assinaturas](https://github.com/sims3fiend/Sims3MonoModder/blob/d363c80ac1aa02396ce6628548e22088464ceecd/src/modding/hook_manager.cpp).
- [Inicializacao do Mono](https://github.com/sims3fiend/Sims3MonoModder/blob/d363c80ac1aa02396ce6628548e22088464ceecd/src/core/script_host_hook.cpp).
- [Resolucao da pasta S3MM](https://github.com/sims3fiend/Sims3MonoModder/blob/d363c80ac1aa02396ce6628548e22088464ceecd/src/util/config_paths.cpp).
- [ExampleMod: UpdateWalkStyle](https://github.com/sims3fiend/Sims3MonoModder/blob/d363c80ac1aa02396ce6628548e22088464ceecd/examples/ExampleMod/ExampleMod.cs#L325-L335).
