# Guia de investigação da engine para colaboradores e IAs

Este projeto pesquisa a engine de **The Sims 3** para sincronizar uma sessão entre processos. Comece pela pergunta concreta e pela edição exata do jogo. Um resultado obtido na Steam 1.67 não prova o mesmo endereço, token ou comportamento na EA App 1.69. Use apenas arquivos de uma instalação própria; mantenha executáveis, DLLs extraídas, IL, saves, dumps e evidências brutas fora do Git.

## Preparação e leitura

1. Leia [GUIA-IA-CONTRIBUIDOR.md](GUIA-IA-CONTRIBUIDOR.md), [RETOMAR-ESTADO-VIVO.md](RETOMAR-ESTADO-VIVO.md), [SAVE-E-RETOMADA.md](SAVE-E-RETOMADA.md) e, **antes de procurar APIs TS3**, [NRAAS-CONSULTA.md](NRAAS-CONSULTA.md). A cópia NRaas em `artifacts/references/NRaas` corresponde ao commit `2f57186714e5d2c5805fd3bd2942083186708594`; é referência, não prova da build local.
2. Identifique canal, `skuversion.txt`, arquivo executável e SHA-256. Para qualquer edição, `node .\tools\inventory-game-edition.js --exe "C:\caminho\Game\Bin\TS3W.exe"` faz um inventário somente leitura. Troque o nome do executável se sua edição usar outro. Anote também os hashes de `simcore.package`, `scripts.package` e `gameplay.package`.
3. Na Steam suportada, [SETUP-E-BUILD.md](SETUP-E-BUILD.md) ensina a extrair as dez DLLs S3SA em `artifacts/`. Em outra edição, o extrator com hashes fixos deve recusar a build. Use `node .\tools\extract-edition-assemblies.js --exe "C:\caminho\Game\Bin\TS3.exe"` para copiar todos os S3SA para um diretório isolado por SHA em `artifacts/editions/`; depois mapeie assembly/MVID com REA. Não renomeie uma DLL de outra versão para satisfazer o build.
4. Formule uma hipótese verificável: função, evento, estado observado, relação esperada com o protocolo `/2` e o teste mínimo que poderia refutá-la. Procure os pontos atuais em `probe/`, `native/` e `tools/` antes de abrir uma nova linha de pesquisa.

## Escolher a ferramenta

**C# gerenciado:** inspecione a DLL extraída com REA `inspect_managed_artifact` para confirmar assembly, MVID, referências, recursos e cobertura. Use IL/metadata de `ildasm.exe` ou um navegador .NET para método, token, assinatura e fluxo; `scripts/managed-flow-inspect.js` já gera o dump usado pelo observer. Registre o SHA da DLL junto do token: tokens só têm identidade dentro daquela build. Compare o método com a chamada em `probe/` e com NRaas, marcando cada um como fonte diferente. Não conclua comportamento runtime apenas pelo IL.

**Código nativo:** abra o `TS3W.exe`/`TS3.exe` local no REA com `open_binary`, use `binary_overview` ou busca direcionada para achar a função e `analyze_function` para um endereço/símbolo por vez. Comece por `detail: summary`, depois peça as vistas retidas necessárias via `inspect_analysis_view` usando o Evidence ID; exporte apenas evidência pertinente com `export_evidence_bundle` para `artifacts/` e feche o alvo ao terminar. Confira os bytes, chamadas, importações e limites de cobertura. Se usar Ghidra diretamente, crie um projeto **fora do Git**, importe o PE com arquitetura x86 e base de imagem correta, espere a análise inicial e navegue por endereço, strings, referências e fluxo de chamadas. Compare assembly e pseudocódigo: chamadas terminais, limites de função e tipos inferidos podem distorcer o pseudocódigo. O estudo de `artifacts/save-resume-investigation/native-world/FINDINGS.md` já encontrou caso em que a desmontagem `.asm` foi mais confiável.

**Runtime:** só faça um experimento solicitado/autorizado com duas cópias descartáveis do save e hashes antes/depois. Use o caminho oficial `/2`, perfis temporários e caches privados, nunca os scripts de host/guest antigos. Instrumente o menor ponto possível e registre processo/thread, momento da observação, build, endereço ou token, resultado, falhas e limpeza. Uma amostra não simultânea de threads não demonstra uma barreira global. Não chame funções nativas de save apenas porque o decompilador sugere uma assinatura.

## Próximo passo técnico: estado vivo

O experimento de 16/11 transferiu **três recursos de uma MemoryDB privada** entre dois processos sem `SaveGame`. Ainda falta capturar mundo, grafo gerenciado, estado nativo e revisão do servidor de maneira coerente, restaurar IDs/owners/estáticos do mod e somente depois liberar tarefas. A proposta está em `artifacts/save-resume-investigation/LIVE-STATE-CUTOVER.md`; a ordem estudada em `capture-barrier/RESTORE-ORDER.md`. Esses arquivos são evidência local ignorada pelo Git: se estiverem ausentes em um clone, peça um recorte não proprietário ou refaça a investigação em sua instalação; não suponha os resultados.

Ponto inicial útil: verificar a possível barreira na thread Simulator, os callbacks de persistência e a cobertura de workers/render/jobs. `RETOMAR-ESTADO-VIVO.md` registra que `C61DC0`/`C62860` usam contexto compartilhado e podem escrever recursos; **não** as invoque como atalho para capturar o mundo. Projete primeiro um teste controlado que mostre uma revisão única do estado e uma restauração completa em cópias descartáveis. A entrada tardia ainda cancela ações; não retire `stopLiveActionsForJoin` antes de provar a substituição.

## Se você tem EA App ou outra edição

Contribuição imediata: inventário de versão/hashes, IDs S3SA, comparação de assinaturas e IL, mapa das cinco consultas nativas de `ProductID`, pontos da bridge/overlay e hooks S3MM. Escreva um relatório com evidência e diferenças por edição. A política é aceitar a última build de cada edição **após portar e validar**. Para habilitar uma edição, serão necessários mapeamento da bridge para seu executável, filtro de produtos comprovado, extração/compilação das DLLs correspondentes, observer compatível, build dos componentes, testes isolados e jogo real em duas instâncias. Mudar somente `game-version-policy.js` ou copiar endereços Steam não é portabilidade.

## Forma de apresentar uma descoberta

Registre: hipótese; edição e hashes; ferramenta/versão; endereço ou assembly + MVID + token; trecho mínimo de evidência (sem redistribuir arquivo EA); observação estática versus runtime; limites e alternativas; arquivo de código que mudaria; teste mínimo repetível. Evidência REA inclui ID e cobertura/limitações. Publique uma conclusão proporcional ao que foi observado.
