<!-- project-agility-rule -->
Regra permanente: agir com agilidade, evitar overengineering, reutilizar o existente e validar de forma focada; aprofundar com REA/Ghidra apenas quando necessário. Consulte AGENTS.md e NRAAS-CONSULTA.md na raiz do projeto.

# Argumentos do TS3W.exe — catálogo extraído do jogo

Análise de 30/10/2026. **239 nomes distintos**, reunindo consultas nativas e gerenciadas, e **24 famílias de nomes indexados**. Grafias que diferem só em caixa são agrupadas.

**Escopo:** esta é a lista de nomes recuperados do executável local e dos dez assemblies extraídos. A cobertura gerenciada foi verificada integralmente; a nativa inclui consultas diretas e tabelas revisadas, com lacunas explicitadas no fim. Não é uma alegação de que todas as opções funcionam nesta instalação nem de que não existam outros nomes dinâmicos.

Aplicação prática e decisões para o mod: [OPCOES-MULTIPLAYER.md](OPCOES-MULTIPLAYER.md).

## Uso que já funcionou

```text
TS3W.exe -w -worldFile:"Sunset Valley.sims3"
```

Somente `worldFile` com um save existente e `w` possuem validação anterior em execução real. Os demais resultados abaixo são estáticos; não foram ativados em massa. O autoload completo está em [ABRIR-DIRETO-NO-SAVE.md](ABRIR-DIRETO-NO-SAVE.md).

## Como o parser funciona

- `0x58B65B` chama `0x58CD70` com a seção `Config`, após carregar os arquivos `.ini`. Os valores da linha de comando entram nessa seção.
- O parser separa chave e valor por `:` ou `=` e remove um `-` inicial. A forma comprovada com espaços é `-worldFile:"Sunset Valley.sims3"`. Não foi demonstrado que `-chave valor`, `/chave` ou `--chave` sejam equivalentes.
- Os acessores normalizam nomes de seção/chave em `0x455930`, que chama `tolower` importado de MSVCR80.dll. As grafias ASCII que diferem só em caixa consultam a mesma chave. Os valores podem ter comparações próprias sensíveis à caixa.
- O getter booleano `0x58AAD0` reconhece `true`, `1` e valor vazio como verdadeiro; `false` e `0` como falso. Outros consumidores apenas testam se FindSwitch retorna não nulo: nesses, escrever `:false` ainda deixa a chave presente.
- Não há uma enumeração fechada de nomes no parser: ele grava pares chave/valor. Um nome só produz comportamento se algum componente o consultar. Mods e outros assemblies podem acrescentar consumidores.

## Opções com finalidade examinada

“Presença” significa que o consumidor testa a existência da chave. A descrição se limita ao ramo examinado; condições de outros modos e recursos continuam valendo.

| Argumento | Valor / forma | Comportamento encontrado |
|---|---|---|
| `-allscripts` | diretório | Raiz de fallback dos conjuntos de scripts. systemscripts e gameplayscripts podem substituí-la por conjunto. |
| `-AssertOnRetestingDnPNodes` | presença | Ativa sAssertWhenRetestingRemovesNodes em DreamsAndPromisesManager. |
| `-autonomy` | texto; off é usado pelo próprio jogo | Repassado a SetAutonomy; quando não vazio também evita restaurar a opção salva em AutonomyManager.Startup. |
| `-camfly` | texto | Consultado no ramo de fly-through da inicialização nativa. |
| `-campos` | x,y,z | Vetor de posição; cruzado entre código nativo e restauração da câmera gerenciada. |
| `-camtarget` | x,y,z | Vetor do alvo; usado com campos para SetPositionAndTarget. |
| `-cas` | presença | Sem worldFile, MainMenuState usa buildMode_test_venkat.world. Só essa consulta não comprova uma entrada direta no editor CAS; a existência do mundo de teste não foi confirmada. |
| `-CASRenderTargetSize` | inteiro | Tamanho da textura usado em CASLogic.SetDefaultBuilderValues. |
| `-ccenable` | texto do fluxo de conteúdo | Seleciona habilitação/desabilitação de conteúdo. |
| `-ccinstall` | texto/lista do fluxo de conteúdo | Seleciona instalação de conteúdo e a interface correspondente. O protocolo completo de valores não foi testado. |
| `-ccinstautoclose` | presença | Chama IContentManagerModel.Exit quando a instalação termina. |
| `-ccuninstall` | texto/lista do fluxo de conteúdo | Seleciona desinstalação de conteúdo. O protocolo completo de valores não foi testado. |
| `-createObjectDefault` | lista separada por vírgulas | Configura a lista sMedatorInstances do comando de criação de objetos do terreno. |
| `-DebugCrapUi` | presença | Seleciona a interface CASPetCreationDEBUG em ramos de CAS. |
| `-DebugLoadScreen` | presença | Habilita campos de depuração da tela interativa quando as condições dessa tela são atendidas. Não elimina a carga do mundo. |
| `-DefaultResolution` | texto de resolução | Config compartilhada de resolução padrão; também consultada pela UI. |
| `-defaultWorld` | nome do mundo | Altera a escolha padrão do mundo nos menus; não equivale ao autoload de um save. |
| `-disableInGameAds` | booleano | Junto de Impressions/Disable, controla um campo de habilitação do serviço de anúncios na inicialização. Não comprova bloqueio de todos os serviços online. |
| `-disablestoryprogression` | presença | Impede Initialize de chamar SetMode(Enabled). A instância nova começa no modo 0/Disabled. Não bloqueia chamadas posteriores da UI ou de comandos a SetMode. |
| `-editInGameMode` | booleano/presença conforme consumidor | Marca o modo de edição no jogo; também é consultado no registro de comandos e habilitação de testing cheats. |
| `-eigpauseoverride` | presença | Permite passar pela restrição de pausa de editInGameMode em SetGameSpeed. |
| `-enableCABEditing` | presença | Seleciona um ramo de depuração de partes do Sim no CAS. |
| `-enableLifeEventLightweightMode` | booleano em texto | ParseBool define sIsLifeEventLightweightModeOn quando o valor não é vazio. |
| `-enableLifeEvents` | booleano em texto | ParseBool define sIsLifeEventManagerEnabled quando o valor não é vazio. |
| `-enableLifeEventSharing` | booleano em texto | ParseBool define sIsLifeEventSharingEnabled quando o valor não é vazio. |
| `-enablespawnerwarnings` | presença | Ativa ObjectSpawner.EnableSpawnerWarnings. |
| `-f` | presença | Solicita tela cheia; é consultado antes de w. |
| `-ForceShowSaveDialog` | presença | Força o ramo de escolha do nome no salvamento síncrono. |
| `-gameflow` | tipo gerenciado,assembly | Substitui o tipo de gameflow; padrão nativo Sims3.Gameplay.Gameflow,Sims3GameplaySystems. |
| `-gameplay` | caminho/texto | Override do caminho de gameplay consultado por Environment e pelo motor nativo. |
| `-gameplayscripts` | diretório | Raiz usada para gameplay.package e Gameplay/GameplayData.package. Outro consumidor também a usa para Jazz/JazzData.package. |
| `-hideTNS` | presença ou texto | Define NotificationManager.mSuppress; somente o texto exato false desativa a supressão quando a chave está presente. |
| `-ignoreMods` | presença | Evita o ramo de inclusão do Resource.cfg de Mods. |
| `-l` | identificador de idioma | Override de idioma consultado na localização e no áudio; valores aceitos dependem dos recursos instalados. |
| `-localChallengeTest` | presença | Altera ramos de reconciliação e manifesto de desafios locais. |
| `-MT` | booleano | Força verdadeiro o indicador de multithreading consultado em 0xec9c8e. |
| `-nocc` | presença | Consultado na configuração do serviço de conteúdo instalado. |
| `-nodialogs` | presença | Define ModalDialog.EnableModalDialogs pela ausência da opção. Altera todos os diálogos modais atingidos por esse mecanismo. |
| `-NoGameEntry` | presença | Faz GameEntryLive retornar falso, sujeito às demais condições do método. Não seleciona um save. |
| `-nomusic` | booleano | Zera o canal de música durante a configuração de áudio. |
| `-NoPlayFlow` | presença | Faz PlayFlowEnabled retornar falso, sujeito às demais condições do método. |
| `-NoRender` | presença | Seleciona um desvio que altera configuração do renderer via 0x6E8410/0x6E8430. Não foi provado um servidor sem UI ou Direct3D. |
| `-nosound` | booleano | Desabilita áudio no ramo de inicialização que consulta esta opção. |
| `-opportunitiesvalidation` | on | Ativa OpportunityManager.sDoValidation quando o valor é on, ignorando caixa na comparação. |
| `-r` | larguraxaltura | Resolução; parser nativo usa %ux%u, por exemplo 1280x720. |
| `-RenderNoFill` | presença | Grava true no campo +0x276 do renderer. O efeito visual completo e o ganho de desempenho não foram medidos. |
| `-resetOptions` | presença | Seleciona a redefinição de opções na configuração de vídeo/dispositivo. |
| `-SaveDnPHistory` | presença | Ativa DreamsAndPromisesManager.sSaveHistory. |
| `-saveInGameMode` | booleano | Ramo de salvamento no modo de edição, usado pelo código nativo. |
| `-script` | nome de classe | Seleciona o nome do script do caminho de testes; padrão TestObjects.SimulationTest. Não foi validada a execução de uma classe própria. |
| `-ScriptErrorAction` | texto | Repassado a ScriptErrorWindow.SetDefaultAction; o conjunto de ações não foi validado em execução. |
| `-season` | nome do enum Season | Se a conversão for válida e diferir da estação atual, chama ForceStartSeason. Requer o sistema de estações. |
| `-showVacationWorlds` | presença | Consultado na filtragem de mundos de férias na lista do menu. |
| `-simtest` | presença | Ativa o indicador nativo de teste em 0x11FFBDC. Não comprova um modo de servidor multiplayer. |
| `-SimulatorRandomSeed` | inteiro | Semente numérica consultada na inicialização do simulador. |
| `-SimWhileMinimized` | booleano | Evita acrescentar a máscara de bloqueio 2 do relógio pelo evento de minimização examinado; padrão local false. Não ignora todos os motivos de pausa. |
| `-soaknsave` | uint opcional em segundos | Cria AutoSave após a carga. Vazio ou inválido usa 3600. Simulate escolhe StopWatch.TickStyles.Seconds=5, altera SaveName e chama SaveGame; cadência real e pausas ainda não foram testadas. |
| `-soaktest` | presença | Consultado no registro de instanciação de Sims. |
| `-SP` | booleano | Seleciona afinidade de processo com um único bit de CPU em 0xec9c2d. |
| `-speed` | inteiro ou nome de GameSpeed | InWorldState tenta converter inteiro ou enum. Sua presença impede mudanças de velocidade em SetGameSpeed no contexto Gameplay=1; não bloqueia genericamente User=2 ou todos os contextos. |
| `-ST` | booleano | Força falso o indicador de multithreading consultado em 0xec9cab. |
| `-systemscripts` | diretório | Raiz usada para scripts.package e simcore.package; sem valor próprio, usa allscripts ou a raiz recebida pelo carregador. |
| `-tutorial` | on ou off | Força as dicas de tutorial. Na ausência, consulta a opção EnableTutorial. |
| `-tutorialIntro` | on ou off | on faz Completed retornar falso; off retorna verdadeiro. Na ausência, consulta EnableIntroTutorial. Não controla os vídeos da abertura. |
| `-verifyDnPUI` | presença | Ativa a verificação de UI em alterações de DreamsAndPromisesModel. |
| `-w` | presença | Solicita modo em janela. Validado no autoload. **Validado em execução.** |
| `-worldFile` | nome.sims3 ou arquivo de mundo | Carrega o save pelo fluxo interno de MainMenuState.Startup; a forma com save foi validada em execução. **Validado em execução.** |

## Inventário completo dos nomes recuperados

O tipo abaixo é o **tipo do leitor no código**, não uma promessa sobre a forma final de uso. Um leitor string pode testar apenas presença. “Sem interpretação” significa que o nome/consulta foi recuperado, mas seu efeito completo não foi decompilado; não foi inventada uma descrição a partir do nome. O JSON preserva todos os locais, enquanto esta tabela mostra o primeiro de cada origem.

### Conteúdo

| Nome / grafias | Leitura | Evidência |
|---|---|---|
| `ccenable` | string | nativo `0xeca1a3`; Sims3GameplaySystems `0x06009075` IL_0046 |
| `ccinstall` | string | nativo `0x588f69`; Sims3GameplaySystems `0x06009075` IL_0030 |
| `ccinstautoclose` | FindSwitch / configuração | UI `0x06000819` IL_0020 |
| `ccuninstall` | string | nativo `0x588f7b`; Sims3GameplaySystems `0x06009075` IL_003B |
| `disableInGameAds` | boolean | nativo `0xecb9cb` |
| `ignoreMods` | string | nativo `0x597621` |
| `nocc` | string | nativo `0x98cab8` |

### Câmera

| Nome / grafias | Leitura | Evidência |
|---|---|---|
| `CameraSpeedThreshold` | float | nativo `0xc60c88` |
| `camfly` | string | nativo `0xec99dc` |
| `campos` | float3 | nativo `0xec99fb`; Sims3GameplaySystems `0x060090CB` IL_00A3 |
| `camtarget` | float3 | nativo `0xec9a1d`; Sims3GameplaySystems `0x060090CB` IL_00AF |
| `EdgeScrolling` | boolean | nativo `0x96b79b` |
| `InvertHorizontalRotation` | boolean | nativo `0x96b76a` |
| `InvertVerticalRotation` | boolean | nativo `0x96b782` |

### Diagnóstico

| Nome / grafias | Leitura | Evidência |
|---|---|---|
| `AssertOnRetestingDnPNodes` | FindSwitch / configuração | Sims3GameplaySystems `0x060089AC` IL_0017 |
| `createObjectDefault` | FindSwitch / configuração | Sims3GameplaySystems `0x06003186` IL_0023 |
| `DebugCrapUi` | FindSwitch / configuração | UI `0x06002F79` IL_008E |
| `DebugLoadScreen` | FindSwitch / configuração | UI `0x06001402` IL_0015 |
| `enableCABEditing` | FindSwitch / configuração | Sims3GameplaySystems `0x060037A8` IL_0080 |
| `enablespawnerwarnings` | FindSwitch / configuração | Sims3GameplaySystems `0x06001CBB` IL_007A |
| `localChallengeTest` | FindSwitch / configuração | Sims3GameplaySystems `0x06008932` IL_0005 |
| `MT` | boolean | nativo `0xec9c8e` |
| `opportunitiesvalidation` | FindSwitch / configuração | Sims3GameplaySystems `0x0600FD65` IL_0005 |
| `resetOptions` | string | nativo `0xecb43b` |
| `SaveDnPHistory` | FindSwitch / configuração | Sims3GameplaySystems `0x060089AC` IL_0005 |
| `script` | string | nativo `0xecbeeb` |
| `ScriptErrorAction` | FindSwitch / configuração | Sims3GameplaySystems `0x06001CBB` IL_0066 |
| `simtest` | string | nativo `0xecbece` |
| `soaknsave` | FindSwitch / configuração | Sims3GameplaySystems `0x0600E6C8` IL_0005 |
| `soaktest` | FindSwitch / configuração | Sims3GameplaySystems `0x060007E9` IL_0005 |
| `SP` | boolean | nativo `0xec9c2d` |
| `ST` | boolean | nativo `0xec9cab` |
| `verifyDnPUI` | FindSwitch / configuração | Sims3GameplaySystems `0x0600FFA3` IL_0023 |

### Edição

| Nome / grafias | Leitura | Evidência |
|---|---|---|
| `editInGameMode` / `editingamemode` | boolean | nativo `0x8931e0`; Sims3GameplaySystems `0x0600D1DA` IL_0360 |
| `eigpauseoverride` | FindSwitch / configuração | Sims3GameplaySystems `0x06001CB2` IL_0020 |
| `saveInGameMode` | boolean | nativo `0xc5fe4a` |

### Gravação

| Nome / grafias | Leitura | Evidência |
|---|---|---|
| `VideoCaptureHideUI` | boolean | nativo `0x9e30d9` |
| `VideoCaptureQuality` | integer | nativo `0x9e308f` |
| `VideoCaptureSize` | integer | nativo `0x9e3079` |
| `VideoCaptureTime` | integer | nativo `0x9e30ae` |
| `VideoPauseDistance` | float | nativo `0x9d8083` |
| `VideoVirtualLength` | float | nativo `0x9d80a5` |

### Idioma

| Nome / grafias | Leitura | Evidência |
|---|---|---|
| `l` | string | nativo `0x59c116` |

### Inicialização

| Nome / grafias | Leitura | Evidência |
|---|---|---|
| `allscripts` | string | nativo `0x7695f0` |
| `cas` | FindSwitch / configuração | Sims3GameplaySystems `0x06009075` IL_00A4 |
| `defaultWorld` | FindSwitch / configuração | Sims3GameplaySystems `0x0601040C` IL_00D7 |
| `gameflow` | string | nativo `0xec63f9`; Sims3GameplaySystems `0x0600DE16` IL_0099 |
| `gameplay` | string | nativo `0xec432d`; SimIFace `0x060016FB` IL_0005 |
| `gameplayscripts` / `gameplayScripts` | string | nativo `0x76960c` |
| `NoGameEntry` | FindSwitch / configuração | Sims3GameplaySystems `0x0600E67B` IL_000B |
| `NoPlayFlow` | FindSwitch / configuração | Sims3GameplaySystems `0x0600E671` IL_000B |
| `systemscripts` | string | nativo `0x7695fe` |
| `worldFile` | FindSwitch / configuração | Sims3GameplaySystems `0x06009075` IL_0023 |

### Interface

| Nome / grafias | Leitura | Evidência |
|---|---|---|
| `ForceShowSaveDialog` | FindSwitch / configuração | Sims3GameplaySystems `0x0600C6FC` IL_0234 |
| `hideTNS` | FindSwitch / configuração | UI `0x06000B6F` IL_03AA |
| `nodialogs` | FindSwitch / configuração | Sims3GameplaySystems `0x06001CBB` IL_008C |
| `showVacationWorlds` | FindSwitch / configuração | UI `0x0600104F` IL_0017 |

### Internos

| Nome / grafias | Leitura | Evidência |
|---|---|---|
| `AllowImpostorUnload` | boolean | nativo `0xae389a` |
| `AspectRatio` | integer | nativo `0x96c6fa` |
| `bgworlds` | boolean | nativo `0x596344` |
| `CASSinglePassShaderEnabled` | boolean | nativo `0x6f0d10` |
| `CASThumbnailAltCache` | string | nativo `0xd4b888` |
| `ClearCPC` | boolean | nativo `0x5ae261` |
| `ClearTCC` | boolean | nativo `0x5bc7ff` |
| `clearThumbnailCache` | boolean | nativo `0xd585c1` |
| `cnp` | boolean | nativo `0x72494e` |
| `ComplexPostProcessEnabled` | boolean | nativo `0x6e92be` |
| `cpu` | string | nativo `0xecb46c` |
| `dev` | string | nativo `0xecb37e` |
| `DisableObjectFading` | boolean | nativo `0x6de7fb` |
| `DisallowEdgeSmoothing` | integer | nativo `0x740ead` |
| `DontUsePerlinNoise` | integer | nativo `0xd6d8c4` |
| `DropTexMipsOnLoad` | integer | nativo `0x722b97` |
| `emulategpu` | string | nativo `0xecb14d` |
| `forceRefresh` | boolean | nativo `0x9388e5` |
| `FrameDBInterpolation` | boolean | nativo `0x6935cd` |
| `generateThumbnails` | string, boolean | nativo `0x608599` |
| `gpu` | string | nativo `0xecb455` |
| `HighRezTranslucency` | boolean | nativo `0x6e05cb` |
| `IgnoreWorldCache` | boolean | nativo `0x6cc58c` |
| `InstallationRequired` | boolean | nativo `0x588e58` |
| `localThumbnails` | boolean | nativo `0xd5854c` |
| `MaxActiveLots` | integer | nativo `0xc60c48` |
| `noObjMgrsFile` | string | nativo `0xc63c07` |
| `noThumbnailCache` | boolean | nativo `0xd5858c` |
| `PlatformMaxActiveLots` | integer | nativo `0xc60c60` |
| `refreshPartitions` | string | nativo `0xb55428` |
| `ReportOldGraphicsDriver` | integer | nativo `0x740e6d` |
| `SceneQuadTree` | float3 | nativo `0xec9d4e` |
| `Security` | boolean | nativo `0x59eb37` |
| `shaders` | string | nativo `0xecb0f9` |
| `ShaderSkinCompositing` | boolean | nativo `0x5ec201` |
| `systemmemory` | integer | nativo `0xecb483` |
| `thumbnailAltCache` | string | nativo `0xd5855f` |
| `thumbnailDefaultCacheName` | string | nativo `0xd4b926` |
| `tuningRoofCurves` | boolean | nativo `0xb9aa68` |
| `UINoAtlas` | string | nativo `0x7e87be` |
| `UnboundedTCC` | boolean | nativo `0x5bbbe7` |

### Recursos

| Nome / grafias | Leitura | Evidência |
|---|---|---|
| `AssetsJazzSourceDir` | string | nativo `0x597e15` |
| `AssetsLocalWorkDir` | string | nativo `0x597edf` |
| `AssetsSourceDir` | string | nativo `0x597d4d` |
| `AssetsSourceEP10Dir` | string | nativo `0x7382ed` |
| `AssetsSourceEP11Dir` | string | nativo `0x7382ed` |
| `AssetsSourceEP1Dir` | string | nativo `0x7382ed` |
| `AssetsSourceEP2Dir` | string | nativo `0x7382ed` |
| `AssetsSourceEP3Dir` | string | nativo `0x7382ed` |
| `AssetsSourceEP4Dir` | string | nativo `0x7382ed` |
| `AssetsSourceEP5Dir` | string | nativo `0x7382ed` |
| `AssetsSourceEP6Dir` | string | nativo `0x7382ed` |
| `AssetsSourceEP7Dir` | string | nativo `0x7382ed` |
| `AssetsSourceEP8Dir` | string | nativo `0x7382ed` |
| `AssetsSourceEP9Dir` | string | nativo `0x7382ed` |
| `AssetsSourceSP1Dir` | string | nativo `0x7382ed` |
| `AssetsSourceSP2Dir` | string | nativo `0x7382ed` |
| `AssetsSourceSP3Dir` | string | nativo `0x7382ed` |
| `AssetsSourceSP4Dir` | string | nativo `0x7382ed` |
| `AssetsSourceSP5Dir` | string | nativo `0x7382ed` |
| `AssetsSourceSP6Dir` | string | nativo `0x7382ed` |
| `AssetsSourceSP7Dir` | string | nativo `0x7382ed` |
| `AssetsSourceSP8Dir` | string | nativo `0x7382ed` |
| `AssetsSourceSP9Dir` | string | nativo `0x7382ed` |
| `code` | string | nativo `0x597fa6` |
| `codeConfig` | string | nativo `0x597fb7` |
| `Data` | string | nativo `0x595697` |
| `DBCacheMaxSizeMB` | integer | nativo `0x98cadd` |
| `DBCacheSubdirName` | string | nativo `0x98ca99` |
| `ExportBinSubdirName` | string | nativo `0x9a7362` |
| `installedContentLibraryPath` | string | nativo `0x5963b2` |
| `InstalledWorldsSubdirName` | string | nativo `0x595dc7` |
| `OverrideAudio` | string | nativo `0x597236` |
| `OverrideEnvIni` | string | nativo `0x597165` |
| `OverrideUI` | string | nativo `0x597131` |
| `worldFilesDataPath` | string | nativo `0x596368` |

### Simulação

| Nome / grafias | Leitura | Evidência |
|---|---|---|
| `AllowSimIdle` | boolean | nativo `0x76b67a` |
| `autonomy` | FindSwitch / configuração | Sims3GameplaySystems `0x0600DE16` IL_0085 |
| `CASSimpleHairShaderEnabled` | boolean | nativo `0x6e9342` |
| `DisableIncompleteScripts` | string | nativo `0xd776c7` |
| `disablestoryprogression` | FindSwitch / configuração | Sims3GameplaySystems `0x060120DF` IL_00A1 |
| `DynamicAvoidance` | boolean | nativo `0x84667d` |
| `DynamicAvoidance_FieldLengthPad` | float | nativo `0x84672b` |
| `DynamicAvoidance_FieldRadius` | float | nativo `0x8466a0` |
| `DynamicAvoidance_InactiveFieldLength` | float | nativo `0x8466c3` |
| `DynamicAvoidance_InitialIntersectingFootprintsCheckRadius` | float | nativo `0x846708` |
| `DynamicAvoidance_MinNonIntersectingDistance` | float | nativo `0x8466e5` |
| `DynamicAvoidance_StopDistanceMultiplier` | float | nativo `0x84674d` |
| `enableLifeEventLightweightMode` | FindSwitch / configuração | Sims3GameplaySystems `0x06009996` IL_0041 |
| `enableLifeEvents` | FindSwitch / configuração | Sims3GameplaySystems `0x06009996` IL_0005 |
| `enableLifeEventSharing` | FindSwitch / configuração | Sims3GameplaySystems `0x06009996` IL_0023 |
| `LoadScriptStacks` | boolean | nativo `0xec9aaa` |
| `NoInactiveIdle` | presence | nativo `0xeca976` |
| `nopathplan` | boolean | nativo `0xec997a` |
| `nopathplanload` | boolean | nativo `0xec99a5` |
| `nopathplanning` | boolean | nativo `0xec9967` |
| `nopathplanningload` | boolean | nativo `0xec9992` |
| `ResetScriptState` | boolean | nativo `0xec9a66` |
| `SaveScriptStacks` | boolean | nativo `0xec9abb` |
| `season` | FindSwitch / configuração | Sims3GameplaySystems `0x060025CF` IL_0104 |
| `SimulatorRandomSeed` | integer | nativo `0xd7766d` |
| `SimWhileMinimized` | boolean | nativo `0x76b3e6` |
| `speed` | FindSwitch / configuração | Sims3GameplaySystems `0x06001CB2` IL_000C |
| `Stroller_MaxIncline` | float | nativo `0x6540d7` |
| `Stroller_MinimumPathLength` | float | nativo `0x6540b6` |

### Tutorial

| Nome / grafias | Leitura | Evidência |
|---|---|---|
| `tutorial` | FindSwitch / configuração | Sims3GameplaySystems `0x0601060E` IL_0005 |
| `tutorialIntro` | FindSwitch / configuração | Sims3GameplaySystems `0x06011454` IL_0005 |

### Vídeo

| Nome / grafias | Leitura | Evidência |
|---|---|---|
| `ActiveLODLimit` | integer | nativo `0x5ec539` |
| `AnisoEnabled` | boolean | nativo `0x6f0cde` |
| `CASLightMapFilteringEnabled` | boolean | nativo `0x6e9329` |
| `CASLightMapWidth` | integer | nativo `0x6e9311` |
| `CASRenderTargetSize` | FindSwitch / configuração | Sims3GameplaySystems `0x060038F2` IL_000D |
| `ClipPlaneDistances` | float4 | nativo `0x96c23c` |
| `ClipPlaneExponent` | float | nativo `0x96c2a0` |
| `ClipPlaneMapViewDistances` | float2 | nativo `0x96c278` |
| `ClipPlaneZoomClose` | float | nativo `0x96c2bd` |
| `ClipPlaneZoomDistant` | float | nativo `0x96ad3d` |
| `CullUndergroundBuildBuyStructures` | boolean | nativo `0xae38b3` |
| `DefaultResolution` | raw-query | nativo `0x58e9f3`; UI `0x06000654` IL_002B |
| `DisablePerPixelFog` | integer | nativo `0x6e061b` |
| `DisallowL16RTT` | integer | nativo `0x6e065d` |
| `f` | string | nativo `0xecb33b` |
| `FogCurveModifier` | float2 | nativo `0xc12e9d` |
| `FogDistances` | float4 | nativo `0xc12e5a` |
| `ForceActiveLotObjectsToHighLOD` | boolean | nativo `0x6e7a00` |
| `ForceHighLODObjects` | boolean | nativo `0x5ec26a` |
| `ForceMinspecObjectLOD` | boolean | nativo `0x6e7a0e` |
| `ForceSquarePixels` | boolean | nativo `0x96b806` |
| `FSAALevel` | integer | nativo `0x588c17` |
| `InteriorLightProbeCount` | integer | nativo `0x6aff94` |
| `MapViewShadowMode` | integer | nativo `0x9638c9` |
| `MaxPaintsPerLot` | integer | nativo `0xaeb800` |
| `MinSimLOD` | integer | nativo `0x5ec1eb` |
| `NoRender` | string | nativo `0xec9e47` |
| `ObjectHiding` | boolean | nativo `0x6fdbf0` |
| `ObjectSizeCullFactor` | float | nativo `0x6e7494` |
| `PseudoResolution` | float2 | nativo `0x6e3053` |
| `r` | string | nativo `0xecb186` |
| `RenderForceMinspecShaders` | boolean | nativo `0x6e0602` |
| `RenderNoFill` | string | nativo `0xec9e2e` |
| `RenderPickDelayReadback` | boolean | nativo `0x6df178` |
| `RenderPostProcessEnabled` | boolean | nativo `0x6e928c` |
| `RenderReflectionsEnabled` | boolean | nativo `0x6e92a5` |
| `RenderShadowMode` | integer | nativo `0x79b489` |
| `RenderShadowsEnabled` | boolean | nativo `0x6e05b2` |
| `RenderSimLODDistances` | float4 | nativo `0x5ec219` |
| `RenderSimTextureSizes` | float4 | nativo `0x5ec2a5` |
| `RenderSimUseSpecular` | float4 | nativo `0x5ec427` |
| `RenderTreeAlphaEdges` | boolean | nativo `0x713591` |
| `RenderTreeGroundLODDistances` | float4 | nativo `0x713503` |
| `RenderTreeLargeLODDistances` | float4 | nativo `0x713503` |
| `RenderTreeShrubLODDistances` | float4 | nativo `0x713503` |
| `RenderTreeSmallLODDistances` | float4 | nativo `0x713503` |
| `RttSizeLarge` | integer | nativo `0x5fbb9b` |
| `RttSizeSmall` | integer | nativo `0x5fbb83` |
| `ShadowColorFormatWorkaround` | boolean | nativo `0x70bd8f` |
| `ShadowMapAllowNullColor` | boolean | nativo `0x70bf14` |
| `ShadowMapForceDF16Available` | boolean | nativo `0x70bf2b` |
| `ShadowMapSize` | integer | nativo `0x70bed6` |
| `SwarmQuality` | integer | nativo `0x916509` |
| `TerrainLODBoost` | integer | nativo `0xc82552` |
| `TerrainLODMode` | integer | nativo `0xc82504` |
| `texturememory` | integer | nativo `0xecb49a` |
| `TextureSizeThreshold` | integer | nativo `0x722bb2` |
| `TrilinearEnabled` | boolean | nativo `0x6f0cab` |
| `w` | string | nativo `0xecb357` |
| `WaterReflectionAreaThreshold` | integer | nativo `0x6e92f2` |
| `WaterReflectionDetail` | integer | nativo `0x6e05e4` |

### Áudio

| Nome / grafias | Leitura | Evidência |
|---|---|---|
| `AmbientLevel` | float | nativo `0x8656e6` |
| `AmbientMute` | boolean | nativo `0x8656c1` |
| `AudioOutputMode` | integer | nativo `0x865b0d` |
| `AudioQuality` | integer | nativo `0x865aa5` |
| `FocusMute` | boolean | nativo `0x865b78` |
| `MusicLevel` | float | nativo `0xec54b8` |
| `MusicMute` | boolean | nativo `0xec5490` |
| `nomusic` | boolean | nativo `0x865bd2` |
| `nosound` | boolean | nativo `0x867184` |
| `SoundFXLevel` | float | nativo `0x8656e6` |
| `SoundFXMute` | boolean | nativo `0x8656c1` |
| `VideoCaptureSound` | boolean | nativo `0x9e30c4` |
| `VoiceLevel` | float | nativo `0x8656e6` |
| `VoiceMute` | boolean | nativo `0x8656c1` |

## Famílias construídas em execução

`%d` representa o número que o código formata; não deve ser digitado literalmente. As séries são consultadas sequencialmente e podem parar no primeiro índice ausente. Elas não foram expandidas para uma quantidade arbitrária de argumentos.

| Padrão | Consumidor | Condição / origem |
|---|---|---|
| `data%d` e `data` | `0x5970a2` | Localizações de dados: nome base data e índices dataN, consultados no ramo sem InstallationRequired. |
| `CfgFullPath%d` | `0x738516` | Caminhos completos sequenciais, formatados com %d. Também consultados em 0x597c1c e alocados pelo helper 0x595720. |
| `AssetsSourceCfg%d` | `0x7383c9` | Prefixo de assets concatenado com Cfg%d (0xffe518). Começa em 0; o Dir correspondente precisa estar preenchido para entrar neste laço. |
| `AssetsLocalWorkCfg%d` | `0x7383c9` | Prefixo de assets concatenado com Cfg%d (0xffe518). Começa em 0; o Dir correspondente precisa estar preenchido para entrar neste laço. |
| `AssetsSourceEP1Cfg%d` | `0x7383c9` | Prefixo de assets concatenado com Cfg%d (0xffe518). Começa em 0; o Dir correspondente precisa estar preenchido para entrar neste laço. |
| `AssetsSourceSP1Cfg%d` | `0x7383c9` | Prefixo de assets concatenado com Cfg%d (0xffe518). Começa em 0; o Dir correspondente precisa estar preenchido para entrar neste laço. |
| `AssetsSourceEP2Cfg%d` | `0x7383c9` | Prefixo de assets concatenado com Cfg%d (0xffe518). Começa em 0; o Dir correspondente precisa estar preenchido para entrar neste laço. |
| `AssetsSourceSP2Cfg%d` | `0x7383c9` | Prefixo de assets concatenado com Cfg%d (0xffe518). Começa em 0; o Dir correspondente precisa estar preenchido para entrar neste laço. |
| `AssetsSourceEP3Cfg%d` | `0x7383c9` | Prefixo de assets concatenado com Cfg%d (0xffe518). Começa em 0; o Dir correspondente precisa estar preenchido para entrar neste laço. |
| `AssetsSourceSP3Cfg%d` | `0x7383c9` | Prefixo de assets concatenado com Cfg%d (0xffe518). Começa em 0; o Dir correspondente precisa estar preenchido para entrar neste laço. |
| `AssetsSourceEP4Cfg%d` | `0x7383c9` | Prefixo de assets concatenado com Cfg%d (0xffe518). Começa em 0; o Dir correspondente precisa estar preenchido para entrar neste laço. |
| `AssetsSourceSP4Cfg%d` | `0x7383c9` | Prefixo de assets concatenado com Cfg%d (0xffe518). Começa em 0; o Dir correspondente precisa estar preenchido para entrar neste laço. |
| `AssetsSourceEP5Cfg%d` | `0x7383c9` | Prefixo de assets concatenado com Cfg%d (0xffe518). Começa em 0; o Dir correspondente precisa estar preenchido para entrar neste laço. |
| `AssetsSourceSP5Cfg%d` | `0x7383c9` | Prefixo de assets concatenado com Cfg%d (0xffe518). Começa em 0; o Dir correspondente precisa estar preenchido para entrar neste laço. |
| `AssetsSourceEP6Cfg%d` | `0x7383c9` | Prefixo de assets concatenado com Cfg%d (0xffe518). Começa em 0; o Dir correspondente precisa estar preenchido para entrar neste laço. |
| `AssetsSourceSP6Cfg%d` | `0x7383c9` | Prefixo de assets concatenado com Cfg%d (0xffe518). Começa em 0; o Dir correspondente precisa estar preenchido para entrar neste laço. |
| `AssetsSourceSP7Cfg%d` | `0x7383c9` | Prefixo de assets concatenado com Cfg%d (0xffe518). Começa em 0; o Dir correspondente precisa estar preenchido para entrar neste laço. |
| `AssetsSourceEP7Cfg%d` | `0x7383c9` | Prefixo de assets concatenado com Cfg%d (0xffe518). Começa em 0; o Dir correspondente precisa estar preenchido para entrar neste laço. |
| `AssetsSourceEP8Cfg%d` | `0x7383c9` | Prefixo de assets concatenado com Cfg%d (0xffe518). Começa em 0; o Dir correspondente precisa estar preenchido para entrar neste laço. |
| `AssetsSourceSP8Cfg%d` | `0x7383c9` | Prefixo de assets concatenado com Cfg%d (0xffe518). Começa em 0; o Dir correspondente precisa estar preenchido para entrar neste laço. |
| `AssetsSourceEP9Cfg%d` | `0x7383c9` | Prefixo de assets concatenado com Cfg%d (0xffe518). Começa em 0; o Dir correspondente precisa estar preenchido para entrar neste laço. |
| `AssetsSourceEP10Cfg%d` | `0x7383c9` | Prefixo de assets concatenado com Cfg%d (0xffe518). Começa em 0; o Dir correspondente precisa estar preenchido para entrar neste laço. |
| `AssetsSourceSP9Cfg%d` | `0x7383c9` | Prefixo de assets concatenado com Cfg%d (0xffe518). Começa em 0; o Dir correspondente precisa estar preenchido para entrar neste laço. |
| `AssetsSourceEP11Cfg%d` | `0x7383c9` | Prefixo de assets concatenado com Cfg%d (0xffe518). Começa em 0; o Dir correspondente precisa estar preenchido para entrar neste laço. |

Os 22 prefixos de assets vêm da tabela terminada em zero em `0xFFE530`. O leitor concatena `Dir` ou `Cfg%d`. Os prefixos sozinhos não foram classificados como argumentos.

## Configurações de outras seções — separadas dos argumentos

As consultas abaixo usam o mesmo serviço, mas outra seção. Não foi demonstrado que acrescentar `-nome` à linha de comando configure essas seções. Elas são mantidas como evidência sem inflar a lista de argumentos.

| Seção | Chave | Endereço |
|---|---|---|
| Sims3Launcher | `LauncherProcessNameCider` | `0x747b48` |
| Sims3Launcher | `LauncherProcessName` | `0x747c73` |
| SIGS | `SigsUrl` | `0x887424` |
| SIGS | `Sims4Purchase` | `0x887461` |
| SIGS | `Crossroads` | `0x887540` |
| SIGS | `Portal` | `0x88759a` |
| SIGS | `BlazeWal` | `0x88761c` |
| SIGS | `BlazeWalEnv` | `0x887676` |
| SIGS | `OnlineCompatVer` | `0x8876d0` |
| SIGS | `CheckServiceURL` | `0x887754` |
| VideoRecording | `VideoFolder` | `0x889933` |
| VideoRecording | `SnapshotsFolder` | `0x8899dc` |
| CustomContent | `ImportsFolderName` | `0x99033a` |
| CustomContent | `ExportsFolderName` | `0x990363` |
| CustomContent | `BackupFolderName` | `0x990385` |
| Version | `GameVersion` | `0x9b0554` |
| Preloader | `Enabled` | `0x731afb` |
| Preloader | `HoldOntoResources` | `0x731b17` |
| ResourceSystem | `AllowAutoUnload` | `0x738687` |
| ResourceSystem | `LogRWFSCalls` | `0x738735` |
| SIGS | `BlazeWalUseSSL` | `0x8875ee` |
| SIGS | `VerifyConnectivity` | `0x887724` |
| SIGS | `ServiceUnreachable` | `0x887737` |
| CustomContent | `DeleteTempExportFolder` | `0x9af9de` |
| CustomContent | `RemapCollisionsOnly` | `0x9b9253` |
| CustomContent | `PackageThumbnailsInSims3Pac` | `0x9c9bf4` |
| CustomContent | `PackageThumbnails` | `0x9c9c0e` |
| SIGS | `SigsUseSSL` | `0x9e6e61` |
| Script | `Multithreaded` | `0xec9c80` |
| Impressions | `Disable` | `0xecb9b9` |
| FrameDatabase | `BlockSize` | `0x5934e6` |
| CAS | `SimCompositorCacheSize` | `0x5eba23` |
| CAS | `SimWorldCompositorCacheSize` | `0x5eba4c` |
| CAS | `CompositorCacheSize` | `0x6cbfe9` |
| CAS | `WorldCompositorCacheSize` | `0x6cc019` |
| ResourceSystem | `MemoryUsageLimit` | `0x72750c` |
| Resources | `CacheBudget` | `0x7329cb` |
| Resources | `CacheOverflowBudget` | `0x7329e7` |
| ResourceSystem | `ReadQuantum` | `0x738752` |
| Version | `CompatVersion` | `0x9b097a` |
| Script | `HeapSize` | `0xd7f2d2` |
| ResourceSystem | `ThrottleInitialDelay` | `0x738841` |
| ResourceSystem | `ThrottleRate` | `0x738860` |
| Input | `ControllerDeadZoneRadius` | `0x7f0529` |
| Input | `ControllerStickThreshold` | `0x7f054a` |
| Input | `ControllerStickHysteresis` | `0x7f056b` |
| Input | `MouseWheelThreshold` | `0x7f058c` |
| Input | `MouseWheelHysteresis` | `0x7f05ad` |
| Routing | `VehicleIntersectionFadeTime` | `0x844f66` |
| CAS | `FOV` | `0x9668f6` |
| Options | `Resolution` | `0x58e892` |
| Options | `PseudoResolution` | `0x58e93f` |
| Options | `FullScreen` | `0x58e998` |
| Options | `LastDevice` | `0x590fc7` |
| Sims3Launcher | `GameLauncherLogging` | `0x60cc3f` |
| Sims3Launcher | `ExchangeServerURL` | `0x8878b4` |

## Cobertura, limites e reprodução

- EXE: `C:/Program Files (x86)/Steam/steamapps/common/The Sims 3/Game/Bin/TS3W.exe`.
- SHA-256: `10b2423e2368e161774462b0ef1960231ad0af298d564a7bb6a6e78c5e880609`.
- Nativo: 336 referências de chamada direta aos 16 acessores escolhidos, com mapeamento de seções PE e disassembly contextual. 43 entradas adicionais de cópias/tabelas foram revisadas; algumas coincidem com nomes já encontrados.
- Gerenciado: 179462 MethodDefs, 165766 corpos e 3765252 instruções nos dez assemblies; 65 consultas às APIs reconhecidas, 44 grafias literais e 7 encaminhamentos dinâmicos. Todas as dez coberturas passaram por contagem de tokens, MVID e tamanhos dos corpos.
- As consultas gerenciadas dinâmicas encontradas são wrappers que recebem o nome por parâmetro. Não foram transformadas em nomes fictícios.
- Permanecem 38 registros nativos sem resolução literal local completa. Incluem wrappers conhecidos, famílias já descritas, parâmetros genéricos de GetConfigValue e consultas de outras seções. Não são 38 argumentos adicionais confirmados.
- Não houve análise global de todas as chamadas indiretas, reflexão, bibliotecas nativas externas ou todos os packages/mods. Portanto a parte nativa não prova ausência de outros argumentos.
- Não foram testadas alterações de conteúdo, instalação/desinstalação, redefinição de opções ou salvamento automático para produzir esta lista. Esses efeitos são descritos porque seus consumidores foram encontrados.

### Arquivos verificáveis

- [Catálogo estruturado e limitações](artifacts/cli-arguments/catalog.json).
- [CSV para filtrar no Excel](artifacts/cli-arguments/catalog.csv).
- [Consultas nativas e disassembly por endereço](artifacts/cli-arguments/native-inventory.json).
- [Cópias, tabelas e famílias nativas revisadas](artifacts/cli-arguments/native-reviewed.json).
- [Inventário gerenciado, hashes, MVIDs e cobertura](artifacts/cli-arguments/managed-inventory.json).
- [Contexto IL exato das consultas](artifacts/cli-arguments/managed-evidence.json).
- [Interpretação detalhada, formatos e defaults gerenciados](artifacts/cli-arguments/managed-notes.md).
- [Evidências exportadas do REA](artifacts/cli-arguments/rea-evidence.json): inspeção do SimIFace e importações PE, incluindo o tolower usado na normalização.

### Reproduzir no ambiente deste projeto

```powershell
node .\scripts\cli-native-inventory.js inventory
node .\scripts\cli-native-inventory.js augment
node .\scripts\cli-managed-inventory.js build
node .\scripts\cli-managed-inventory.js validate
node .\scripts\cli-catalog.js build
node .\scripts\cli-catalog.js validate
```

Os scripts usam Node, dumpbin e ILDASM já instalados; não executam o TS3W.exe. Caminhos e hash são específicos desta instalação. Os dumps ficam em artifacts/cli-arguments. Nenhuma dependência adicional foi instalada.
