<!-- project-agility-rule -->
Regra permanente: agilidade sem overengineering, reutilizar o existente e validar de forma focada. Consultar AGENTS.md e NRAAS-CONSULTA.md.

# Jogo base e versao suportada

Atualizacao posterior: todos os inicios tambem exigem [perfil temporario limpo](PERFIL-TEMPORARIO.md). O contentmode atual e `base-only-clean-profile-v1`; a bridge atual esta identificada nesse documento. Os hashes mais abaixo registram a primeira etapa da selecao somente base.

Implementacao de 01/11/2026, sem abrir o jogo. Politica atual: Steam `1.67.2.024037`, `Code:0.Steam-0.0.32`, executavel `TS3W.exe`, somente jogo base. Builds antigos, desconhecidos ou de outras edicoes sao recusados antes do inicio. A versao e lida de `Game/Bin/skuversion.txt`; o PE local informa apenas `0.0.0.32` e nao identifica o patch do TS3.

Politica de producao confirmada pelo usuario em 02/11/2026: aceitar a ultima versao de cada edicao suportada. Cada edicao tera sua propria build permitida; nao exigir exclusivamente EA App nem comparar versoes de canais diferentes como uma unica sequencia. Builds anteriores e edicoes ainda sem suporte tecnico continuam recusadas.

A EA documenta a linha Windows1.69 em [EA Help](https://help.ea.com/en/articles/the-sims/the-sims-3/mac-64-bit-version/). O suporte implementado deste projeto e para o executavel Steam; nao se deve aceitar a edicao EA alterando apenas um numero. Portar a bridge e validar o fluxo `TS3.exe` permanece trabalho separado. A decisao de politica esta resolvida; a liberacao tecnica da edicao EA App ainda nao foi implementada.

## Como as expansoes sao desligadas

Nenhum argumento nativo seletor de EP/SP foi confirmado no catalogo local de239nomes. Nao foi adicionado um suposto `-disablepacks` ou `-ep` sem consumidor comprovado no TS3W. A selecao implementada pertence a nossa bridge.

O launcher de rede sempre envia `TS3_MP_BASE_ONLY=1`, tanto no primeiro quanto no segundo perfil. No carregamento da ASI, antes das tarefas do mod, a bridge substitui somente a entrada `RegQueryValueExA` da tabela de imports do processo TS3W. O filtro atua apenas nas cinco chamadas identificadas que consultam o DWORD `ProductID` dos produtos Sims. Mantem os identificadores do jogo base `1` e `1001`; responde que o valor esta ausente para os demais. Outras chamadas, nomes de valores, tipos e erros passam pelo caminho original.

Isso altera a descoberta de produtos feita por aquela instancia. Nao desinstala expansoes, nao renomeia suas pastas e nao escreve no Registro da instalacao. Os dois jogos podem usar o filtro independentemente. Um inicio normal sem a configuracao multiplayer nao ativa esse filtro.

A bridge confere as instrucoes e o import esperados antes de instalar o filtro. Se isso falhar, emite o alerta fatal existente fora de `DllMain`. O bootstrap gerenciado exige `GameUtils.GetProductFlags() == ProductVersion.BaseGame` antes de importar/criar familias ou limpar o mundo. Se algum pack continuar ativo, o multiplayer falha de forma visivel e encerra a instancia; nao altera o cache de flags para fingir que os packs estao desligados.

O handshake inclui `gameversion` e `contentmode=base-only-v1`. Os SKUs das expansoes instaladas em disco deixam de entrar no fingerprint, pois nao participam da selecao. A versao base, os componentes do mod, demais packages carregados de Mods e os arquivos extras configurados continuam sendo comparados.

## Evidencia local

- Executavel inspecionado: SHA-256 `10b2423e2368e161774462b0ef1960231ad0af298d564a7bb6a6e78c5e880609`.
- `0x597432` chama `0x7d0d20` na descoberta dos diretorios usados na montagem dos recursos. Essa funcao consulta `ProductID` e `Install Dir` dos produtos registrados em `Software/Sims(Steam)`.
- As cinco consultas filtradas retornam em `0x7d0a6e`, `0x7d0c25`, `0x7d0e61`, `0x7d10cd` e `0x7d1842`. Todas chamam o import em `0xf9508c`; as assinaturas sao verificadas no processo.
- O IL extraido de SimIFace define `BaseGame=1` e expoe `GameUtils.GetProductFlags()` consultando a interface nativa. `IsInstalled` usa um cache gerenciado e nao foi usado para mascarar a selecao.
- Desmontagens limitadas e reproduziveis estao em `artifacts/base-game/native-*.txt`, geradas por `tools/inspect-base-game-startup.js`. A identificacao do alvo foi conferida com REA; a analise automatica completa de Ghidra foi interrompida e nao produziu evidencia de pseudocodigo nesta rodada. As conclusoes acima usam os bytes e desmontagens salvos, nao uma suposta decompilacao concluida.

## Validacao e uso

Passaram141verificacoes nativas, incluindo chamadas reais do Windows atraves da IAT de um processo de teste nos cinco sites simulados. O valor persistido em uma chave HKCU ficticia permaneceu intacto. Nenhum trecho do executavel TS3 foi executado nesses testes. Passaram tambem23verificacoes de versao,7de compatibilidade base/Mods,27do cliente de rede,28de recuperacao e12de distribuicao do baseline real. O pacote compilou contra as DLLs EA e os testes da bridge passaram.

Pacote desta rodada: `c77771fbfe83032dc90d5c458697611a50a8768bef571057c3b67750bb1a902b`. Bridge: `cb704892b3744fa2d5020ea4f2b7971293bfb4f721ad076c4d174a5ecd306158`. A instalacao esta preparada em `artifacts/player-package-update.pending` para o proximo inicio.

O carregamento real de recursos e do save sem expansoes ainda precisa ser validado no TS3. O baseline existente pode conter referencias de EP/SP; nao foi convertido nem sobrescrito nesta rodada. O primeiro teste desta politica deve usar `Nova-Partida-Multiplayer.cmd`, porque o conteudo e os componentes mudaram. Checkpoints antigos podem conter roupas/itens de expansoes e nao devem ser importados como se fossem compativeis com a nova selecao. Os atalhos de duas instancias e de reconexao continuam usando o mesmo transporte do servidor.
