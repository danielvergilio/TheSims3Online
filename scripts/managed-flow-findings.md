<!-- project-agility-rule -->
Regra permanente: agir com agilidade, evitar overengineering, reutilizar o existente e validar de forma focada; aprofundar com REA/Ghidra apenas quando necessário. Consulte AGENTS.md e NRAAS-CONSULTA.md na raiz do projeto.

Análise estática local: menu principal -> seleção de save -> carga

Solução final: usar o autoload embutido por worldFile, preservando o fluxo gerenciado de inicialização.

```text
TS3W.exe -w -worldFile:"Sunset Valley.sims3"
```

Validação pelo agente principal: PID 21040 chegou à casa, família e controles Live sem cliques; o observador REA registrou EC1180 com o nome correto e AB14B0 retornando 1. Uma segunda execução, PID 8772, repetiu o resultado pelo launcher Node, sem Frida, sem DLL de autoload e sem entrada de mouse/teclado. Ambas foram encerradas ao terminar a validação. Os dumps IL/RES derivados ficam em `artifacts/autoload-managed/`; os números de linha abaixo continuam válidos dentro desses arquivos. Os caminhos antigos nos comentários iniciais dos dumps registram a origem histórica da extração.

MainMenuState.Startup(), MethodDef 0x06009075, implementa o autoload na primeira entrada (mCount == 0):

- IL_001e/IL_0023: CommandLine.FindSwitch("worldFile").
- IL_00ba/IL_00c0: exige primeira entrada e valor não nulo.
- IL_00d4: remove aspas das extremidades com Trim(char[]).
- IL_00de/IL_00e8: ToLower().EndsWith(".sims3").
- IL_00ef-IL_010a: cria SaveGameMetadata, atribui mSaveFile e chama IMainMenuModel.GetSaveFileDetails(ref metadata).
- IL_0116: chama GameStates.TransitionToGameStateToInWorld(nome, metadata, LiveMode=0, force=true), token 0x0600920F. O retorno de GetSaveFileDetails é descartado neste caminho embutido.
- IL_011b: salta para IL_01ae, sem criar o layout GameEntryMainMenu do ramo IL_018f.
- IL_01bc: chama GameUtils.RemoveStartupScreen(). O estado MainMenuState executa sua inicialização mesmo quando o menu visual é dispensado.

Evidência: managed-flow-extracted-Sims3_Gameplay_MainMenuState.il:21, :49, :108, :130, :144 e :216. A cadeia suporta autoload sem clique/Enter; a validação visual fornecida pelo usuário confirma esse comportamento para o save testado.

A inicialização e o fechamento das telas têm dois caminhos distintos:

1. Gameflow.GameflowOnStartupApp(object, EventArgs), token 0x06001CBF, chama TransitionToGameStateStartupApp(), token 0x0600920E. Este agenda ToMainMenu=1. ToMainMenuState.Startup(), token 0x06009059, registra OnEnterNotInWorld e chama TransitionToNotInWorld(). O callback OnEnterNotInWorld(), token 0x0600905B, agenda MainMenu=2 se não houver outro estado pendente. MainMenuState.Startup() finalmente chama RemoveStartupScreen(). Referências: Gameflow.il:1021; GameStates.il:7394; ToMainMenuState.il:21 e :56; MainMenuState.il:216.
2. ToInWorldState.Startup(), token 0x0600907D, registra os eventos de carga antes da entrada nativa e executa PreWorldInitializers. OnWorldLoadFinished(), token 0x06009082, agenda SceneReadyTask(0x200000, InWorld=4). A tarefa aguarda frame, lotes detalhados e prontidão da cena antes de GotoState(4). InWorldState.Startup() executa PostWorldInitializers e segue para os subestados/UI. A tela de carga gerenciada usa LoadingScreenController.Unload()/OnTick()/UnloadNow(), incluindo HudModel.LoadingScreenDisposed(). Referências: ToInWorldState.il:132, :270 e :28; InWorldState.il:223 e :419; LoadingScreenController.il:333, :378 e :1985.

LoadingScreenController.LoadSaveGameLoadingScreen(SaveGameMetadata), token 0x060013F9, retorna imediatamente se sLayout != null (IL_0005), antes de atualizar os metadados. Isso é distinto da retirada da tela inicial: GameUtils.RemoveStartupScreen(), token SimIFace 0x06000CBF, delega a ScriptCore.GameUtils.RemoveStartupScreen(), token 0x06000B35, que chama o P/Invoke GameUtils_RemoveStartupScreen(), token 0x06000ADE. Não basta uma carga nativa bem-sucedida para comprovar que esses passos gerenciados ocorreram.

Sintaxe e ligação ao parser, verificadas estaticamente no executável local:

- CommandLine.FindSwitch(string flag), token 0x060016F1, somente encaminha a GameUtils.GetCommandLineSwitch(string), token 0x06000C96; não faz o parsing gerenciado. ScriptCore.GetCommandLineSwitch(), token 0x06000B14, chama o P/Invoke GameUtils_GetCommandLineSwitch(), token 0x06000ABD.
- A tabela {function,name} do executável confirma GameUtils_GetCommandLineSwitch em VA 0xEC2730 (entrada VA 0x11961D8), GameUtils_TransitionToLoadWorldImpl em 0xEC1180 (entrada 0x1196120) e GameUtils_RemoveStartupScreen em 0xEC0F10 (entrada 0x11962E0).
- EC2730 encaminha a consulta a 0x58A930, que consulta o objeto global [0x11CDD00] por 0x58B880 e chama 0x58C380. Este busca o valor nas estruturas de opções.
- O parser em 0x58CD70 monta os separadores '=' (0x3D) e ':' (0x3A) em 0x58CDA0/0x58CDA5, procura ambos no argumento e divide em nome/valor por 0x4F4610. Em 0x58CED5-0x58CEDB reconhece o '-' inicial. Em 0x58D06E registra o par por 0x58C9D0, usado pelas mesmas estruturas de consulta.
- Assim, -worldFile:"Sunset Valley.sims3" corresponde ao parser e foi validado pelo usuário. '=' também consta como separador na análise estática; não foi testado nesta tarefa. Não foi estabelecida equivalência com a forma de valor em argumento separado.
- Evidências nativas locais: managed-flow-native-ec2730-ec27e0.asm.txt, managed-flow-native-58a930-58aaa0.asm.txt, managed-flow-native-58c380-58c590.asm.txt e managed-flow-native-58cd70-58d0f0.asm.txt. Geradas com dumpbin /disasm:bytes /range, sem executar TS3W.exe. scripts/managed-flow-native-table.js reproduz as três entradas de tabela.

O caminho gerenciado identificado nos DLLs é:

```text
Sims3.UI.GameEntry.MainMenu.OnSaveItemSelect(ItemGrid, ItemGridCellClickEvent)
  -> mSaveItem = itemClicked.mTag as SaveGameMetadata; mbSavedGameMode = true
  -> OnSavedGamesPlayButtonClick(WindowBase, UIButtonClickEventArgs)
  -> Simulator.AddObject(OneShotFunctionWithParams(SavedGameTask, sender))
  -> SavedGameTask(object)
  -> Sims3.Gameplay.UI.MainMenuModel.LoadAndTransitionToSaveGame(string, SaveGameMetadata)
  -> GameStates.TransitionToGameStateToInWorld(saveFile, metadata, LiveMode, false)
  -> GameStates.GotoState(GameState.ToInWorld = 3)
  -> StateMachine.SetNextState(3)
  -> ToInWorldState.Startup()
  -> Sims3.SimIFace.GameUtils.TransitionToLoadWorld(GameStates.LoadFileName)
  -> ScriptCore.GameUtils.TransitionToLoadWorld(string worldFile)
  -> GameUtils_TransitionToLoadWorldImpl(LPWStr worldFile)
```

Este encadeamento descreve chamadas e o estado agendado no IL. Não é uma observação de execução. O tick da máquina de estados é necessário entre SetNextState e Startup. O valor true retornado pelo model indica que a validação de metadados passou e a transição foi solicitada; não comprova que a carga terminou.

A classe da UI tem o namespace completo **Sims3.UI.GameEntry.MainMenu**, em UI.dll. A implementação concreta do model é **Sims3.Gameplay.UI.MainMenuModel**, em Sims3GameplaySystems.dll. A entrada de carga encontrada é GameUtils.TransitionToLoadWorld; não há chamada a LoadSaveManager.CreateLoadSaveFileInfo/LoadGame neste encadeamento gerenciado. O trecho nativo posterior pode fazer outras chamadas que não são estabelecidas por este IL.

O registro dos handlers é explícito em MainMenu.il:829-844: ItemClicked -> OnSaveItemSelect (IL_05ab), ItemDoubleClicked -> OnSaveSelectAndPlay (IL_05c2).

Assinaturas e pontos de chamada:

| Método | Token MethodDef | Evidência local / IL |
|---|---|---|
| private void MainMenu.OnSaveItemSelect(ItemGrid sender, ItemGridCellClickEvent itemClicked) | 0x06001070 | managed-flow-extracted-Sims3_UI_GameEntry_MainMenu.il:6026; IL_0025 seta mbSavedGameMode; IL_0040 grava mSaveItem |
| private void MainMenu.OnSavedGamesPlayButtonClick(WindowBase sender, UIButtonClickEventArgs eventArgs) | 0x0600105E | mesmo IL:5427; IL_0037 monta SavedGameTask; IL_0048 chama Simulator.AddObject |
| private void MainMenu.SavedGameTask(object obj) | 0x0600105D | mesmo IL:5286; IL_0109 seta OptionsModel.SaveName; IL_0125 chama LoadAndTransitionToSaveGame(mSaveItem.mSaveFile, mSaveItem) |
| private void MainMenu.OnSaveSelectAndPlay(ItemGrid sender, ItemGridCellClickEvent itemClicked) | 0x06001072 | mesmo IL:6183; IL_006e grava mSaveItem; IL_008e seta SaveName; IL_00aa chama o mesmo model |
| public final virtual bool MainMenuModel.LoadAndTransitionToSaveGame(string saveFile, SaveGameMetadata metadata) | 0x0600646D | managed-flow-extracted-Sims3_Gameplay_UI_MainMenuModel.il:81; IL_0017 valida GetSaveGameMetadata; IL_0024 chama GameStates |
| public static void GameStates.TransitionToGameStateToInWorld(string filename, SaveGameMetadata metadata, InWorldState.SubState startupState, bool force) | 0x0600920F | managed-flow-extracted-Sims3_Gameplay_GameStates.il:7404; IL_003a chama GotoState(3) quando !IsTravelling |
| internal static void GameStates.GotoState(GameState gameState) | 0x06009208 | mesmo IL:7284; IL_000b chama sSingleton.mStateMachine.SetNextState(gameState) |
| public virtual void ToInWorldState.Startup() | 0x0600907D | managed-flow-extracted-Sims3_Gameplay_ToInWorldState.il:132; IL_006f lê LoadFileName; IL_0074 chama GameUtils.TransitionToLoadWorld |
| public static void SimIFace.GameUtils.TransitionToLoadWorld(string worldFile) | 0x06000C86 | managed-flow-extracted-Sims3_SimIFace_GameUtils.il:519; IL_0006 chama gGameUtils.TransitionToLoadWorld(worldFile) |
| public final virtual void ScriptCore.GameUtils.TransitionToLoadWorld(string worldFile) | 0x06000AEF | managed-flow-extracted-ScriptCore_GameUtils.il:439; IL_0001 chama o P/Invoke 0x06000AA4 |
| private static extern void ScriptCore.GameUtils.GameUtils_TransitionToLoadWorldImpl(string worldFile) | 0x06000AA4 | mesmo IL:79; pinvokeimpl("Sims3Common.dll" winapi), marshal(lpwstr), preservesig |

Os caminhos na tabela são relativos à pasta deste relatório. São linhas de IL derivado dos DLLs, não linhas do código-fonte original.

Pré-condições observadas:

- Seleção simples: sender.SelectedItem >= 0; mTag precisa ser SaveGameMetadata válido para o caminho posterior. A seleção simples não inicia carga.
- Botão jogar: mDiskChecking == false e mPopupNotLoggedIn == false. No caminho de save, mbSavedGameMode == true e SavedGameTask exige mSaveItem != null. O evento é marcado Handled quando há checagem de disco em andamento.
- SavedGameTask pode exibir aviso de login; permite continuar se já logado, serviço indisponível, opção RequireLoginBeforeLoad não zero, ou escolha de continuar no diálogo. A escolha de retornar aborta.
- OnSaveSelectAndPlay exige itemClicked.mWin.Enabled, !mDiskChecking e sender.SelectedItem >= 0. Se não logado e a opção não suprime o aviso, agenda ShowNotLoggedInWindowTask(false); essa continuação usa o mSaveItem já selecionado. O ramo direto assume mTag válido e não testa mSaveItem contra null antes de ler mSaveFile.
- Model: saveFile.Length > 0 e UIManager.GetSaveGameMetadata(saveFile, out string, out UIImage, out UIImage) == true. saveFile null não é tratado: a leitura de Length exige string não nula. O model não valida metadata contra null.
- GameStates.TransitionToGameStateToInWorld não repete a validação do save nem testa o estado atual. Requer sSingleton e mStateMachine inicializados para GotoState; SetNextState só agenda um estado que FindStateById encontre. O estado registrado e o ciclo da máquina são necessários para chegar a Startup.
- Startup registra os quatro eventos de carga, pausa via Gameflow.SetGameSpeed(0, 0), executa PreWorldInitializers e então chama GameUtils.TransitionToLoadWorld. gGameUtils precisa estar inicializado. A função de Gameflow observada neste trecho controla velocidade, não seleciona o save.

Argumentos e campos antes da entrada nativa:

```csharp
// Representação C# do callsite IL_0024 de MainMenuModel, não código executado.
GameStates.TransitionToGameStateToInWorld(
    saveFile, metadata, InWorldState.SubState.LiveMode /* 0 */, false);
```

| Campo estático de GameStates | Token FieldDef | Valor no caminho do menu | IL de gravação em 0x0600920F |
|---|---|---|---|
| sLoadFileName | 0x04005A35 | filename = mSaveItem.mSaveFile | IL_0001 |
| sIsNewGame | 0x04005A36 | false | IL_0007 |
| sForceStateChange | 0x04005A38 | false | IL_000d |
| sSaveGameMetadata | 0x04005A39 | metadata = mSaveItem | IL_0013 |
| sWorldFileMetadata | 0x04005A3A | null | IL_0019 |
| sStartupState | 0x04005A3B | LiveMode = 0 | IL_001f |
| sIsAFreshGame | 0x04005A44 | false | IL_0025 |

get_IsTravelling (0x0600919D) lê sIsChangingWorlds (0x04005A41), conforme GameStates.il:761. Se true, o método agenda TravelArrival=10 em IL_0033; caso contrário, ToInWorld=3 em IL_003a. O construtor ToInWorldState usa IDs 3/3, conforme ToInWorldState.il:100. Os valores de GameState e de InWorldState.SubState constam no dump completo Sims3GameplaySystems, linhas 1475189 e 1483051.

Origem e tipo do nome/strid:

- MainMenu.InitSaveGameMetadata (0x0600104D) enumera WorldFileSearch(1) e copia a string retornada para SaveGameMetadata.mSaveFile, sem transformação: MainMenu.il:3075-3093, IL_0036. A string percorre mSaveItem.mSaveFile -> saveFile -> sLoadFileName -> GameUtils.worldFile sem concatenação ou conversão nesses callsites.
- Nesta rota, a entrada nativa recebe worldFile como LPWStr (UTF-16 terminada em zero). Não há conversão gerenciada desse argumento para ID inteiro ou para LoadSaveFileInfo.NativeHandle.
- O nome **strid** pertence à API separada ScriptCore.LoadSaveManager.CreateLoadSaveFileInfo(string strid), token 0x06000F34. IL_0001 chama LoadSaveManager_CreateLoadSaveFileInfo_Impl(string marshal(lpwstr) strid), token 0x06000F0F, que retorna uint32; IL_0006 encapsula esse handle em LoadSaveFileInfo. Evidência: managed-flow-extracted-ScriptCore_LoadSaveManager.il:110 e :495.
- ScriptCore.LoadSaveManager.LoadGame(LoadSaveFileInfo info), token 0x06000F38, lê info.NativeHandle em IL_0001 e chama LoadSaveManager_LoadGame_Impl(uint32 h), token 0x06000F12, em IL_0006. Retorno bool marshal(int8). Evidência: mesmo arquivo:124 e :546.
- Não foi observado nesta análise o valor de strid passado à API separada CreateLoadSaveFileInfo. Não há evidência para substituir worldFile pelo caption da UI ou para calcular um ID numérico.

Corroboração com evidências REA já salvas, sem consultar a sessão compartilhada:

- artifacts/managed-boundary.json:37991-38000 confirma ScriptCore.GameUtils.TransitionToLoadWorld, caller token 0x06000AEF, chamando GameUtils_TransitionToLoadWorldImpl, token 0x06000AA4, em IL offset 1.
- artifacts/load-evidence-functions.json:8-10 contém MOV EAX,[0x011d4bbc]; RET para 0x7692b0. Seu pseudocódigo em :93635 lê esse global; nenhum acesso TLS aparece nesse getter. Evidence ID ev_1b9360e13ad38eec8dbb99f294265b48ff2d3c963ac5fb0eb7fc758c5bff666d. Isso não liga, por si só, nenhum endereço nativo ao P/Invoke de transição.

Informações de runtime fornecidas pelo usuário, não reproduzidas nem verificadas ao vivo nesta análise:

- Tabela {function,name} em VA 0x11601d8: Create=0x743050; LoadGame=0x742ac0; os endereços antigos eram SaveGame/SaveWorld.
- Carga manual: nome Sunset Valley.sims3, AACCE0 e sequência EC7216 -> AB14B0 / EC7226 dentro de EC7140.
- Wrapper EC1180 recebe runtime string, usa host vt+58, obtém wchar* em retorno+8, lê máquina em [0x11ff7ac] e chama EC7540. Este constrói GameStateInWorld (vt=0x10f4738, +0x10 nome, +0x0c máquina) e EC5110 agenda ID 0x28d6958.
- O valor Sunset Valley.sims3 é compatível com o argumento worldFile que o IL passa intacto. A associação de EC1180 a GameUtils_TransitionToLoadWorldImpl foi depois confirmada pelo usuário e também reproduzida estaticamente na tabela do executável local. O ID nativo 0x28d6958 não é o enum gerenciado GameState.ToInWorld=3.

Identidade dos assemblies analisados (SHA-256):

| Assembly em artifacts/references | Extraído correspondente | SHA-256 |
|---|---|---|
| UI.dll | artifacts/gameplay/F7C3ADE896D4E765.dll | 212c119ecb7e57d72e4340975fd2cc17e6a6c9ae06d4a4e6aa9a63bdfe90c1f5 |
| Sims3GameplaySystems.dll | artifacts/gameplay/03D6C8D903CE868C.dll | 1e323c53399b18cc1fadb1b4a737534904f5eefd97c4b75cdff31dbfe8bb9ac5 |
| SimIFace.dll | referência local | f810e3c2e8bed69c70eb8467b0e579fac7e06034d6002acab845a03c309922e8 |
| ScriptCore.dll | referência local | d819df03e3e6d28c5c79334f7a69d92cef80fe6a98411d1f98f21b6169677f68 |

Ferramenta: ildasm.exe 3.5.30729.1 existente no ambiente, /text /utf8 /tokens /noca /nobar. scripts/managed-flow-inspect.js produz os dumps e os recortes preservando tokens e offsets. Não houve chamada MCP REA, execução do jogo, alteração de launcher/hook, commit, push ou instalação de dependências.

Para os trechos nativos, foi usado dumpbin 14.44.35228.0 existente no BuildTools. TS3W.exe lido em disco: SHA-256 10b2423e2368e161774462b0ef1960231ad0af298d564a7bb6a6e78c5e880609, ImageBase 0x400000. Endereços nativos deste relatório são VAs nessa imagem, não RVAs.
