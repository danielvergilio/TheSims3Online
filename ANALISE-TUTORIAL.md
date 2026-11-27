<!-- project-agility-rule -->
Regra permanente: agir com agilidade, evitar overengineering, reutilizar o existente e validar de forma focada; aprofundar com REA/Ghidra apenas quando necessário. Consulte AGENTS.md e NRAAS-CONSULTA.md na raiz do projeto.

# Conferência do tutorial de mod de script

Fonte: https://modthesims.info/wiki.php?title=Tutorial:Sims_3_Pure_Scripting_Modding. Também foi lida a página de projeto compatível vinculada pelo próprio tutorial.

| Trecho do tutorial | Exigência | Situação no projeto |
|---|---|---|
| Introdução e ferramentas | Mod de script puro; jogo configurado para scripts; ferramentas de pacote e descompilação | O jogo lista os pacotes de script; S3PE/s3pi e referências extraídas estão disponíveis. A listagem não comprova execução. |
| Extração das bibliotecas | Extrair assemblies dos pacotes do jogo e referenciar as versões próprias | As referências usadas na compilação vêm dos pacotes da instalação e foram identificadas por metadados e hashes em `INVESTIGACAO.md`. Os arquivos locais têm nomes de instância, mas mantêm os nomes internos dos assemblies; o tutorial recomenda exportá-los com os nomes fornecidos pelo S3PE. |
| Projeto compatível | Biblioteca .NET 2.0, sem referências automáticas ao mscorlib da máquina; referências ao jogo; x86 | A compilação usa `/nostdlib+`, as referências extraídas e `/platform:x86`. O IL mostra metadados `v2.0.50727` e mscorlib 2.0. Os caminhos por instância diferem da apresentação recomendada, sem evidência por si só de erro de resolução. |
| Preparação do assembly | `[assembly: Tunable]` | Faltava inicialmente por erro nosso. Foi incluído e confirmado na saída do IL. |
| Estrutura do script | Namespace próprio, classe, campo estático com `[Tunable]` e construtor estático | `TS3MultiplayerObservation.Bootstrap` contém o campo e o construtor. O mod mínimo independente `TS3TutorialCheck.Bootstrap` segue a mesma estrutura. |
| Motivo da inicialização | Tuning XML define o campo; o acesso dispara o construtor estático | XML e atributo estão presentes, mas a execução do construtor ainda não foi comprovada. Não presumir que o jogo processou o tuning. |
| Carregamento do mundo | Registrar `World.OnWorldLoadFinishedEventHandler` no construtor; executar lógica no callback | Ambos os testes registram o callback. O teste mínimo tenta pausar e mostrar notificação após carregar o mundo; não houve confirmação inequívoca da notificação. |
| XML | `<base>`, `<Current_Tuning>`, `kInstantiator` com valor True | O XML efetivamente extraído do pacote contém esses elementos e começa com `<`; foi comparado com o pacote instalado `teste01.package`. |
| Package: assembly | S3SA `0x073FAA07`, grupo zero e DLL importada | A DLL extraída do pacote v6 tem o mesmo SHA-256 da última compilação: `1e9020bbd2a303df31a1488660de6f8ae15851e892e7c87d71e33570a54f7d1b`. |
| Package: tuning | XML `0x0333406C`, grupo zero, instância FNV64 do namespace + classe | `TS3MultiplayerObservation.Bootstrap` gera `5ED0A094DD0ACAAF`; o XML do pacote usa essa chave. A implementação foi conferida com a chave de `TS3BuildStateMVP.Bootstrap` existente. |
| Teste do exemplo | Carregar save e observar efeito; experimentar alarmes e eventos depois | O exemplo mínimo foi detectado como pacote pelo jogo. O mundo abriu pausado, mas isso pode ser o estado inicial normal; sem notificação observada, ainda não prova o callback. Alarmes e eventos de viagem são exemplos do tutorial, não requisitos para a ponte de seleção. |
| Mod de evento | `EventTracker.AddListener` e callback retornando `ListenerAction.Keep` | O mod principal usa essa API; não foi possível validar a inscrição nem recepção no jogo. |

O pacote de diagnóstico `TS3TutorialCheck.package` foi retirado da pasta ativa e preservado em `artifacts/TS3TutorialCheck-installed-backup.package`. O jogo permaneceu aberto, em janela, com o pacote que já havia lido nesta sessão. A ponte principal segue instalada; não houve transmissão confirmada de evento real.

## Ajuste solicitado: estrutura e referências explícitas

O atributo de assembly agora fica em `probe/Properties/AssemblyInfo.cs`. O projeto `probe/TS3MultiplayerObservation.csproj` define `TargetFrameworkVersion` como `v2.0`, plataforma `x86`, `NoStdLib` e referências com `Private=False` para as dez DLLs extraídas desta instalação. `node .\tools\prepare-game-references.js` prepara cópias com os nomes de assembly recomendados, verificando SHA-256 antes e após a cópia. A listagem dos nomes e versões internos foi obtida com `AssemblyName.GetAssemblyName`: `mscorlib`, `System` e `System.Xml` são 2.0.0.0; `SimIFace` é 1.0.0.50; os demais vêm dos pacotes do jogo identificados na seção anterior.

O MSBuild compilou o projeto para `artifacts/probe-project/TS3MultiplayerObservation.dll`. A inspeção IL confirmou metadados `v2.0.50727`, referência `mscorlib 2.0.0.0`, referência a `SimIFace` e o atributo `[assembly: Tunable]`. O compilador/MSBuild é uma versão instalada mais nova, mas o assembly é gerado com as referências extraídas e metadados 2.0. Isso não comprova, sozinho, a execução do mod no runtime do jogo. O arquivo `.package` instalado anteriormente não foi substituído por esse novo build durante esta alteração.

Na releitura posterior, `node .\tools\audit-msbuild.js` executou um rebuild de diagnóstico e confirmou no comando efetivo do compilador `/nostdlib` e referências em `artifacts\references` para `mscorlib.dll`, `SimIFace.dll`, `Sims3GameplaySystems.dll` e `UI.dll`. O log completo está em `artifacts/msbuild-audit.log`. Isso confirma os arquivos passados ao compilador, não a inicialização do mod pelo jogo.
