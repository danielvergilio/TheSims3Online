<!-- project-agility-rule -->
Regra permanente: agir com agilidade, evitar overengineering, reutilizar o existente e validar de forma focada; aprofundar com REA/Ghidra apenas quando necessário. Consulte AGENTS.md e NRAAS-CONSULTA.md na raiz do projeto.

# The Sims 3 — abrir diretamente em um save

Registro técnico e operacional da descoberta validada em **30/10/2026**. As seções de launcher e perfis descrevem aquela etapa histórica; o fluxo `/2` atual baixa o baseline do servidor para um perfil temporário limpo, como descrito em [README.md](README.md) e [REDE-E-SERVIDOR.md](REDE-E-SERVIDOR.md).

O levantamento posterior dos demais argumentos está em [ARGUMENTOS-TS3W.md](ARGUMENTOS-TS3W.md): 239 nomes recuperados e 24 famílias indexadas, com consumidores, tipos de leitura e limites da cobertura. Somente `worldFile` e `w` têm validação anterior em execução nesta investigação.

## 1. A solução que funcionou

O jogo já contém um caminho de inicialização por linha de comando para carregar um save sem abrir o menu visual:

~~~text
TS3W.exe -w -worldFile:"Sunset Valley.sims3"
~~~

O argumento decisivo é `-worldFile:"Sunset Valley.sims3"`. O `-w` mantém o jogo em janela.

O valor é **o nome da pasta do save, incluindo a extensão `.sims3`**:

~~~text
%USERPROFILE%\Documents\Electronic Arts\The Sims 3\Saves\
└── Sunset Valley.sims3\
    ├── Meta.data
    ├── Sunset Valley_0x0859db3c.nhd
    ├── Sunset Valley_0x0859db3cExportDB.package
    └── outros arquivos do save
~~~

Para esse save, o argumento validado foi `Sunset Valley.sims3`, e não `Sunset Valley_0x0859db3c` nem o arquivo `.nhd`.

A solução usa o autoload que já existe no jogo. Não depende de automação de cliques, alteração do `TS3W.exe` em disco ou um mod `.package` criado para o autoload. O launcher final também não injeta `TS3AutoLoadHook.dll`.

Os mods e componentes que o multiplayer já utilizava são uma questão separada: não foram removidos nem substituídos por essa descoberta.

### O que foi pulado e o que permanece

| Etapa | Resultado observado |
|---|---|
| Inicialização dos recursos do motor | Continua acontecendo. |
| Menu principal para escolher uma partida | Dispensado. |
| Seleção manual do save | Dispensada. |
| Clique no botão de jogar | Dispensado. |
| Confirmação de continuar sem login, no fluxo de abertura do save | Não foi exigida nos testes por `worldFile`. |
| Carregamento dos dados do mundo, lotes, Sims e interface | Continua acontecendo. |
| Entrada na casa, família e controles do modo Live | Confirmada em duas execuções. |

Não foram eliminados todos os loadings. Foi eliminada a intervenção nos menus entre a inicialização e a carga da partida. Não foi demonstrado um modo de pular a leitura dos recursos necessários ao motor ou dos dados do save.

## 2. Como executar agora

### 2.1. Teste recomendado: uma única instância

No PowerShell, a partir da raiz do projeto:

~~~powershell
node .\scripts\start-one-autoload-test.js
~~~

O script:

1. Consulta `tasklist.exe` e recusa abrir outra instância se já existir `TS3W.exe`.
2. Localiza o save no perfil principal.
3. Executa o jogo com `-w` e `-worldFile:"nome.sims3"`.
4. Imprime PID, save e argumentos usados.
5. Acompanha o processo do jogo até ele encerrar.

Registro da execução validada:

~~~json
{"pid":8772,"save":"Sunset Valley.sims3","args":["-w","-worldFile:\"Sunset Valley.sims3\""],"injection":false,"uiInput":false}
~~~

O terminal permanecer aberto enquanto o jogo estiver aberto é esperado. Não é necessário clicar no save para o teste passar.

### 2.2. Comando direto em PowerShell

Esta forma também foi usada no teste bem-sucedido:

~~~powershell
Start-Process -FilePath 'C:\Program Files (x86)\Steam\steamapps\common\The Sims 3\Game\Bin\TS3W.exe' -ArgumentList '-w','-worldFile:"Sunset Valley.sims3"' -WorkingDirectory 'C:\Program Files (x86)\Steam\steamapps\common\The Sims 3\Game\Bin'
~~~

As aspas em torno do valor são importantes para nomes com espaços. O exemplo acima é PowerShell.

### 2.3. Escolher outro save pelo launcher

A variável `TS3_AUTOLOAD_SAVE` agora é uma configuração do nosso launcher:

~~~powershell
$env:TS3_AUTOLOAD_SAVE = 'Minha Partida.sims3'
node .\scripts\start-one-autoload-test.js
Remove-Item Env:\TS3_AUTOLOAD_SAVE
~~~

Substitua `Minha Partida.sims3` pelo nome exato de uma pasta existente em `Saves`. Remover a variável apenas desfaz a configuração da sessão do terminal; não remove nenhum save.

Comportamento atual de `resolveSave()`:

- Procura diretórios terminados em `.sims3` no perfil escolhido.
- Se a variável foi definida, usa seu nome final, inclusive quando recebeu um caminho completo legado.
- Sem configuração, prefere `Sunset Valley.sims3` quando essa pasta existe.
- Caso contrário, usa o primeiro candidato retornado pela enumeração. **Não seleciona automaticamente o save mais recente.**
- Recusa nomes inexistentes entre os candidatos, aspas e quebras de linha.

O caminho completo legado é reduzido ao nome da pasta. Isso não faz o jogo trocar de perfil nem carregar um save arbitrário de outra pasta.

A variável é lida pelo launcher e removida do ambiente enviado ao jogo. Isso evita reativar o experimento antigo de autoload existente no pacote de observação.

### 2.4. Pelo multiplayer

O atalho existente é:

[Iniciar-TS3-Multiplayer.cmd](Iniciar-TS3-Multiplayer.cmd)

Ele chama `tools/start-two-games.js`. O launcher foi atualizado para usar `worldFile` nas duas instâncias, preservando seu relay e o organizador de janelas.

Na revisão de opções do multiplayer em 30/10/2026, o helper comum passou a incluir também `-disablestoryprogression`. Isso impede a ativação inicial da progressão da história da EA; os dois perfis já tinham `enablestoryprogression = 0`. A alteração nova foi verificada por análise do consumidor e pelos testes do launcher, sem uma nova execução do jogo. A avaliação das demais opções está em [OPCOES-MULTIPLAYER.md](OPCOES-MULTIPLAYER.md).

| Instância | Raiz de documentos configurada |
|---|---|
| Principal | `%USERPROFILE%\Documents` |
| Convidado | `artifacts\second-game\Documents` |

Ambos os perfis precisam conter o save em:

~~~text
Electronic Arts\The Sims 3\Saves\Sunset Valley.sims3
~~~

O launcher valida a existência da pasta em cada perfil. Ele não copia nem sincroniza os dados do save como parte dessa seleção.

`TS3_TEST_DOCUMENTS` é um mecanismo já existente no projeto para o perfil da segunda instância; não é a opção nativa que resolveu o autoload.

**Limite da validação:** a entrada automática foi confirmada em duas execuções individuais. A abertura simultânea host/convidado não foi repetida nesta investigação, atendendo ao pedido de trabalhar com uma instância por vez.

## 3. Implementação no Node.js e o detalhe das aspas

Lógica comum:

[tools/game-startup.js](tools/game-startup.js)

Consumidores:

- [tools/start-two-games.js](tools/start-two-games.js)
- [tools/launch-second-game.js](tools/launch-second-game.js)
- [scripts/start-one-autoload-test.js](scripts/start-one-autoload-test.js)

Exemplo equivalente à inicialização do projeto, para código dentro de `tools/`:

~~~javascript
const { spawn } = require('node:child_process');
const {
  resolveSave,
  gameArguments,
  gameEnvironment,
} = require('./game-startup');

const bin = 'C:/Program Files (x86)/Steam/steamapps/common/The Sims 3/Game/Bin';
const exe = bin + '/TS3W.exe';
const save = resolveSave(process.env.USERPROFILE + '/Documents');

const game = spawn(exe, gameArguments(save), {
  cwd: bin,
  detached: true,
  stdio: 'ignore',
  windowsVerbatimArguments: true,
  argv0: '"' + exe + '"',
  env: gameEnvironment(),
});

game.once('error', error => console.error(error.message));
~~~

O script de teste em `scripts/` importa `../tools/game-startup`.

### Por que `windowsVerbatimArguments` e `argv0` aparecem juntos

`gameArguments()` devolve:

~~~javascript
['-w', '-disablestoryprogression', '-worldFile:"Sunset Valley.sims3"']
~~~

`windowsVerbatimArguments: true` preserva as aspas literais para o parser do jogo. Porém, o caminho do próprio executável também contém espaços.

Durante a repetição pelo Node, uma versão sem `argv0` explicitamente entre aspas iniciou processos que encerraram rapidamente com código `0`, sem produzir a execução esperada. Ao acrescentar `argv0: '"' + exe + '"'`, o jogo permaneceu em execução e o teste completo passou.

O conjunto validado foi:

~~~text
cwd = pasta Game\Bin
windowsVerbatimArguments = true
argv0 = caminho do TS3W.exe entre aspas
argumentos = -w -worldFile:"Sunset Valley.sims3"
~~~

Um PID impresso ou código de saída `0`, isoladamente, não comprova que o save abriu.

### Ambiente legado

`gameEnvironment()` preserva as demais variáveis e remove do ambiente filho:

~~~text
TS3_AUTOLOAD_SAVE
TS3_TRACE_ONLY
~~~

A primeira ainda pode escolher o save no launcher, mas não é enviada ao jogo. Isso evita que estratégias antigas de autoload atuem junto com o caminho nativo.

Não foi adicionada uma injeção alternativa como fallback.

## 4. Descoberta decisiva no código gerenciado

A descoberta estava em:

~~~text
Sims3.Gameplay.MainMenuState.Startup()
Assembly: Sims3GameplaySystems.dll
MethodDef: 0x06009075
~~~

O método consulta:

~~~csharp
CommandLine.FindSwitch("worldFile")
~~~

Na primeira entrada, se o valor existe e termina em `.sims3`, um ramo próprio prepara os metadados e agenda a transição sem criar o layout visual `GameEntryMainMenu`.

Representação simplificada do ramo relevante, **não transcrição do código-fonte original**:

~~~csharp
string file = CommandLine.FindSwitch("worldFile");

if (primeiraEntrada && file != null)
{
    file = file.Trim('"');

    if (file.ToLower().EndsWith(".sims3"))
    {
        var metadata = new SaveGameMetadata();
        metadata.mSaveFile = file;
        mainMenuModel.GetSaveFileDetails(ref metadata);

        GameStates.TransitionToGameStateToInWorld(
            file,
            metadata,
            InWorldState.SubState.LiveMode,
            true);
    }
}
else
{
    // Ramo que cria o layout visual do menu.
}

GameUtils.RemoveStartupScreen();
~~~

O método real também contém ramos para arquivos de mundo, opções de conteúdo e CAS. O exemplo mostra somente a decisão relevante ao save testado.

### Pontos exatos do IL

Fonte:

`artifacts/autoload-managed/managed-flow-extracted-Sims3_Gameplay_MainMenuState.il` (extração local, fora do Git)

| Offset IL | Operação |
|---|---|
| `IL_001e / IL_0023` | Carrega `"worldFile"` e chama `CommandLine.FindSwitch`. |
| `IL_00ba / IL_00c0` | Verifica primeira entrada e valor não nulo. |
| `IL_00d4` | Retira aspas das extremidades. |
| `IL_00de / IL_00e8` | Verifica o sufixo `.sims3` após `ToLower()`. |
| `IL_00ef–IL_010a` | Cria e preenche `SaveGameMetadata` e chama `GetSaveFileDetails`. |
| `IL_0116` | Chama `TransitionToGameStateToInWorld` com `force = true`. |
| `IL_011b` | Salta o ramo do menu visual. |
| `IL_018f` | Ramo de criação de `GameEntryMainMenu`, evitado no teste. |
| `IL_01bc` | Chama `GameUtils.RemoveStartupScreen()`. |

O retorno de `GetSaveFileDetails` é descartado nesse ramo do jogo. O launcher valida previamente a existência da pasta; isso não garante a integridade de todos os arquivos internos.

O **estado lógico** `MainMenuState` ainda executa sua inicialização. Isso não exige criar ou exibir a **tela visual** do menu.

Pular toda essa inicialização foi uma causa do experimento que carregava dados nativos, mas deixava a tela inicial com a barra em 100%. `worldFile` permite executar a preparação necessária e dispensar a seleção visual.

## 5. Fluxos manual e embutido

### Caminho manual identificado

~~~text
MainMenu.OnSaveItemSelect
  -> grava o SaveGameMetadata selecionado
  -> OnSavedGamesPlayButtonClick
  -> agenda SavedGameTask no simulador
  -> MainMenuModel.LoadAndTransitionToSaveGame
  -> GameStates.TransitionToGameStateToInWorld(..., force=false)
  -> StateMachine.SetNextState(ToInWorld = 3)
  -> ToInWorldState.Startup
  -> GameUtils.TransitionToLoadWorld
  -> transição nativa
~~~

A seleção simples atualiza o save usado pelo botão; não necessariamente inicia a carga. O aviso de login pertence a esse fluxo de interface e pode interrompê-lo.

### Caminho embutido validado

~~~text
TS3W.exe -worldFile:"Sunset Valley.sims3"
  -> inicialização normal dos recursos
  -> MainMenuState.Startup
  -> FindSwitch("worldFile")
  -> SaveGameMetadata + GetSaveFileDetails
  -> TransitionToGameStateToInWorld(..., force=true)
  -> RemoveStartupScreen
  -> ToInWorldState.Startup
  -> preparação e eventos de carregamento
  -> GameUtils.TransitionToLoadWorld
  -> carga nativa do save
  -> prontidão da cena
  -> InWorldState / interface Live
~~~

### Preparação gerenciada

`GameStates.TransitionToGameStateToInWorld` configura:

| Campo | Valor nesse caminho |
|---|---|
| `sLoadFileName` | `Sunset Valley.sims3` |
| `sIsNewGame` | `false` |
| `sForceStateChange` | `true` no ramo embutido; `false` no caminho manual observado. |
| `sSaveGameMetadata` | Metadados do save. |
| `sWorldFileMetadata` | `null` no overload para save. |
| `sStartupState` | `LiveMode = 0` |
| `sIsAFreshGame` | `false` |

`ToInWorldState.Startup()` registra eventos de início, status, término e falha da carga, pausa a simulação, executa `PreWorldInitializers` e solicita a transição nativa. Também prepara a tela de loading.

Depois, `SceneReadyTask` aguarda avaliação de frame, lotes detalhados e prontidão da cena antes de agendar `InWorld = 4`. O estado de mundo executa os inicializadores posteriores e segue para a interface jogável.

Um retorno positivo da rotina nativa não prova, sozinho, que todo esse ciclo terminou.

## 6. Ligação com o TS3W.exe

### Identidade do alvo

~~~text
C:\Program Files (x86)\Steam\steamapps\common\The Sims 3\Game\Bin\TS3W.exe

Arquitetura: PE x86
Base preferida: 0x400000

SHA-256:
10b2423e2368e161774462b0ef1960231ad0af298d564a7bb6a6e78c5e880609
~~~

O hash foi conferido novamente durante a elaboração deste documento.

Os endereços abaixo pertencem a essa imagem. Não são uma API universal para outros builds. O launcher final não depende deles.

| VA | RVA | Identificação |
|---|---|---|
| `0xEC2730` | `0xAC2730` | `GameUtils_GetCommandLineSwitch` |
| `0xEC1180` | `0xAC1180` | `GameUtils_TransitionToLoadWorldImpl` |
| `0xEC0F10` | `0xAC0F10` | `GameUtils_RemoveStartupScreen` |
| `0xEC7540` | `0xAC7540` | Constrói/agenda o estado nativo de mundo com o nome do arquivo. |
| `0xAACCE0` | `0x6ACCE0` | Resolve/cria a informação nativa do save no fluxo capturado. |
| `0xAB14B0` | `0x6B14B0` | Rotina interna de carga observada. |
| `0x743050` | `0x343050` | `LoadSaveManager_CreateLoadSaveFileInfo_Impl` |
| `0x742AC0` | `0x342AC0` | `LoadSaveManager_LoadGame_Impl` |
| `0x742A50` | `0x342A50` | `LoadSaveManager_SaveGame_Impl` |
| `0x743680` | `0x343680` | `LoadSaveManager_SaveWorld` |

Para esta imagem:

~~~text
RVA = VA - 0x400000
endereço em execução = base real do módulo + RVA
~~~

Offset de arquivo PE é outra coordenada, resolvida pela tabela de seções. Não deve ser confundido com VA ou RVA, mesmo quando valores coincidirem.

### A tabela que corrigiu as identificações

Os pares são duas palavras de 32 bits:

~~~text
[ponteiro da função][ponteiro do nome]
~~~

| Entrada da tabela | Função | Nome |
|---|---|---|
| `0x11601D8` | `0x743050` | `LoadSaveManager_CreateLoadSaveFileInfo_Impl` |
| `0x11601E0` | `0x742A50` | `LoadSaveManager_SaveGame_Impl` |
| `0x11601E8` | `0x742AA0` | `LoadSaveManager_ResetSaveLocation_Impl` |
| `0x11601F0` | `0x742AC0` | `LoadSaveManager_LoadGame_Impl` |
| `0x11601F8` | `0x743680` | `LoadSaveManager_SaveWorld` |
| `0x1196120` | `0xEC1180` | `GameUtils_TransitionToLoadWorldImpl` |

A leitura antiga associava o nome à função seguinte. Assim, `SaveGame` e `SaveWorld` foram chamados como se fossem `CreateLoadSaveFileInfo` e `LoadGame`. Os retornos desses testes não validavam o autoload.

### Parser da opção

~~~text
CommandLine.FindSwitch("worldFile")
  -> GameUtils.GetCommandLineSwitch
  -> ScriptCore / GameUtils_GetCommandLineSwitch
  -> consulta ao parser nativo
~~~

O parser em `0x58CD70` reconhece separadores `:` e `=` na análise estática. A consulta passa por `0x58A930`, `0x58B880` e `0x58C380`.

**Sintaxe testada em execução:** `-worldFile:"Sunset Valley.sims3"`.

A forma com `=` não foi testada. Também não foi validada como equivalente a forma `-worldFile "Sunset Valley.sims3"` com valor em argumento separado.

### Representação de string na fronteira nativa

O metadata gerenciado declara `marshal(lpwstr)`. No host observado, a conversão dessas entradas passa por um método de vtable em `+0x58`. A implementação em `0xD71000` devolve o argumento deslocado em oito bytes.

Isso explica por que passar manualmente um ponteiro UTF-16 comum não reproduzia a representação esperada: somar oito bytes a esse texto faria a leitura começar quatro caracteres UTF-16 adiante.

O layout completo do objeto de string não foi estabelecido. Não se deve generalizar o deslocamento para todo P/Invoke nem atribuí-lo automaticamente a Mono ou CLR padrão.

A solução final deixa o parser e o runtime do jogo fornecerem o argumento.

## 7. O que falhou e o que aprendemos

### 7.1. Nome lógico não é nome da pasta do save

`Sunset Valley_0x0859db3c` identifica o arquivo de mundo dentro do save. O valor real capturado para a carga foi `Sunset Valley.sims3`.

### 7.2. A API de baixo nível não substitui a transição completa

O caminho gerenciado do botão chega a `GameUtils.TransitionToLoadWorld` depois de preparar `GameStates` e `ToInWorldState`. `LoadSaveManager` é parte do sistema, não toda a operação.

### 7.3. A tabela estava sendo lida deslocada

A associação errada entre função e nome fez as primeiras tentativas usarem rotinas de salvar. Uma string próxima de uma função não é prova de que aquela função implemente o nome.

### 7.4. Handle não zero não prova que o save abriu

Um handle pode indicar apenas que uma estrutura ou referência foi criada. Não prova que o mundo certo e a interface Live estejam utilizáveis.

### 7.5. Retorno zero não foi prova de sucesso assíncrono

Houve uma conclusão anterior incorreta de que `0` seria compatível com sucesso assíncrono. A execução usada como prova havia recebido cliques e não era uma demonstração limpa. Essa conclusão foi retirada.

O resultado atual se baseia em duas novas execuções sem cliques; uma delas também registrou a rotina correta de carga retornando `1`.

### 7.6. Carregar o estado nativo cedo demais deixou a tela inicial presa

Um experimento redirecionou a solicitação de menu para o estado nativo de mundo. A carga retornou `1`, mas a tela inicial permaneceu com a barra cheia.

Isso mostrou que aceitar o save no código nativo não substitui a preparação gerenciada, retirada da tela inicial e callbacks de prontidão.

`native/autoload_transition_hook.cpp` e scripts Frida dessa tentativa são experimentais. Não são usados pelo launcher final. Compilar esse hook não é necessário para abrir o save.

### 7.7. Inicialização não é necessariamente o handler do clique

Uma gravação em estado global durante a inicialização foi interpretada como a ação do botão. Um teste posterior não confirmou essa ligação.

O rastreamento útil passou a observar poucas funções do fluxo real, como `0xAACCE0`, `0xAB14B0` e seus chamadores.

### 7.8. Instrumentar chamadas demais contaminou o teste

A instrumentação de centenas de instruções de leitura contaminou uma execução. A coleta focada produziu evidência mais útil.

A cadeia manual levou de `0xEC7140` às chamadas `0xAACCE0` e `0xAB14B0`. A investigação dos chamadores revelou a transição de estado e orientou a busca no IL.

### 7.9. Memória adicional não substitui encontrar a entrada correta

O Ghidra observado tinha `-Xmx6144M`, teto de heap de 6 GB. A análise completa era pesada; cancelar a importação repetidamente descartava o trabalho da base temporária.

Heap da JVM, heap do Node e heap de um worker de regex do REA são limites diferentes. Aumentar o worker de regex não aumenta a memória do Ghidra.

A solução veio da combinação de IL gerenciado, tabela nativa correta e observação pelo REA/Frida. Não dependeu de uma análise completa finalizada de todo o executável no Ghidra.

As mudanças temporárias nos limites de regex e decompilação do REA foram revertidas.

## 8. Ferramentas e função de cada uma

| Ferramenta | Papel |
|---|---|
| REA MCP 6.8.0 | Identidade do alvo, sessões e instrumentação Frida com evidências estruturadas. |
| Ghidra 12.1.4 | Análise estática nativa; a importação completa permaneceu custosa e não foi requisito do resultado final. |
| Frida via REA | Argumentos, retornos, backtraces e observação da transição real. |
| `ildasm.exe` 3.5.30729.1 já instalado | Leitura do IL dos assemblies, incluindo `MainMenuState.Startup`. |
| `dumpbin` 14.44.35228.0 já instalado | Disassembly focada de parser e rotinas nativas. |
| Scripts Node | Leitura PE, associação de nomes/endereço e implementação do launcher. |
| Computer Use | Carga manual de referência e inspeção visual; sem cliques nas duas execuções finais. |

Análise estática estabelece os ramos existentes no código. A execução e a imagem do modo Live confirmaram o comportamento para este alvo e save.

## 9. Validação final

| Execução de 30/10/2026 | Inicialização | Instrumentação | Entrada manual para abrir o save | Resultado |
|---|---|---|---|---|
| PID `21040` | Comando direto com `worldFile` | Frida via REA como observador; sem DLL de autoload. | Zero cliques ou teclas. | Casa, família Andrews e controles Live visíveis. |
| PID `8772` | `node .\scripts\start-one-autoload-test.js` | Sem Frida e sem DLL de autoload. | Zero cliques ou teclas. | Mesmo save e interface Live visíveis. |

Na primeira execução:

~~~text
built-in-worldFile-transition
    save = Sunset Valley.sims3
    tid  = 19632

builtin-native-load-start

builtin-native-load-result
    result = 1
~~~

As capturas visuais ficaram registradas na conversa das ferramentas. Não foi criado um arquivo independente de screenshot como parte dessa evidência.

Registro estruturado:

`artifacts/autoload-worldfile-proof.json` (evidência local, fora do Git)

Evidence ID: `ev_0b808aeac781efef56ad03133c94c65289e9d68d96479eeb8528c2139767b374`.

O registro Frida isolado não contém hash do artefato nem informa a arquitetura. A identidade do `TS3W.exe` foi conferida separadamente. Essas limitações devem permanecer no JSON original.

Os PIDs são históricos. Não devem ser usados para encerrar processos em testes futuros.

As instâncias foram encerradas ao final; sessões Frida e a análise pesada do Ghidra foram fechadas, com verificação dos processos de jogo/análise na limpeza.

## 10. Critério de aceitação para repetir

1. Confirmar que não há outro `TS3W.exe` aberto.
2. Confirmar a pasta do save no perfil escolhido.
3. Executar o script de uma instância.
4. Conferir o comando real do processo, inclusive aspas e `worldFile`.
5. Não clicar no save nem confirmar diálogos para “ajudar” o teste.
6. Aguardar inicialização e carga do mundo.
7. Confirmar casa/família e controles Live na janela correta.
8. Encerrar a execução de teste depois de registrar o resultado.

Chegar ao menu aguardando seleção é falha do autoload nessa execução. Um clique posterior não transforma isso em sucesso do launcher.

Ficar indefinidamente na tela inicial com a barra cheia também não é sucesso, mesmo com retorno nativo positivo.

A confirmação mais forte é repetir pelo launcher final sem instrumentos de pesquisa e obter o save jogável sem intervenção.

## 11. Arquivos para manutenção

| Arquivo/pasta | Papel |
|---|---|
| `tools/game-startup.js` | Resolução do save, argumentos e ambiente comum. |
| `tools/start-two-games.js` | Launcher multiplayer usando `worldFile`. |
| `scripts/start-one-autoload-test.js` | Repetição controlada de uma instância. |
| `Iniciar-TS3-Multiplayer.cmd` | Atalho multiplayer existente. |
| `tools/game-startup.test.js` | Testes de argumentos, ambiente e resolução do save. |
| `INVESTIGACAO.md` | Índice geral e resultado atual. |
| `scripts/managed-flow-findings.md` | Assinaturas, tokens e referências detalhadas. |
| `scripts/managed-flow-inspect.js` | Reprodução de dumps e recortes IL. |
| `scripts/managed-flow-native-table.js` | Entradas nativas de GameUtils. |
| `scripts/map-native-loadsave.js` | Tabela de LoadSaveManager. |
| `artifacts/autoload-managed/` | Dumps IL/RES derivados. |
| `artifacts/autoload-worldfile-proof.json` | Evidência da primeira execução final. |
| `native/autoload_hook.cpp` e `native/autoload_transition_hook.cpp` | Experimentos históricos, fora do fluxo final. |

Os dumps IL/RES foram movidos para `artifacts/autoload-managed/`, pasta ignorada por Git. Continuam disponíveis localmente, mas não passam a ser versionados automaticamente.

`managed-flow-inspect.js` foi ajustado para gerar novos dumps nessa pasta. Alguns comentários dos dumps antigos ainda registram o caminho de origem anterior. Offsets IL e números de linha do conteúdo extraído foram preservados.

Relatório técnico complementar:

[scripts/managed-flow-findings.md](scripts/managed-flow-findings.md)

## 12. Verificações de código

A partir da raiz:

~~~powershell
node --test .\tools\game-startup.test.js
node --check .\tools\game-startup.js
node --check .\tools\start-two-games.js
node --check .\scripts\start-one-autoload-test.js
git diff --check
git status --short
git diff
~~~

Os três testes verificam:

1. O argumento exato `-worldFile:"Sunset Valley.sims3"`.
2. A exclusão das variáveis antigas no ambiente filho, preservando o perfil de teste.
3. A resolução da pasta no perfil escolhido e a rejeição de save inexistente.

Esses testes não abrem o jogo. Protegem a montagem do launcher; o comportamento completo foi validado em execução.

O checkout tinha muitos arquivos ainda não rastreados por Git. Portanto, `git diff` e `git diff --check` sozinhos não demonstram a validação de todos os arquivos novos.

## 13. Limites do resultado

- Validado neste hash de executável e no save `Sunset Valley.sims3`.
- Não validado em outras versões, distribuições, executáveis ou macOS.
- Não elimina todos os loadings.
- Não revalida a abertura simultânea host/convidado nesta rodada.
- A checagem de pasta não é uma verificação completa da integridade do save.
- Autoload não implementa sincronização multiplayer nem cria sessão de rede dentro do save.
- A solução final não exigiu reinstalar dependências, mudar políticas do Windows ou alterar o executável.
- Não houve commit ou push como parte desta implementação.

## 14. Como reencontrar a solução em outro build

1. Identificar o executável e registrar seu hash.
2. Inspecionar `MainMenuState.Startup`, `GameStates` e `ToInWorldState` nos assemblies de inicialização.
3. Procurar `CommandLine.FindSwitch` e verificar o ramo `worldFile`.
4. Conferir sufixo, metadados, estado agendado e retirada da tela inicial.
5. Verificar parser nativo e sintaxe de aspas/separadores se necessário.
6. Se precisar de instrumentação, observar poucas entradas e distinguir VA, RVA e offset de arquivo.
7. Testar com uma instância e sem intervenção manual.
8. Repetir pelo launcher final sem Frida antes de concluir.

A descoberta central é: **o jogo já sabe abrir diretamente uma pasta de save pela opção `worldFile`, executando a preparação gerenciada de que a interface precisa.**
