# Preparação para um primeiro GitHub público

Triagem inicial feita em 27/11/2026 para [TheSims3Online](https://github.com/danielvergilio/TheSims3Online). Este documento registra o que entra no Git, o que permanece apenas local e as limitações de reprodução. O mantenedor decidiu publicar sem licença de código por enquanto.

## Inventário e decisão de exclusão

O diretório continha **48.835 arquivos e aproximadamente 2,96 GB** fora de `.git`. `artifacts/` respondia por **48.389 arquivos e 2,78 GB**, com saves/cópias de teste, referências EA extraídas, builds, IL, projetos Ghidra, logs, dumps, backups, credenciais de sessões locais e resultados de pesquisa. Quatro JSON `evidencias-rea*.json` na raiz acrescentavam cerca de 177 MB. Esses dados devem continuar acessíveis localmente para auditoria/pesquisa, mas ficam **fora do Git**. Não foram apagados. O `.gitignore` cobre ainda `obj/bin`, `.obj`, disassembly gerado, executáveis, DLL/ASI/packages, `.sims3`, logs, dumps, backups e configuração pessoal.

| Grupo | Decisão | Motivo |
| --- | --- | --- |
| `probe/*.cs`, `native/*.cpp`, `native/chat_overlay/src/`, `tools/*.js`, scripts de investigação em `scripts/*.js` | Candidatos a versionamento | Fonte necessária para continuar e revisar o trabalho. Alguns scripts antigos devem ser lidos antes de executar. |
| Documentos `.md`, `AGENTS.md`, XML/CMake e configuração de exemplo | Candidatos a versionamento | Contexto técnico e entrada para colaboradores. Documentos históricos têm datas/escopo próprios. |
| `artifacts/`, `evidencias-rea*.json` | Excluídos do Git, mantidos no disco | Dados locais, massivos, muitas vezes derivados do jogo ou contendo informações de execução. |
| `probe/obj/`, `probe/bin/`, `.obj` na raiz, `scripts/*.asm.txt` | Excluídos do Git, mantidos no disco | Saídas reproduzíveis de compilação/desmontagem. |
| `probe/resources/NoIntroMaxis.package` e DLLs EA extraídas | Excluídos do Git | Dados do jogo/asset com redistribuição não resolvida; cada contribuidor usa sua instalação. |
| `release/TS3MultiplayerObservation-v35.package` e `manifest.json` | Candidato excepcional, ainda não publicado | Package compilado do mod sem NoIntroMaxis, SHA verificado; ainda não houve teste real desse build nesta rodada. |
| `tools/install-v*`, `tools/deploy-bridge-v*` e demais mutadores históricos específicos no `.gitignore` | Excluídos do primeiro Git, mantidos no disco | Operam versões antigas e vários têm caminhos pessoais fixos; não fazem parte do launcher `/2`. |
| `web-port/` | Excluído do primeiro Git, mantido no disco | Experimento de navegador independente do multiplayer atual, sem motor do jogo executando. |
| `multiplayer.config.json` | Excluído do Git | Caminhos e escolhas locais; use `multiplayer.config.example.json`. |

O inventário acima classifica por **origem e uso**, não autoriza apagar indiscriminadamente `artifacts/`: vários relatórios de prova referem seus hashes e logs. Para uma limpeza física futura, arquive primeiro um inventário de hashes e mantenha os subconjuntos citados por `RETOMAR-ESTADO-VIVO.md` e `SAVE-E-RETOMADA.md`. A exclusão do Git já impede o envio acidental desse material.

## Bloqueios para uma publicação reproduzível

1. **Licença:** o mantenedor escolheu publicar sem `LICENSE` por enquanto. Isso permite inspeção e colaboração nos termos da plataforma, mas não concede uma licença geral de reutilização ou redistribuição. A licença de ferramentas/SDKs de terceiros não se transfere ao projeto.
2. **Build limpo:** [SETUP-E-BUILD.md](SETUP-E-BUILD.md) documenta e automatiza a extração das dez DLLs da Steam suportada, a compilação da DLL e o empacotamento do mod sem NoIntro. `NoIntroMaxis.package` não acompanha o Git. Bridge, layout, overlay e S3MM têm passos documentados, mas ainda exigem ferramentas/instalação própria e um teste de clone limpo em outra máquina. EA App/1.69 exige portabilidade técnica separada. DLLs EA não devem ser publicadas: o [acordo da EA](https://www.ea.com/legal/user-agreement) restringe a redistribuição de seu conteúdo.
3. **Código histórico:** os instaladores e mutadores antigos de maior risco foram excluídos do primeiro Git. Outros diagnósticos de versões anteriores ainda têm caminhos locais fixos; estão no escopo de fonte/pesquisa, mas não devem ser anunciados como instalação atual. Revisão posterior pode arquivá-los em uma pasta `legacy/` com instruções próprias; isso exigirá corrigir referências e não foi feito nesta rodada.
4. **Privacidade de texto:** foram convertidos os links absolutos do guia de autoload e excluídos alguns scripts locais com PIDs/caminhos fixos. Antes de tornar o repositório público, revise o restante do texto para nomes/IDs observados em testes. O `.gitignore` não protege texto já versionado.
5. **Segurança de rede:** padrão em loopback. Eventos/chat por TCP ainda requerem proteção de transporte antes de exposição pública. Publicar o código não equivale a disponibilizar um servidor público.
6. **Primeira tela:** o [README.md](README.md) já contém o texto único para outra IA clonar e estudar o projeto, com a URL `https://github.com/danielvergilio/TheSims3Online.git`. Confirme o endereço após criar o remoto.

## Conferência antes de cada envio

```powershell
git status --short
git ls-files --others --exclude-standard
git diff --check
git diff
node .\scripts\check-github-readiness.js
```

Confira individualmente qualquer arquivo grande ou binário listado. Revise os arquivos de texto para tokens, caminhos pessoais e conteúdo derivado do jogo; não publique logs completos. Um teste de clone limpo em outra máquina ainda é necessário para medir a reprodução completa. Um teste local com `artifacts/` pré-existente não demonstra que outra pessoa conseguirá compilar. Antes de adicionar arquivos novos, confira a lista exata de candidatos.
