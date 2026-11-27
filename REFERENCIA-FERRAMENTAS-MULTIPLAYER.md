# Ferramentas de modding do The Sims 3: referência para uma IA programadora

Data da investigação: **31 de outubro de 2026**.

Objetivo: registrar a existência das ferramentas dos seis links fornecidos, explicar suas capacidades e limitações conhecidas e indicar em que elas poderiam ajudar no desenvolvimento de um mod multiplayer do The Sims 3.

Escopo: somente os seis materiais abaixo, arquivos internos do repositório e documentação diretamente indicada pelas próprias páginas. Este documento não recomenda nem pressupõe o uso de outros projetos de modding.

Validação da investigação: leitura de páginas, documentação, exemplos, comentários pertinentes e inspeção de partes do código do Sims3MonoModder. **Não houve compilação dos componentes, execução no jogo nem teste de duas instâncias conectadas.** A análise não comprova compatibilidade ou multiplayer funcional.

## 1. Como interpretar as afirmações

| Rótulo | Significado |
| --- | --- |
| **Documentado** | A página ou documentação do autor descreve a capacidade. Não significa que ela tenha sido testada nesta investigação. |
| **Observado no código** | Uma implementação ou assinatura correspondente foi encontrada no código examinado. Ainda pode conter bugs ou depender de condições não testadas. |
| **Alegação do autor** | Promessa de desempenho, estabilidade ou abrangência que não foi medida ou demonstrada independentemente aqui. |
| **Hipótese de aplicação** | Possibilidade de engenharia proposta neste documento. Exigiria implementação e teste próprios. |
| **Não demonstrado** | Os materiais examinados não fornecem evidência suficiente para afirmar a capacidade. Não equivale a uma prova de impossibilidade. |

Uma IA que usar esta referência deve preservar essas distinções. Em particular, não transformar uma hipótese de aplicação em uma API existente.

## 2. Os seis links e sua relação

| Nº | Fonte fornecida | Conteúdo e papel |
| --- | --- | --- |
| 1 | [Sims3MonoModder no GitHub](https://github.com/sims3fiend/Sims3MonoModder) | Framework, ferramentas de inspeção e hooks no runtime do jogo. |
| 2 | [C# Script Utility no Mod The Sims](https://modthesims.info/d/615096/c-script-utility.html) | Publicação da biblioteca auxiliar de Battery; arquivo listado na versão 1.043. |
| 3 | [Sims 3 Script Extender no Nexus, mod 130](https://www.nexusmods.com/thesims3/mods/130) | Publicação do S3SE, voltado à entrada e saída de dados; versão indicada 1.04. |
| 4 | [Sims 3 Script Extender Overview, tópico 655277](https://modthesims.info/showthread.php?t=655277) | Documentação das APIs e da inicialização do S3SE. |
| 5 | [Tutorial de uso do S3SE, tópico 653301](https://modthesims.info/showthread.php?t=653301) | Exemplos de carregamento de DLL e experimentação com operações locais do jogo. |
| 6 | [C Sharp Script Utility no Nexus, mod 129](https://www.nexusmods.com/thesims3/mods/129) | Publicação mais recente da mesma Utility; versão indicada 1.047. |

Esses links cobrem **três projetos**, e não seis ferramentas independentes:

- **Sims3MonoModder — S3MM:** inspeção, carregamento, hooks e integração com o runtime.
- **C# Script Utility — Utility:** biblioteca auxiliar usada por script mods.
- **Sims 3 Script Extender — S3SE:** componente cuja interface C# é fornecida pela Utility e que acrescenta operações de entrada e saída.

Instalar a Utility não comprova que o componente S3SE esteja instalado e inicializado. Os materiais também não demonstram que S3MM, Utility e S3SE tenham sido testados conjuntamente nas versões examinadas.

## 3. Sims3MonoModder — S3MM

### 3.1. O que é e como atua

**Documentado e observado no código:** combina um componente nativo Windows x86 com uma biblioteca auxiliar C#. Intervém no Mono embutido do TS3 e instala hooks durante a execução.

O mecanismo de patch examinado altera estruturas de métodos do interpretador em memória. Ele trata métodos já transformados pelo runtime e métodos que ainda serão transformados. Portanto, sua atuação vai além de carregar uma assembly adicional ou modificar um package antes da execução.

Fonte técnica: [method_patcher.cpp, commit examinado](https://github.com/sims3fiend/Sims3MonoModder/blob/63788a98ca81229b1ac7f1f6a6eb257ed8f2b83a/src/modding/method_patcher.cpp#L38-L150).

### 3.2. Capacidades e possíveis usos

| Capacidade encontrada | Evidência | Hipótese de aplicação ao multiplayer |
| --- | --- | --- |
| Hooks e cadeias com prioridade | API e implementação | Capturar uma operação local, acrescentar validação ou controlar sua execução. |
| Watchers para observação de chamadas | API e exemplos | Investigar eventos relevantes e produzir registros comparáveis entre instâncias. |
| `Cache`: resolução de classes, campos e métodos; leitura, escrita e invocação | API | Extrair parcelas do estado e investigar como aplicar alterações recebidas. |
| Carregamento de fontes C# ou DLLs e recarga durante a sessão | Documentação e código | Acelerar testes de instrumentação. |
| `OnLoad` e `OnUnload` | API e exemplo | Instalar e remover callbacks e recursos próprios do mod. |
| Persistência de campos marcados | Ponte e exemplo | Guardar metadados do multiplayer no save, após testar o ciclo de gravação e restauração. |

Fontes: [repositório e README](https://github.com/sims3fiend/Sims3MonoModder), [Helper da release](https://github.com/sims3fiend/Sims3MonoModder/blob/d363c80ac1aa02396ce6628548e22088464ceecd/S3MM.Helper/S3MM.cs).

**Alegações do autor:** caminhos de dispatch descritos como sem overhead, cache de reflexão rápido e hooks descritos como não destrutivos. Não houve benchmark independente. Essas expressões não garantem ausência de custo, de conflito ou de falha.

### 3.3. Diferença obrigatória entre release e código atual

| Referência conferida | Versão da API | Observação |
| --- | --- | --- |
| Release `1.3.0-beta`, commit `d363c80ac1aa02396ce6628548e22088464ceecd` | **3** | Contém hooks, cache e ciclo de carregamento; não contém a API pública gerenciada `Threading.Post`. |
| Código `main` examinado, commit `63788a98ca81229b1ac7f1f6a6eb257ed8f2b83a` | **4** | Acrescenta, entre outros recursos, `S3MM.UI` e `S3MM.Threading.Post`. |

Não escrever código para API 4 supondo que ele funcionará com o binário da release 1.3.0-beta. Revalidar versão do componente nativo e do Helper antes de implementar.

Fontes: [release 1.3.0-beta](https://github.com/sims3fiend/Sims3MonoModder/releases/tag/1.3.0-beta), [API 3](https://github.com/sims3fiend/Sims3MonoModder/blob/d363c80ac1aa02396ce6628548e22088464ceecd/S3MM.Helper/S3MM.cs#L15-L17), [API 4](https://github.com/sims3fiend/Sims3MonoModder/blob/63788a98ca81229b1ac7f1f6a6eb257ed8f2b83a/S3MM.Helper/S3MM.cs).

### 3.4. Thread de simulação

**Observado no código da API 4:** a assinatura pública é `S3MM.Threading.Post(SimThreadAction action)`. Não assumir que o parâmetro seja `System.Action`.

O código descreve o interpretador como não reentrante entre threads e agenda ações para a thread da simulação. Isso oferece um possível ponto de entrega de operações recebidas do componente de comunicação. Entretanto, não cria transporte de rede e não comprova que qualquer operação de gameplay possa ser executada sem restrições adicionais.

A fila gerenciada é drenada sem um orçamento explícito de tempo por tick. Uma integração multiplayer precisaria limitar a quantidade de trabalho aplicada por ciclo. A release API 3 já possui uma fila interna C++; isso não equivale à existência de `Post` como API pública para scripts naquela release.

Fontes: [Threading](https://github.com/sims3fiend/Sims3MonoModder/blob/63788a98ca81229b1ac7f1f6a6eb257ed8f2b83a/S3MM.Helper/S3MM.cs#L3005-L3055), [ponte nativa](https://github.com/sims3fiend/Sims3MonoModder/blob/63788a98ca81229b1ac7f1f6a6eb257ed8f2b83a/src/core/mono_bridge.cpp#L704-L778).

### 3.5. Exemplos concretos e limites

O `ExampleMod` demonstra hooks em `RandomUtil` e `SimRoutingComponent.UpdateWalkStyle`, acesso a campos de autonomia, comandos de console e persistência.

Esses exemplos ajudam a localizar pontos de investigação. Um hook de estilo de caminhada não constitui replicação de movimento; acesso a uma restrição de autonomia não demonstra controle integral da autonomia do mundo. A persistência apresentada guarda dados do mod e não implementa sincronização entre máquinas.

Os ponteiros e handles usados pelo framework são locais ao processo. O multiplayer precisaria definir sua própria identidade de entidades e resolver a correspondência com objetos locais.

Fonte: [ExampleMod.cs](https://github.com/sims3fiend/Sims3MonoModder/blob/63788a98ca81229b1ac7f1f6a6eb257ed8f2b83a/examples/ExampleMod/ExampleMod.cs).

### 3.6. O que não presumir

- **Assinaturas intercambiáveis:** hooks precisam declarar exatamente o tipo de retorno do alvo, inclusive enum ou struct. Preservar o encadeamento requer chamar `CallNext` quando apropriado; `CallOriginal` pula a cadeia. Alvos genéricos inflados têm tratamento específico com `RegisterByPointer` e dispatch com boxing. Conferir o exemplo correspondente antes de gerar o hook.
- **Runtime moderno:** o compilador usa `/nostdlib`, `/platform:x86` e referências do jogo. Um compilador mais novo não substitui o Mono do TS3 nem garante suporte a bibliotecas modernas.
- **Transporte pronto:** não foi encontrada uma implementação multiplayer de sockets, TCP/UDP ou named pipes nos componentes examinados. O `CreatePipe` do compilador captura saída do `csc.exe`.
- **Bridge genérica pública:** o código nativo registra chamadas internas, mas isso não demonstra uma API pública C# que permita a qualquer mod registrar funções nativas arbitrárias.
- **Compatibilidade universal:** o projeto depende de estruturas, padrões e endereços internos. Não houve teste por versão/distribuição do jogo.
- **Recarga transparente de sessão:** conexões, callbacks e dados próprios exigiriam tratamento explícito no ciclo de vida do mod.

Fontes: [regras e exemplos de hooks](https://github.com/sims3fiend/Sims3MonoModder/blob/63788a98ca81229b1ac7f1f6a6eb257ed8f2b83a/examples/README.md#L71-L110), [compilador](https://github.com/sims3fiend/Sims3MonoModder/blob/63788a98ca81229b1ac7f1f6a6eb257ed8f2b83a/src/modding/mod_compiler.cpp#L235-L273), [registro e entrega de chamadas da UI](https://github.com/sims3fiend/Sims3MonoModder/blob/63788a98ca81229b1ac7f1f6a6eb257ed8f2b83a/src/ui/mod_ui.cpp#L87-L93).

O repositório se apresenta como beta para desenvolvedores e declara licença GPL-3.0. Consultar os termos antes de modificar ou distribuir componentes; este documento não determina a licença de um mod independente.

## 4. C# Script Utility — as publicações MTS e Nexus

### 4.1. Função da biblioteca

**Documentado:** biblioteca de métodos e classes para facilitar script mods. Apresenta menus, alteração de sliders, exportação/importação de configurações, tarefas no Simulator, integração com S3SE e outras funções auxiliares.

**Hipótese de aplicação:** interface de configuração da sessão, comandos de diagnóstico, aplicação de alterações de aparência e armazenamento de configurações próprias. A existência desses recursos não fornece regras de controle de Sims ou sincronização.

Fonte: [Utility no MTS](https://modthesims.info/d/615096/c-script-utility.html).

### 4.2. As versões não são equivalentes

| Publicação | Informação conferida |
| --- | --- |
| MTS | Arquivo listado `Battery_Utility_1.043.7z`, enviado em 11/03/2023; página atualizada em 17/05/2023. |
| Nexus | Versão indicada **1.047**, atualizada em 20/07/2024. |

O changelog do Nexus registra `BuildSingleSimoutfit` e `BuildSimoutfits` na 1.046. Na 1.047, registra uma primeira implementação de `SetCasPart_FTOR` e uma base para eventos `Simchanged` ao usar sliders ou outros FTORs.

**Hipótese de aplicação:** aplicar roupas e mudanças de aparência em operações discretas. **Não demonstrado:** cobertura de todas as alterações de aparência realizadas por qualquer caminho do jogo. Também não demonstra distribuição de conteúdo personalizado ou igualdade dos recursos instalados.

Fontes: [MTS](https://modthesims.info/d/615096/c-script-utility.html), [Nexus e changelog](https://www.nexusmods.com/thesims3/mods/129).

### 4.3. Limitações da documentação vinculada

**Documentado:** `RemoteUtil` permite localizar e invocar funcionalidades de assemblies carregados na mesma instância, inclusive por métodos como `CallStaticMethod` e obtenção de delegates. O termo não indica RPC entre computadores.

O serializer padrão possui limitações, incluindo referências cíclicas e exigência de construtor sem parâmetros. Os exemplos tratam de configurações e objetos próprios; não demonstram serialização completa do mundo ou do save.

As funções de adição de interações atuam nos objetos existentes quando são chamadas. Objetos criados ou carregados depois exigem acompanhamento adicional.

As tarefas são apresentadas como execução pelo Simulator. Não há base suficiente para tratá-las como um pool moderno de threads do sistema ou como I/O assíncrono de rede.

Fonte: [C# Script Utility Overview, documentação indicada pelas páginas da Utility](https://modthesims.info/showthread.php?t=661343).

### 4.4. Distribuição

As páginas orientam usar a Utility referenciando a DLL e chamando seus métodos. A publicação MTS pede não incluir o package no download do próprio mod, mas fornecer link e versão exigida. A publicação Nexus mantém restrições de reupload e alteração.

Não presumir autorização para copiar, embutir, modificar ou relicenciar os componentes. Dependência instalada separadamente e incorporação ao pacote do multiplayer são situações diferentes.

Fontes: [política MTS](https://modthesims.info/d/615096/c-script-utility.html), [permissões e notas Nexus](https://www.nexusmods.com/thesims3/mods/129).

## 5. Sims 3 Script Extender — S3SE

### 5.1. Função e evidência disponível

**Documentado:** amplia operações de entrada e saída acessíveis aos script mods. A publicação Nexus apresenta a versão **1.04**, atualizada em **11/02/2023**, e exige a Utility como interface C#.

Não foi encontrado código-fonte do S3SE diretamente disponibilizado nos materiais examinados. Assim, seus detalhes internos de comunicação, bloqueio, concorrência e limites de dados não foram confirmados por inspeção de implementação.

Nos comentários, o autor orienta ajustar `Delay_ms` em determinado diagnóstico de crash. Isso indica uma condição de inicialização a investigar, sem provar falha em todas as máquinas.

As permissões da publicação restringem redistribuição e exigem autorização para determinadas modificações ou incorporações.

Fontes: [S3SE no Nexus](https://www.nexusmods.com/thesims3/mods/130), [comentários](https://www.nexusmods.com/thesims3/mods/130?tab=posts).

### 5.2. APIs documentadas

O tópico 655277 apresenta:

- `Battery.S3SE.IsInitialized()`;
- `Battery.S3SE.IO.LoadAssembly(...)`;
- `Battery.S3SE.IO.File.ReadAllBytes`, `ReadAllText`, `WriteAllBytes` e `WriteAllText`;
- consulta, criação e listagem de arquivos e diretórios;
- operações de áudio global.

**Ressalva explícita:** verificar `IsInitialized()` antes de usar as demais operações. O autor alerta para loop infinito e congelamento do jogo se a integração não estiver inicializada.

A sobrecarga de `LoadAssembly` com `RunInitializer` pode procurar classe `Main` e método `static void Initialize()`. Não generalizar essa convenção opcional para toda forma de carregamento de assembly.

**Não demonstrado:** sockets, transporte entre computadores, execução assíncrona, atomicidade de arquivos, ordenação ou confirmação de mensagens.

Fonte: [S3SE Overview](https://modthesims.info/showthread.php?t=655277).

### 5.3. Hipótese de aplicação

O acesso a arquivos poderia sustentar um protótipo em que o mod troca dados locais com um componente de comunicação desenvolvido para o projeto:

```text
Mod no TS3
    ↕ dados locais
Componente de comunicação do projeto
    ↕ rede
Componente no outro computador
    ↕ dados locais
Mod na outra instância do TS3
```

Esse fluxo é uma proposta, não uma funcionalidade multiplayer entregue pelo S3SE. Exigiria formato de mensagens, identificação, ordenação, confirmação, tratamento de escrita parcial e recuperação de falhas.

Primeiros usos plausíveis: registros de comandos, capturas de estado, configurações e testes de envio de operações discretas. A adequação à atualização contínua de movimento dependeria de medições de latência e custo de I/O.

## 6. Tutorial de uso do S3SE

**Documentado por exemplos:** carregamento de DLL durante a sessão, execução de inicializador, notificações, enumeração de Sims com `Sims3.Gameplay.Queries.GetObjects<Sim>()`, consulta de `sim.Position`, criação de objetos e adição de uma interação personalizada.

O tutorial ressalta que a DLL precisa ser compilada de forma compatível com o jogo e recomenda também testar após reinício.

**Hipótese de aplicação:** laboratório para encontrar entidades, extrair dados e executar operações locais antes de integrá-las à comunicação.

**Não demonstrado:** replicação, interceptação automática de todas as interações, descarregamento de assemblies ou atualização completa das referências existentes. As operações locais são realizadas pelo código carregado; sua presença no exemplo não significa que o carregador as sincronize.

Fonte: [tutorial, tópico 653301](https://modthesims.info/showthread.php?t=653301).

## 7. Possível divisão de responsabilidades

Esta seção contém **hipóteses de arquitetura**, não uma integração testada.

| Responsabilidade do projeto | Ferramenta potencialmente útil | Trabalho próprio que permanece |
| --- | --- | --- |
| Descobrir onde o jogo executa operações relevantes | Inspeção, cache, exemplos e watchers do S3MM | Identificar métodos e verificar cobertura. |
| Capturar ou controlar operações | Hooks do S3MM | Definir intenção, validação e efeitos compartilhados. |
| Entregar trabalho ao contexto da simulação | API 4 do S3MM e mecanismos do Simulator | Testar contexto, limitar trabalho e tratar falhas. |
| Configuração e diagnóstico dentro do jogo | Utility; UI do S3MM API 4 | Implementar interface e regras da sessão. |
| Alterações de aparência | Recursos de SimTools/outfits da Utility | Definir dados, conferir recursos e medir cobertura. |
| Troca experimental com componente externo | I/O do S3SE | Construir comunicação, protocolo e garantias. |
| Experimentos locais rápidos | Fluxo de carregamento dos exemplos | Validar cada operação e seu ciclo de vida. |

Não é necessário decidir antecipadamente que as três ferramentas serão dependências obrigatórias. Escolher cada dependência após provar sua utilidade para uma operação delimitada.

Uma arquitetura a investigar teria um anfitrião responsável pelas mudanças compartilhadas:

```text
Cliente envia uma intenção
    → anfitrião valida e executa
    → resultado recebe identificação e ordem
    → clientes aplicam e conferem o estado
```

Os materiais oferecem meios de investigar partes desse fluxo. Não demonstram como impedir toda decisão conflitante da simulação nos clientes.

## 8. O que ainda precisaria ser desenvolvido

| Área | Questão a resolver |
| --- | --- |
| Identidade de entidades | Como associar o mesmo Sim ou objeto em processos distintos? |
| Controle | Qual jogador pode comandar cada entidade? |
| Relógio | Quem decide pausa, velocidade e avanço da sessão? |
| Autonomia | Como evitar decisões compartilhadas conflitantes? |
| Interações | Como representar início, cancelamento, falha e efeitos? |
| Movimento | Como conciliar caminho, posição, postura e animação? |
| Ciclo de entidades | Como comunicar criação, remoção e carregamento? |
| Divergência | Como detectar diferenças e restaurar consistência? |
| Save e reconexão | Qual estado é oficial e como um cliente volta à sessão? |
| Comunicação | Como tratar atraso, duplicação, ordem e desconexão? |

Enviar os mesmos comandos a duas instâncias não comprova que elas produzirão o mesmo estado. Não há demonstração, nesses materiais, de determinismo suficiente para assumir sincronização apenas por repetição de comandos.

## 9. Experimentos sugeridos para a IA programadora

Os experimentos abaixo são propostas de validação, ainda não executadas:

1. **Fixar versões:** registrar executável do jogo, distribuição, versões dos componentes e commit/API do S3MM.
2. **Observar uma operação:** registrar uma chamada delimitada e conferir quantas vezes ocorre, em que contexto e com quais efeitos.
3. **Executar localmente:** aplicar uma alteração pequena e verificar estado inicial, resultado e tratamento de falha.
4. **Trocar uma mensagem:** usar comunicação própria para transportar apenas essa operação entre duas instâncias.
5. **Impedir eco:** assegurar que aplicar uma mensagem recebida não a retransmita indefinidamente.
6. **Testar divergências:** introduzir atraso, duplicação, pausa e desconexão e conferir recuperação.
7. **Medir custo:** registrar tempo de aplicação, volume de dados e impacto na simulação.

Uma alteração discreta de aparência ou uma interação própria pode ser um primeiro caso. Sucesso nesse caso validaria somente aquele caminho, não o multiplayer completo.

## 10. Instruções para quem usar esta referência

- Tratar esta referência como um mapa de capacidades e pontos de investigação.
- Reabrir a fonte e conferir a assinatura antes de gerar código que dependa dela.
- Preservar a distinção entre API 3 da release e API 4 do commit examinado.
- Não inventar namespaces, métodos de rede ou garantias ausentes da documentação.
- Não interpretar `RemoteUtil` como rede, serialização de configurações como save completo ou hot reload como substituição do runtime.
- Não usar ponteiros locais como identidade entre computadores.
- Definir mensagens e operações explícitas do multiplayer; não converter nomes arbitrários de métodos recebidos pela rede em chamadas de reflexão.
- Registrar separadamente o que foi apenas lido, o que foi compilado e o que foi efetivamente testado no TS3.
- Manter o escopo nos projetos documentados aqui, salvo nova instrução do responsável pelo desenvolvimento.

**Decisão inicial sugerida:** investigar S3MM para instrumentação e controle; avaliar a Utility para funções auxiliares específicas; usar S3SE como candidato a I/O experimental. A seleção definitiva depende dos testes acima.
