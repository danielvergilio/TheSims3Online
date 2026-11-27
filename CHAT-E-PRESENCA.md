<!-- project-agility-rule -->
Regra permanente: agir com agilidade, evitar overengineering, reutilizar o existente e validar de forma focada; aprofundar com REA/Ghidra apenas quando necessário. Consulte AGENTS.md e NRAAS-CONSULTA.md na raiz do projeto.

# Chat e presença no The Sims 3

O `.asi` original foi copiado para `native/chat_overlay`, integrado ao relay de chat e compilado. O original instalado foi preservado em `artifacts/TS3ChatOverlay-original.asi`. O overlay da versão com rede, antes do ajuste de escala, foi preservado em `artifacts/TS3ChatOverlay-first-network.asi`. O arquivo de escala corrigida está instalado como `Game/Bin/TS3ChatOverlay.asi`.

O inicializador `Iniciar-TS3-Multiplayer.cmd` liga os serviços locais, abre o jogo e o segundo perfil em modo janela e inicia `TS3WindowLayout.exe` para manter as duas janelas lado a lado. Não o execute com outras instâncias `TS3W.exe` abertas. O processo supervisor atual encerra seu relay quando as duas instâncias que ele iniciou terminam. Há backups dos pacotes anteriores de mod em `artifacts/`.

O chat tem conexão TCP exclusiva com o serviço local `127.0.0.1:47638`. Cada processo recebe um nome aleatório, estável durante reconexões no mesmo serviço. A tela mostra presença ao conectar e sair. O relay correlaciona o PID da conexão do overlay com os eventos da ponte e anuncia carregamento concluído quando recebe uma observação da fila do mundo, além dos tipos de evento que já são capturados. Isso não estabelece que todos os eventos possíveis do jogo sejam observados. O transporte de texto está limitado ao computador local, sem autenticação, e não é um servidor de internet.

Em teste visual em 29/10/2026, as janelas estavam lado a lado. A primeira enviou `Teste de chat real`, a outra exibiu a mensagem; a segunda enviou `Resposta do segundo jogador`, exibida na primeira. O ajuste de coordenadas relaciona o tamanho do backbuffer Direct3D ao tamanho físico da janela, corrigindo a área de clique do campo após redimensionar. Os testes `node .\tools\test-chat-relay.js` e `node .\tools\test-event-relay.js` passaram.

## Texto acima dos Sims

O REA identificou `World.GetObjectScreenSpacePos(ObjectGuid, Vector3, out Vector2)`, `World.GetScreenSpacePos` e `World.IsObjectOnScreen` em `SimIFace.dll` (evidência `ev_36d2b47ed0ed1f6ec5895f1a9c628acd52641e6af44afcc67e5865ce5062ff42`); o wrapper em `ScriptCore.World` encaminha ao nativo (`ev_afecf5b1862bb27e8fe1ea7b9c571c8ab03cbf8ac096f7d7a013ee95a8994835`). Um caminho é projetar a posição acima do Sim e desenhar a mensagem temporária no overlay, atualizando enquanto câmera e Sim se movem. Para isso ainda falta associar a identidade do jogador ao seu Sim, transportar a mensagem com essa identidade e validar visibilidade, escala e recorte.

Outra possibilidade observada em IL é um efeito de headline preso ao Sim por `ParentHeadlineFx`, com `SetEffectHeadlineTextureOverride(string)` (evidência `ev_2f8353d40f30b8a988e2bee1222ba5c0efd3a8a0a01925bcf5aac86c739dc755`). A existência da string na chamada não prova que texto arbitrário apareça corretamente. A implementação abaixo optou pela projeção no overlay.

## Implementação e teste da legenda — 29/10/2026

O relay associa a conexão do chat ao PID da ponte do jogo e mantém o `SimDescriptionId` anunciado pelo mod ou obtido nos eventos de seleção/posição. Para cada texto, o relay envia também `BUBBLE <simId> <texto em base64>` aos clientes. Cada overlay apresenta a mensagem por oito segundos e usa um espaço reservado na memória da própria ponte (`TS3NETRINGV002!!`, deslocamento 8336) para pedir ao mod a projeção daquele Sim. O mod chama `World.GetObjectScreenSpacePos` com deslocamento vertical de 2 unidades, e o overlay desenha texto e fundo nas coordenadas retornadas. Uma mensagem nova substitui a legenda anterior; o texto do histórico é independente da legenda.

A primeira tentativa usava um mapeamento nomeado do Windows, mas o jogo rejeitou essa chamada: no teste real, o diagnóstico do mod informou falha de abertura do mapeamento. A versão v29 utiliza a memória já reconhecida pela ponte e não faz essa chamada a partir do mod.

Teste real com as instâncias lado a lado: o texto `teste`, enviado na instância 20084, apareceu acima do Sim selecionado na janela 13368. Uma mensagem da instância 13368 também apareceu acima do Sim na janela 20084. O REA/Frida inspecionou o estado nas duas instâncias após o envio: ambas registraram requisição 4, `SimDescriptionId` 152, projeção 4 e visibilidade 1; evidências `ev_bbc1f71f0185b2c549cc726c1cd0d041b0e2d607d4f34c708fa7a15aba1cf4bd` e `ev_0d6f05180ca4e2201ac48cd26eb84624ec9270d1cb6b574f0f79450574f7d649`. Isso prova o caso testado com os dois jogos no mesmo save; vários Sims, câmera em movimento e jogo pausado ainda requerem testes.

O atalho agora verifica os dois relays com `PING` antes de abrir o jogo e reconhece instâncias próprias já em execução. O chat mostra separadamente quando a ponte de jogo está conectada. No teste, as portas 47637 e 47638 tinham duas conexões cada, e o relay registrou posições da instância 20084 encaminhadas ao outro cliente. A conexão e o encaminhamento não são por si só confirmação de que todo evento foi aplicado remotamente.
