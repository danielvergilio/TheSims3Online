<!-- project-agility-rule -->
Regra permanente: agilidade sem overengineering, reutilizar o existente e validar de forma focada. Consultar AGENTS.md e NRAAS-CONSULTA.md.

# Sincronizacao e recuperacao pelo servidor

Atualizacao posterior: este documento registra a implementacao e validacao estatica de 01/11. Testes reais pontuais do protocolo `/2`, incluindo `GoHome flags=0` em duas instancias locais, foram realizados depois; veja [RETOMAR-ESTADO-VIVO.md](RETOMAR-ESTADO-VIVO.md). A validacao geral de gameplay e a entrada tardia com interacao em curso continuam pendentes.

O protocolo atual e `TS3-MULTIPLAYER/2`, com relay de eventos `/10`. Mantem dois jogadores por sala e o mesmo transporte para computadores separados ou duas instancias no mesmo PC. Nenhum jogador recebe papel fixo de host; os clientes executam o motor EA, enquanto o servidor controla identidade, admissao, ordem, reservas de recursos e estados confirmados.

## Tempo do mundo

O servidor mantem uma referencia monotônica do calendario, calibrada pelas amostras dos clientes. Cada cliente mede a resposta do servidor e compara seu `SimClock` real com essa referencia. A velocidade do jogo continua Normal/1 e o controle de velocidade permanece bloqueado.

O primeiro alinhamento precede a liberacao de comandos; o retorno de um jogador passa pela mesma barreira. A tolerancia de alinhamento e de um minuto Sim. Uma correcao depende de um ponto seguro: Sims sem rotas/interacoes efetivamente iniciadas ou recursos em uso. Preludes de comandos ainda nao iniciados podem aguardar o alinhamento sem formar um bloqueio circular.

O cliente somente avanca o calendario. Se estiver adiantado, informa sua amostra ao servidor e aguarda uma referencia comum, sem rebobinar livremente o mundo. Ao avancar, desloca os alarmes dos managers Global e dos lotes pelo mesmo delta antes de ajustar o relogio do motor. A operacao usa as APIs de alarmes do jogo e nao executa seus callbacks durante o deslocamento. Isso preserva os intervalos dos alarmes tratados; nao prova a sincronizacao de todo timestamp privado de buffs, objetos ou outros sistemas EA.

## Acoes simultaneas e divergencias

Antes de admitir uma raiz de interacao, o servidor reserva atomicamente os Sims, objetos e itens envolvidos. Os dados completos e o checksum da proposta sao verificados antes do commit. Terreno ou lote de deslocamento nao viram uma reserva global que impediria todos os jogadores de andar.

Conflitos entre autores diferentes recusam a acao conflitante e propagam sua falha, sem encerrar a sessao. Uma espera limitada de um sucessor do mesmo autor pode ser usada quando o predecessor ja terminou na origem e falta apenas a limpeza das replicas. Nao se deixa uma acao aguardando dentro de um Sim de forma que bloqueie a contraparte necessaria para outra acao.

O sucesso informado pelo autor continua sendo um recibo, sem forcar o fim da replica. Cada instancia envia `C0` depois de observar o grupo drenado localmente. As reservas so sao liberadas quando os destinatarios esperados confirmam a drenagem ou sao retirados por desconexao. O servidor emite `C4`, que fecha aquela raiz e impede que continuacoes antigas voltem a executa-la depois de uma nova admissao. Tres passes locais vazios sao uma heuristica de drenagem; nao demonstram que nenhum alarme futuro poderia tentar criar outro filho. O bloqueio de continuacoes apos `C4` continua necessario.

Relatorios de divergencia usam a mesma revisao canonica e somente estados seguros. Posicao tem tolerancia de0,25m; fundos e categoria/indice de roupa sao comparados exatamente. O digest de inventario usa identidades logicas de itens, tipos, parentes, agrupamento e visibilidade, sem depender dos IDs nativos diferentes de cada PC. Reparos reaplicam o estado confirmado somente quando o Sim e os recursos afetados estao livres.

## Reconexao e checkpoints

O launcher guarda uma credencial de retorno privada por servidor, sala e perfil. Ao retomar, o servidor conserva a identidade e o slot, aumenta a encarnacao da conexao e rotaciona as credenciais. Comandos, revisoes e arquivos novos pertencem a essa encarnacao; a conexao antiga perde acesso. A fila de comandos antigos nao e reaplicada.

O servidor guarda checkpoints confirmados com o package do Sim/familia e referencias de inventario, fundos, posicao, direcao e outfit. O cliente publica um checkpoint completo em estado seguro a cada10s e pode solicitar outro apos uma acao finalizada. Arquivos parciais ou propostas recusadas nao substituem o ultimo checkpoint confirmado. O primeiro checkpoint de um jogador novo precisa ser confirmado antes de liberar suas acoes.

Na retomada, o bootstrap importa a propria familia antes de qualquer criacao aleatoria, aplica o inventario pela transacao existente e restaura os demais campos do checkpoint. Os itens conservam suas identidades logicas. O novo anuncio de encarnacao permite ao sobrevivente substituir uma instancia antiga por uma unica familia recuperada. Validacoes apos IO e instanciacao impedem uma tarefa da encarnacao anterior de registrar novamente um Sim obsoleto.

Na saida, o Sim, sua descricao e sua familia continuam sendo removidos do jogo dos demais. O estado de recuperacao permanece no servidor. A recuperacao usa o ultimo checkpoint confirmado: progresso posterior ainda nao confirmado pode ser perdido. Esse mecanismo nao persiste o mundo EA inteiro, todos os objetos de lote ou toda a simulacao de uma instancia dedicada.

## Inicio e retorno no mesmo PC

- `Iniciar-TS3-Multiplayer.cmd`: abre o par de teste com perfis e caches separados; usa identidades persistidas e tenta retomar a sala.
- `Nova-Partida-Multiplayer.cmd`: usa `--new-session` para iniciar explicitamente uma nova partida. O servidor arquiva os metadados anteriores em vez de reutilizar silenciosamente uma sessao incompativel.
- `Iniciar-TS3-Online.cmd`: abre ou recupera o cliente no perfil principal.
- `Reconectar-Jogador-2.cmd`: usa `node .\tools\start-network-game.js --second-profile` para recuperar o segundo perfil, preservando o primeiro jogador aberto.
- `Iniciar-Servidor-Multiplayer.cmd`: executa o servidor; o encerramento dos dois processos inicialmente abertos nao deve encerrar o servidor enquanto houver clientes reconectados ativos.

Cada perfil permite apenas uma instancia ativa. Para retornar apos queda, a instancia antiga desse perfil precisa ter encerrado; outro perfil pode continuar aberto. Atualizar os componentes carregados pelo jogo ainda exige respeitar as verificacoes do instalador. O teste local conserva a organizacao lado a lado e a possibilidade de maximizar as janelas.

## Validacao e limites desta versao

Validacao encerrada em 01/11/2026, sem abrir o jogo:

| Verificacao | Resultado |
| --- | --- |
| Servidor HTTP/TCP, claims, checkpoint, retorno e preservacao de salas incompativeis | 326 verificacoes |
| Launcher, credenciais rotacionadas, cache isolado e servidor mantido para reconectados | 28 verificacoes |
| Ciclo de interacoes, epochs, drenagem e finalizacao | 187 verificacoes |
| Divergencias e reparos usando os monitores C# reais | 19 verificacoes; monitor legado 29 cenarios |
| Relogio do servidor e cliente C# | 23 e 25 verificacoes |
| Recuperacao C# e digest logico do inventario | 32 e 8 verificacoes |
| Interacoes/diario e interrupcao da sessao | 98 e 105 verificacoes |
| Transporte nativo HTTP/TCP | 85 verificacoes; 56 heartbeats durante upload lento |
| Launcher de rede e registro de jogadores | 27 e 39 verificacoes |
| Distribuicao do save real a dois perfis descartaveis | 12 verificacoes; 26.275.311 bytes por cliente |
| Compilacao do pacote contra DLLs EA e testes da bridge | Passaram |

Os hashes desta primeira etapa, anteriores a politica de jogo base, eram: pacote `3c762837176545a4249aebe73ba7d91a86b723959322133a55ddb3044b0381b1`, bridge `14b3a67c9f45bf42ea6579bc811acec0dcc342ce7da04d188d38ce2a7ea3a0fc` e overlay `eaa6885fb73e26cd2ac399d23c11f77d9e4e5d58950ee864aa05cc2834797061`. Os componentes atuais estao identificados em [JOGO-BASE-E-VERSAO.md](JOGO-BASE-E-VERSAO.md). O marcador `artifacts/player-package-update.pending` prepara a instalacao pelo proximo inicio; `artifacts/network-baseline-verification.json` identifica a distribuicao HTTP `/2` sem gameplay.

## Robustez de entrada, retorno e arquivos

Rodada adicional de 01/11/2026, sem alterar protocolo nem recompilar os componentes do jogo:

- Um slot ainda nao atribuido entra no bootstrap com encarnacao zero. O primeiro JOIN anuncia `C3/1` aos clientes existentes antes de `D0`; isso permite a entrada de quem chegou depois da inicializacao do outro cliente. Slots conhecidos offline preservam sua encarnacao para rejeitar mensagens antigas.
- Todo jogador em preparacao bloqueia novas admissoes. Entrada/retorno cancela sucessores pendentes antes dos grupos ativos. Os grupos ja admitidos continuam reservando seus recursos ate os recibos `C0`; os sucessores nunca admitidos recebem finalizacao definitiva. O cliente novo nao recebe replay das acoes antigas.
- Raizes finalizadas nao podem voltar a ser admitidas por retransmissoes com outra sequencia do relay. Retransmitir um sucessor pendente nao renova seu prazo nem acrescenta destinatarios novos. A queda de um participante cancela os pending que precisavam daquele Sim e remove sua conexao dos demais destinatarios antes de liberar predecessores.
- A reconexao captura o estado recuperavel antes de limpar o transform da encarnacao anterior. Uma nova publicacao nao pode combinar seu checkpoint com a posicao de uma conexao antiga. JOIN com modos malformados ou mistura de `fresh` e retomada e recusado antes de modificar a sala.
- O launcher verifica sessao, encarnacao, lista de jogadores e referencias do checkpoint antes de baixar ou renomear saves. Uma resposta de outra sessao nao altera a copia anterior.
- A restauracao do indice de arquivos recalcula checksum e valida UTF-8, tokens e limites. Uma falha entre a gravacao completa do arquivo e a inclusao no indice pode ser recuperada por reenvio autorizado de bytes identicos. Conteudo diferente continua sendo conflito; um indice parcial/corrompido nao e silenciosamente aceito.

Validacao focada: `node .\tools\test-network-server.js` executa as cinco suites: servidor326, recuperacao160, coordenador55, arquivos22 e bootstrap23, totalizando586 verificacoes. Tambem passaram35 verificacoes C# de recuperacao,27 do cliente,28 do launcher de retorno e12 de distribuicao HTTP do baseline real. As regressões foram reproduzidas antes das respectivas correcoes. A validacao de gameplay `/2`, inclusive da selecao somente base, continua pendente.

Esta versao de sincronizacao/recuperacao ainda nao foi testada com gameplay real. O teste descrito em [TESTE-REDE-REAL.md](TESTE-REDE-REAL.md) pertence ao fluxo anterior `/1` e nao comprova relogio, concorrencia ou recuperacao `/2`. A proxima validacao deve incluir queda durante uma acao, retorno do mesmo jogador, comparacao do Sim/inventario/fundos/outfit, ausencia de duplicatas e continuidade do sobrevivente. Testes em dois PCs fisicos e conexao publica continuam pendentes. Eventos e chat ainda precisam da protecao de transporte descrita em [REDE-E-SERVIDOR.md](REDE-E-SERVIDOR.md) antes de exposicao publica.
