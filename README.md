# TheSims3Online — protótipo de multiplayer para The Sims 3

## Comece com uma IA em uma mensagem

Copie o texto abaixo para seu agente de IA:

```text
Trabalhe em Windows nativo com PowerShell. Clone este projeto e entre na pasta:
git clone https://github.com/danielvergilio/TheSims3Online.git
Set-Location .\TheSims3Online

Leia primeiro AGENTS.md e GUIA-IA-CONTRIBUIDOR.md. Siga a ordem de leitura indicada ali, incluindo README.md, SETUP-E-BUILD.md, RETOMAR-ESTADO-VIVO.md e GUIA-RE-ENGINE.md. Depois examine o código atual e me diga: o que já funciona, o que falta, qual edição do jogo é aceita para execução, como preparar minha edição, como gerar a DLL e o package, como iniciar duas instâncias e qual é o próximo passo técnico. Verifique git status --short antes de alterar arquivos. Não trate artifacts/ como parte do clone e não presuma que eu tenha a edição Steam. Para EA App ou outra edição, siga a rota de inventário e portabilidade documentada, sem retirar as verificações de compatibilidade. Não inicie o jogo nem modifique minha instalação até eu pedir um teste real. Quando eu der uma tarefa, implemente e valide preservando minhas alterações.
```

**Texto curto para o campo About do GitHub:** Multiplayer experimental para The Sims 3: duas instâncias, save compartilhado, servidor próprio e pesquisa de sincronização da engine.

Projeto experimental para duas instâncias de **The Sims 3 Windows Steam 1.67** compartilharem uma sala. O código está em desenvolvimento; não há instalador, release jogável para terceiros nem garantia de sincronização geral. O repositório reúne o cliente em C#, a ponte e o overlay nativos em C++, o servidor/launcher em Node.js e ferramentas de pesquisa. O jogo e seus arquivos são obtidos pelo próprio contribuidor.

## Estado em 27/11/2026

- O protocolo atual é `TS3-MULTIPLAYER/2`, com relay de eventos `/10`. O servidor atribui identidade, ordena/admite ações, reserva recursos, guarda checkpoints confirmados e coordena reconexão. Cada cliente continua executando o motor EA.
- Há testes reais de duas instâncias no mesmo PC para partes do fluxo e, mais recentemente, para `GoHome` com `flags=0` e decisão do servidor. Isso **não** valida todas as interações, duas máquinas físicas, internet pública ou a recuperação de qualquer estado em andamento.
- O save inicial é um **baseline imutável**. Entrada tardia preservando interações vivas e snapshot atômico do mundo ainda não estão implementados. O experimento de 16/11 transportou três recursos de uma `MemoryDB` privada entre dois processos, sem chamar `SaveGame`; isso só prova o contêiner de recursos. Ver [ponto de retomada](RETOMAR-ESTADO-VIVO.md) e [investigação de save/estado vivo](SAVE-E-RETOMADA.md).
- O roteiro de publicação e os limites de um primeiro clone estão em [PUBLICACAO-GITHUB.md](PUBLICACAO-GITHUB.md).

## O que acontece ao iniciar uma sessão

1. O administrador escolhe **um save específico** como baseline em `server.worldDirectory`. Se não configurar esse campo, `tools/start-network-server.js` procura um save em `documents/Electronic Arts/The Sims 3/Saves`: prefere `Sunset Valley.sims3` e, na falta dele, usa o primeiro encontrado. Para uma sala compartilhada, configure o caminho explicitamente. O baseline não acompanha este repositório e não deve ser editado durante a sessão.
2. O servidor publica um manifesto dos arquivos do mundo. Cada cliente baixa os bytes por HTTP, verifica tamanho e SHA-256 e cria uma cópia com nome `TS3MP-<sessionId>.sims3` no seu perfil temporário. O save pessoal do cliente não é usado como mundo da sala. O mod limpa o mundo **na cópia em execução** e prepara os Sims da sessão; o baseline permanece intacto.
3. O launcher passa `-worldFile:"TS3MP-<sessionId>.sims3"` ao `TS3W.exe`. Assim, o jogo entra diretamente nessa cópia do save pelo fluxo normal do menu, sem escolha manual de mundo. Também passa `-w`, `-disablestoryprogression`, `-SimWhileMinimized:true`, `-tutorial:off`, `-tutorialIntro:off`, `-enableLifeEvents:false` e `-enableLifeEventSharing:false`. Veja a implementação em `tools/game-startup.js` e a evidência do argumento em [ABRIR-DIRETO-NO-SAVE.md](ABRIR-DIRETO-NO-SAVE.md). A lista não é uma promessa de que cada sistema do motor esteja integralmente sincronizado ou desativado.
4. Cada processo recebe um diretório limpo em `%LOCALAPPDATA%/TS3Multiplayer/runtime/<UUID>/Documents`, com preferências controladas e só o pacote multiplayer. Mods/CC, caches e saves pessoais não são copiados. O caminho de identidade permanece separado para permitir reconexão. Ver [PERFIL-TEMPORARIO.md](PERFIL-TEMPORARIO.md).
5. A ponte nativa filtra **nesta instância do TS3W** a descoberta de `ProductID` das expansões e mantém somente o jogo base. Ela não desinstala packs nem altera o Registro. O bootstrap exige `GameUtils.GetProductFlags() == BaseGame` e falha visivelmente se a seleção não deu certo. O suporte implementado é Steam `1.67.2.024037`, `Code:0.Steam-0.0.32`, base-only; EA App 1.69 ainda exige portabilidade e validação. Ver [JOGO-BASE-E-VERSAO.md](JOGO-BASE-E-VERSAO.md).
6. O bootstrap reserva dois lotes residenciais livres, cria ou importa um Sim por jogador e o servidor controla admissão/ordem das ações. O save precisa ter **dois lotes residenciais disponíveis**. Estado confirmado de jogador pode ser restaurado do último checkpoint; uma interação inteira em curso ainda não pode ser transferida para um novo cliente.

### Bloqueios durante o multiplayer

O mod fixa a velocidade em Normal, aplica a política comum de autonomia, história, envelhecimento, clima e outros controles da [política de sessão](SESSION-POLICY.md). `probe/SessionRestrictions.cs` desabilita botões de **Compra e Construção**, flags dos lotes e cheats de teste; se uma transição residual ocorrer, agenda volta ao modo Live. A camada nativa consome os atalhos públicos F2/F3 e Ctrl+Shift+C. `probe/SessionUiPolicy.cs` impede salvamento pela UI, editar cidade, menu de opções e diálogos modais conhecidos. Esses controles foram construídos para manter as duas simulações comparáveis; a cobertura de todos os atalhos e caminhos internos do jogo ainda precisa de teste controlado. Não remova uma proteção isoladamente sem verificar o efeito sobre o protocolo e os saves.

O save inicial nunca é atualizado para representar o estado vivo da sala. O servidor conserva checkpoints de jogadores, não o mundo EA inteiro. Uma queda pode perder progresso ainda não confirmado; a entrada tardia atual cancela ações vivas. Ver [SINCRONIZACAO-E-RECUPERACAO.md](SINCRONIZACAO-E-RECUPERACAO.md).

## Estrutura do código

| Caminho | Papel |
| --- | --- |
| `probe/` | Mod C# carregado pelo jogo: bootstrap, interações, inventário, estado, políticas e recuperação. |
| `native/ring_bridge.cpp` | Ponte ASI para transporte, perfil isolado, filtro do jogo base e atalhos. |
| `native/chat_overlay/` | Overlay e chat na interface do jogo. |
| `tools/network-server.js`, `tools/event-relay.js` | Servidor e relay. |
| `tools/network-client.js`, `tools/network-launcher.js`, `tools/runtime-profile.js` | Download do baseline, compatibilidade, instalação, lançamento e perfis limpos. |
| `tools/start-two-games.js`, `tools/start-network-game.js` | Entradas atuais de teste local e cliente individual. |
| `scripts/`, outros arquivos em `tools/` e `native/` | Pesquisas e experimentos históricos. Instaladores antigos `install-v*` foram excluídos do primeiro Git. |
| `web-port/` | Experimento separado e excluído do primeiro Git: desenhou uma textura original no canvas; não executa o jogo no navegador. |
| `artifacts/` | Gerados, referências extraídas, saves, logs, builds, diagnósticos e evidência local. Ignorado pelo Git. |

## Como contribuir

Para preparar as DLLs da própria instalação, compilar o mod/bridge e iniciar as duas instâncias, siga [SETUP-E-BUILD.md](SETUP-E-BUILD.md). Comece contribuições por [CONTRIBUTING.md](CONTRIBUTING.md); para passar o contexto a outra IA, use [GUIA-IA-CONTRIBUIDOR.md](GUIA-IA-CONTRIBUIDOR.md). A investigação da engine com REA/Ghidra e a portabilidade de outras edições estão em [GUIA-RE-ENGINE.md](GUIA-RE-ENGINE.md). A documentação antiga registra experimentos e versões anteriores; a sequência desses guias evita tratar provas de `/1` ou da v35 como confirmação do `/2` atual.

Não envie saves, DLLs/IL extraídos do jogo, packages de terceiros, logs de usuários ou credenciais para issues e pull requests. Há um [package do mod sem NoIntro](release/README.md) compilado como candidato; ainda não passou por teste real nesta rodada. **Este repositório está sem licença de código por escolha do mantenedor.** Antes de reutilizar ou redistribuir o código fora das permissões da plataforma, consulte o mantenedor; veja a [explicação do GitHub sobre repositórios sem licença](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository).
