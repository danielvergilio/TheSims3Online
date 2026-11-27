<!-- project-agility-rule -->
Regra permanente: agilidade sem overengineering, reutilizar o existente e validar de forma focada. Consultar AGENTS.md e NRAAS-CONSULTA.md.

# Documentos temporarios para cada inicio

Atualizacao de desempenho posterior: [PERFORMANCE-MULTIPLAYER.md](PERFORMANCE-MULTIPLAYER.md) registra os hashes atuais; os hashes na validacao abaixo preservam a etapa original dos perfis temporarios.

Implementado em 01/11/2026. Os atalhos oficiais de par local, cliente online, nova partida e reconexao usam uma pasta nova por processo em `%LOCALAPPDATA%/TS3Multiplayer/runtime/<UUID>/Documents`. Se LOCALAPPDATA estiver ausente, usa a pasta temporaria do sistema. O perfil pessoal e o antigo segundo perfil sao somente fontes de preferencias e identificadores estaveis.

O comportamento anterior nao era um perfil descartavel limpo: o primeiro jogador usava Documentos diretamente; o segundo reutilizava `artifacts/second-game/Documents`, recebendo packages pessoais por `prepareLocalTestContent`. Essa copia de mods deixou de participar do fluxo de inicializacao.

## Conteudo permitido

- Copia somente `Options.ini`, aplicando a politica comum de autonomia/progressao/envelhecimento. Sem esse arquivo, gera `[Options]` com a politica.
- Cria `Mods/Resource.cfg` proprio, permitindo apenas `Packages/TS3MultiplayerObservation.package`, e copia o pacote multiplayer conhecido dos artifacts.
- Cria Saves e Library novos. O mundo vem do servidor por HTTP, sem copiar os saves locais de cada jogador.
- Nao copia Mods pessoais, Resource.cfg pessoal, DCCache, DCBackup, InstalledWorlds, SavedSims, Collections, UserPresets ou caches antigos. Nenhuma dessas pastas e apagada ou editada no perfil pessoal.

Em 02/11/2026, o usuario solicitou explicitamente NoIntroMaxis. Os 14 recursos de video desse pacote foram isolados na fonte canonica `probe/resources/NoIntroMaxis.package` e sao incorporados ao pacote multiplayer por `tools/embed-nointro.js`. O runtime continua carregando somente `TS3MultiplayerObservation.package`; nenhum launcher consulta ou copia os Mods pessoais para obter NoIntroMaxis. O asset revisado tem SHA-256 `f640358b905870a85e4eb7a02179efe70bcc82a845887f659df1556f7fa7e645`: apenas 14 recursos `B1CC1AF6` de 72 bytes e um NameMap, sem codigo gerenciado. A mescla inclui somente os videos e conserva os bytes dos recursos originais do MP, inclusive script, XML e NameMap.

`node .\tools\test-nointro.js` passou 14 verificacoes de procedencia, mescla, preservacao do pacote original, repeticao sem duplicatas e rejeicao de conflito/recurso alterado. O teste do perfil limpo continua verificando a lista de um unico package e seu hash. Essa validacao e estatica; a ausencia das aberturas EA/Maxis ainda depende de observacao no proximo inicio do jogo.

Antes de executar, `runtimeProfile.verify()` confirma a identidade e os caminhos da pasta, a politica de preferencias, o Resource.cfg exato, a lista restrita de arquivos e o SHA-256 do pacote. Rejeita links/junctions e conteudo extra. O launcher exige esse perfil verificado; os atalhos nao instalam packages nem alteram Options.ini em Documentos pessoais.

## Identidade, redirecionamento e encerramento

`documents` indica o caminho temporario efetivamente usado pelo jogo. `identityDocuments` identifica o perfil logico persistente do jogador. Credenciais de retorno e locks ficam fora da pasta descartavel, em LOCALAPPDATA/TS3Multiplayer/identities. Trocar de UUID nao cria outro jogador nem perde o checkpoint.

O ambiente sempre aponta `TS3_TEST_DOCUMENTS` e `TS3_MP_DOCUMENTS` para o mesmo runtime. A bridge intercepta o consumidor SHGetFolderPathW ja comprovado historicamente no segundo perfil. Agora exige os dois caminhos validos/equivalentes e os hooks necessarios; uma falha gera `ISOLATED_PROFILE` e encerra a instancia com alerta, sem continuar usando Documentos reais. O mutex conhecido do jogo passou a usar um nome por PID, com a mesma traducao em Create/Open, permitindo isolar as duas instancias.

Depois de cada processo encerrar, o log `TS3MultiplayerObservation.log` e copiado para `diagnostics` no cache daquela conexao. A pasta temporaria e entao removida, verificando o marcador e recusando links antes da exclusao. Se o launcher for encerrado abruptamente, uma pasta pode permanecer para diagnostico; um novo inicio sempre cria outro UUID e nao a reutiliza.

O servidor calcula um fingerprint canonico limpo sem consultar Mods pessoais. Cada cliente verifica o conteudo de seu runtime. O handshake agora inclui `contentmode=base-only-clean-profile-v1`; o caminho original do baseline administrado pelo servidor permanece o mesmo.

## Validacao

Passaram37 verificacoes do perfil limpo,10 do launcher com processo simulado,12 de JOIN/download reais com dois runtimes e Mods/CC nas fontes pessoais,35 de reconexao entre pastas diferentes,8 de compatibilidade,27 do cliente e586 do conjunto de rede. A bridge compilou e passou nos testes legados com28 verificacoes novas de redirecionamento/mutex/falha visivel. Nenhum jogo foi aberto nesta rodada.

Pacote preservado: `c77771fbfe83032dc90d5c458697611a50a8768bef571057c3b67750bb1a902b`. Bridge atual: `5681cc0aad8c826b9ece5fcb596bf6c53029cbb63f3a5fde39d44008c9c39e6a`. Atualizacao preparada para o proximo inicio. O primeiro teste dessa politica deve usar `Nova-Partida-Multiplayer.cmd`, pois o modo de conteudo mudou. A validacao real no TS3 continua pendente; o teste simulado nao comprova todo acesso dinamico a pastas pelo motor.
