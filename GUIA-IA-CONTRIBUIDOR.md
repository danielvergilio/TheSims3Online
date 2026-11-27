# Guia de entrada para IAs colaboradoras

Leia este arquivo com o pedido da pessoa que mantém o projeto. Trabalhe no diretório do projeto em Windows/PowerShell. Use `rg`, `node .\tools\...`, `npm.cmd` se necessário, preserve arquivos locais e valide antes de declarar conclusão. Não inicie o jogo, altere sua instalação, importe um save ou execute instaladores históricos sem isso fazer parte do pedido e sem cópias descartáveis.

Se você chegou pelo comando de clone no início do README, comece por `git status --short` e leia este guia antes de executar scripts. O Git contém fontes, documentação e um package do mod sem NoIntro; **não** contém `artifacts/`, DLLs EA, save baseline, bridge/overlay compilados ou os arquivos necessários de uma instalação do jogo. Não informe que o projeto está pronto para jogar só porque o clone terminou. Para uma primeira resposta útil, resuma o estado confirmado, a edição do usuário, os arquivos locais que faltam e um próximo passo verificável.

## Ordem de leitura

1. [README.md](README.md): arquitetura, fluxo de início, comportamento visível e limites.
2. [AGENTS.md](AGENTS.md): regras operacionais locais.
3. [SETUP-E-BUILD.md](SETUP-E-BUILD.md): inventário, extração das DLLs próprias, build da DLL/package, bridge/overlay/S3MM e comandos exatos para duas instâncias.
4. [RETOMAR-ESTADO-VIVO.md](RETOMAR-ESTADO-VIVO.md): último ponto de pesquisa, incluindo a atualização de 16/11/2026. As notas de 03/11 são históricas; leia primeiro a abertura atualizada.
5. Para alterações de rede, [REDE-E-SERVIDOR.md](REDE-E-SERVIDOR.md) e [SINCRONIZACAO-E-RECUPERACAO.md](SINCRONIZACAO-E-RECUPERACAO.md).
6. Para versão, conteúdo e perfis, [JOGO-BASE-E-VERSAO.md](JOGO-BASE-E-VERSAO.md) e [PERFIL-TEMPORARIO.md](PERFIL-TEMPORARIO.md).
7. Para save, estado vivo e APIs EA, [SAVE-E-RETOMADA.md](SAVE-E-RETOMADA.md), [GUIA-RE-ENGINE.md](GUIA-RE-ENGINE.md) e, **antes de nova investigação de API**, [NRAAS-CONSULTA.md](NRAAS-CONSULTA.md). Os dados detalhados em `artifacts/` são locais e não virão do GitHub.

## Modelo mental atual

O servidor Node usa `TS3-MULTIPLAYER/2`. Não existe host de jogador. Ele guarda o baseline, identidade, sessão, checkpoints, ordem/commits e reservas. `tools/network-client.js` faz JOIN e download verificado para um cache particular. `tools/runtime-profile.js` cria Documentos limpos. `tools/network-launcher.js` instala/verifica componentes e inicia `TS3W.exe` com os argumentos de `tools/game-startup.js`; `-worldFile` carrega diretamente a cópia da sala. O mod C# em `probe/` prepara Sims, controla interações e impõe políticas. A ASI em `native/ring_bridge.cpp` faz transporte e filtros por processo; o overlay em `native/chat_overlay/` apresenta chat/UI.

**Baseline:** um save definido pelo administrador, com dois lotes residenciais disponíveis. Não há save distribuído no repositório. O baseline é base morta: nunca use `SaveGame` para atualizar o mundo da sessão. A cópia local temporária é descartável. Para o objetivo de entrada tardia, é necessário snapshot coerente do grafo gerenciado, estado nativo, recursos e protocolo na mesma revisão, restaurado antes de liberar tarefas. Copiar só a família/checkpoint não resolve interações em curso.

**Jogo base:** a bridge filtra a descoberta de expansões apenas no processo multiplayer e o bootstrap confirma os product flags reais. O runtime aceita Steam 1.67 x86 atualmente; a política é suportar a build mais recente de cada edição após portabilidade. EA App 1.69 ainda não foi portada. Colaboradores dessa edição podem inventariar e comparar binários/APIs; não mascare flags gerenciadas nem retire a conferência nativa.

**Restrições:** Compra/Construção, atalhos públicos, console de cheats, salvar pela UI, Editar Cidade, menu de opções, diálogos modais conhecidos e velocidade livre são bloqueados durante a sessão. Há controles redundantes na UI, no simulador e na bridge. `SESSION-POLICY.md`, `probe/SessionRestrictions.cs`, `probe/SessionUiPolicy.cs` e `probe/SessionClock.cs` são os pontos de entrada. Não suponha que isso cubra todos os caminhos não testados do motor.

**Interações:** toda interação, inclusive `flags=0`, deve chegar ao gate e à decisão do servidor. O gate tipado corrigiu uma falha de `Simulator.Sleep` causada por reflection; o teste real `GoHome` em duas instâncias `/2` passou. Não reintroduza filtros por flags, replay de comandos de encarnação anterior, geração de Sim aleatório em reconexão, ou cancelamento geral como solução definitiva para entrada tardia.

## Estado comprovado versus lacunas

| Comprovado no escopo descrito | Ainda não comprovado/implementado |
| --- | --- |
| Fluxo `/1` antigo em gameplay local; casos específicos `/2`, inclusive `GoHome flags=0` em duas instâncias locais. | Gameplay geral `/2`, dois PCs físicos e internet pública. |
| Transporte de três recursos de `MemoryDB` privada entre dois processos sem alterar saves. | Barreira atômica universal de captura; restauração de todo o grafo nativo/gerenciado; entrada tardia mantendo ação real ativa. |
| Builds e harnesses direcionados registrados na documentação de cada etapa; extração local das dez DLLs Steam e build do mod verificados em 27/11. | Instalador e build público completo reproduzível a partir de um clone limpo, especialmente NoIntro/overlay/S3MM em outras máquinas. |
| Proteções implementadas para UI e modo compra/construção. | Cobertura dinâmica de todos os botões, atalhos e caminhos internos do jogo. |

## Como entregar uma contribuição útil

Delimite uma hipótese, cite os arquivos que a implementam, execute o menor teste relevante e registre **observação, build, ambiente, limite e regressão**. Não invente resultado runtime a partir de IL, NRaas ou harness. Coloque código-fonte e testes no Git; não coloque DLL/IL extraído, save, log integral, credencial, dump ou backup. A única exceção binária candidata é o package próprio **sem NoIntro** em `release/`, com hash no manifesto. Se o teste depender de material em `artifacts/`, explique como outra pessoa com o próprio jogo pode produzi-lo, ou declare essa dependência como bloqueio de reprodução.

**Primeiro ciclo prático:** confira `git status --short`, prepare a configuração e os binários pelo guia de setup, execute `Nova-Partida-Multiplayer.cmd` apenas se o teste de jogo foi solicitado, e registre resultados do protocolo `/2`. Para avançar a pesquisa, comece pela barreira de captura e ordem de restauração de estado vivo descritas em `RETOMAR-ESTADO-VIVO.md`, seguindo [GUIA-RE-ENGINE.md](GUIA-RE-ENGINE.md). Para EA App, comece por `inventory-game-edition.js` e um relatório de diferenças, sem iniciar o launcher atual.

Os arquivos locais `tools/install-v*` e `tools/deploy-bridge-v*` foram excluídos do primeiro Git; vários estudos em `scripts/` também são históricos. Para o fluxo atual, comece por `tools/start-network-server.js`, `tools/start-network-game.js`, `tools/start-two-games.js` e os módulos que eles importam. Não execute scripts históricos em uma instalação pessoal apenas porque existem no diretório de pesquisa.
