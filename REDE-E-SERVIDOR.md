<!-- project-agility-rule -->
Regra permanente: agilidade sem overengineering, reutilizar o existente e validar de forma focada. Consultar AGENTS.md e NRAAS-CONSULTA.md.

# Clientes em computadores separados

Otimizacoes atuais, medidas e hashes compilados: [PERFORMANCE-MULTIPLAYER.md](PERFORMANCE-MULTIPLAYER.md).

Todos os clientes agora usam [perfis temporarios limpos](PERFIL-TEMPORARIO.md), inclusive os dois jogadores no mesmo PC. Identidade persistente, cache de rede e Documentos usados pelo jogo sao caminhos separados.

Politica de versao e selecao de expansoes: [JOGO-BASE-E-VERSAO.md](JOGO-BASE-E-VERSAO.md). O handshake atual exige a build Steam suportada e o modo somente base; expansoes instaladas porem desativadas nao distinguem os fingerprints dos clientes.

O fluxo atual usa `TS3-MULTIPLAYER/2` e relay de eventos `/10`. Relogio coordenado pelo servidor, reservas de acoes simultaneas, verificacao de divergencias e recuperacao por checkpoints estao descritos em [SINCRONIZACAO-E-RECUPERACAO.md](SINCRONIZACAO-E-RECUPERACAO.md). O teste de gameplay `/1` registrado abaixo e historico. Houve depois provas reais pontuais no `/2`, inclusive `GoHome flags=0` em duas instancias locais; elas nao validam gameplay geral, entrada tardia ou duas maquinas fisicas. Veja [RETOMAR-ESTADO-VIVO.md](RETOMAR-ESTADO-VIVO.md).

Esta etapa elimina a pasta compartilhada entre os jogos. Cada cliente tem um cache local exclusivo; o servidor recebe e entrega familias, inventarios, interacoes completas, planos de teleporte e registros de eventos. O save inicial tambem vem do servidor, com manifesto de tamanho e SHA-256. O cache continua existindo em disco para as APIs de importacao do TS3, mas nenhum cliente precisa acessar o disco de outro.

## Ordem e responsabilidades

1. Servidor administra o save base, cria a sessao e atribui identidade, slot e credencial de cada jogador. PID do Windows nao identifica jogadores na rede.
2. Launcher recebe o mundo pela rede, verifica os arquivos e cria uma copia descartavel no perfil local. Cache termina no mesmo sessionId em todos os clientes para preservar a seed das decisoes replicadas.
3. Cliente publica conteudos imutaveis e propoe uma acao. Servidor confere dono, conteudo e checksum, admite a acao e transmite o commit a todos, inclusive ao autor. A interacao original aguarda essa confirmacao; o retorno nao cria uma segunda interacao.
4. Nenhum jogador tem papel fixo de host. Servidor valida e ordena commits, decide o relator de cada par de relacionamentos a partir das acoes admitidas e guarda o estado canonico. Cancelamento/falha continuam parando o grupo nas replicas.
5. Acoes compartilham reservas atomicas de recursos. O servidor aguarda recibos de drenagem das replicas antes de finalizar a raiz; continuacoes antigas nao podem reabrir uma raiz finalizada.
6. A credencial privada de retorno recupera a mesma identidade com uma nova encarnacao. O Sim e restaurado do ultimo checkpoint confirmado, sem replay da fila de comandos anteriores.

Os clientes continuam executando o motor EA. O Node nao calcula por conta propria animacoes, rotas, efeitos arbitrarios das interacoes ou toda a economia do TS3. A autoridade desta etapa e de identidade, admissao, ordenacao, validacao e commits; simulacao integral no servidor exigiria implementar regras adicionais ou executar uma instancia dedicada do motor. A configuracao inicial conserva dois jogadores por sala, o limite ja tratado pelo bootstrap.

## Arquivos de inicio

- `Iniciar-Servidor-Multiplayer.cmd`: abre o servidor de rede; usa o save configurado em `server.worldDirectory` ou o baseline local que o launcher antigo utilizava.
- `Iniciar-TS3-Online.cmd`: abre um cliente na sala e servidor configurados.
- `Iniciar-TS3-Multiplayer.cmd`: continua sendo o teste com duas instancias no mesmo PC. As duas fazem JOIN, baixam o mundo e usam caches separados, pelo mesmo transporte de rede dos outros PCs. O organizador de janelas continua permitindo maximizar.
- `Reconectar-Jogador-2.cmd`: recupera apenas o segundo perfil (`start-network-game.js --second-profile`) enquanto o primeiro pode continuar aberto.
- `Nova-Partida-Multiplayer.cmd`: inicia uma partida explicitamente nova com `--new-session`; o inicio normal utiliza identidades persistidas e pode retomar a sala anterior.

Edite `multiplayer.config.json`: `serverUrl`, `room`, `playerName`, `gameExecutable` e opcionalmente `documents`. Para outro PC, `serverUrl` deve apontar para a maquina que executa o servidor. Na maquina do servidor, `server.bind` controla onde escutar; o padrao permanece `127.0.0.1`, sem publicacao automatica na internet. Portas iniciais: HTTP47649, eventos47647, chat47648. As portas sao configuraveis. Esta etapa nao configura VPS, DNS, firewall ou instalador.

O servidor utiliza o save base local do administrador e nao escolhe o save de um jogador que entrar. Nunca editar o baseline enquanto o servidor estiver ativo. Os saves originais dos clientes nao sao enviados nem alterados. O usuario precisa ter os componentes do mod e loader ASI instalados; o instalador distribuivel continua sendo uma etapa posterior.

Para executar o servidor sem uma instalacao do TS3, configure `server.worldDirectory` com a copia administrada do baseline e `server.compatibilityFile` com o JSON de hashes suportados. A verificacao `node .\tools\verify-network-baseline.js`, executada na maquina de desenvolvimento, gera `artifacts/server-compatibility.json`; copiar esse arquivo junto do baseline permite conferir clientes sem instalar o jogo na VPS. Atualizar os hashes sempre que atualizar o mod. O servidor CLI direto tambem aceita o diretorio do mundo, mas o wrapper configurado e o caminho que fixa a compatibilidade previamente.

## Compatibilidade e limites

Handshake compara hashes do executavel, pacote do mod, bridge, overlay, ASI S3MM e hook de interacoes; o fingerprint de conteudo inclui o `skuversion.txt` do jogo base, packages no perfil temporario limpo e `contentFiles` adicionais configurados. Expansoes instaladas porem filtradas pela bridge nao entram no fingerprint. Isso nao audita todos os arquivos da instalacao EA, conteudo DCCache/Store ou mods nativos externos. Uma publicacao ampla exige uma lista fechada de versoes/conteudos suportados.

Tokens de sessao sao temporarios, nao devem aparecer em logs e nao sao gravados nos manifestos de cache. A credencial privada de retorno do launcher fica separada desses manifestos. HTTP(S) usa credencial Bearer e o servidor restringe chaves de arquivos ao namespace e encarnacao do jogador. Os sockets de eventos/chat desta etapa sao TCP autenticado sem criptografia TLS: operar inicialmente em rede confiavel ou tunel protegido; a exposicao publica requer terminar a protecao desses canais. O servidor conserva checkpoints de jogadores e metadados de recuperacao, mas isso nao equivale a persistir o mundo EA inteiro ou a permitir entrada irrestrita durante qualquer interacao. Progresso posterior ao ultimo checkpoint confirmado pode ser perdido.

## Validacao historica do protocolo /1

Os testes de transporte usam perfis/caches distintos e downloads reais por HTTP/TCP. Compilacao e testes isolados nao substituem o teste do TS3 em duas maquinas fisicas. Nesta alteracao nenhum jogo existente deve ser encerrado nem iniciado automaticamente durante a validacao.

Validacao concluida em 01/11/2026, preservando a instancia23744:

| Verificacao | Resultado |
| --- | --- |
| Servidor HTTP/TCP, identidade, ownership, rejeicao de comandos antigos e commits | 128 verificacoes |
| Launcher/cliente com dois perfis e caches independentes | 27 verificacoes |
| Transporte nativo real HTTP/TCP, SHA,404,401, redirects e heartbeat concorrente | 82 verificacoes;53 heartbeats durante upload lento |
| Wrappers de transporte C# de producao | 18 verificacoes |
| Lifecycle, commit proprio e espera pelo bootstrap | 160 verificacoes |
| Registro e bloqueio de publicacoes legadas | 39 verificacoes |
| Relacionamentos/fundos e referencias de inventario | 30+30 verificacoes |
| Inventario/importacao e prontidao | 60+16 verificacoes |
| Viagens/teleporte | 105 verificacoes |
| Relay, ownership e chat anteriores | Tres suites passaram |
| Compilacao pacote EA, bridge e overlay | Passaram |
| Distribuicao do save real para dois perfis descartaveis | 12 verificacoes;5 arquivos,26.275.311 bytes por cliente |

O recibo `artifacts/network-baseline-verification.json` agora identifica a distribuicao `/2`, sem gameplay. O pacote `/1` da rodada historica tinha SHA-256 `ccafea066d7a6303463a79bcd538e05d5ca41cfa1110811a3883dde99e2cafdc`; bridge `5a2f87092912b34b9c83513d485d5f25a17cb9be84bfc064999ba047982e362b`; overlay `eaa6885fb73e26cd2ac399d23c11f77d9e4e5d58950ee864aa05cc2834797061`. Esses hashes nao identificam a entrega de sincronizacao/recuperacao `/2`.

O teste real `/1` de duas instancias foi autorizado e concluido, incluindo acoes nos dois sentidos, cancelamentos pelo autor e participante, desconexao e nova acao do sobrevivente. Resultado e escopo comprovado em [TESTE-REDE-REAL.md](TESTE-REDE-REAL.md). Nao transferir essa comprovacao para a versao `/2`: testes pontuais posteriores do `/2` nao cobrem gameplay geral, maquinas fisicas distintas, todas as interacoes ou internet publica. Consulte [SINCRONIZACAO-E-RECUPERACAO.md](SINCRONIZACAO-E-RECUPERACAO.md) e [RETOMAR-ESTADO-VIVO.md](RETOMAR-ESTADO-VIVO.md).
