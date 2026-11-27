<!-- project-agility-rule -->
Regra permanente: agir com agilidade, evitar overengineering, reutilizar o existente e validar de forma focada; aprofundar com REA/Ghidra apenas quando necessário. Consulte AGENTS.md e NRAAS-CONSULTA.md na raiz do projeto.

# Política comum da sessão multiplayer

O preflight `ensureSessionPolicy(documentsRoots)` de `tools/session-policy.js` aplica o mesmo conjunto de opções de gameplay a todos os perfis antes de abrir o jogo. Ele preserva outras opções (gráficos, resolução, áudio), verifica todos os arquivos antes de escrever, cria backups exclusivos ao lado de cada `Options.ini` e valida o resultado. Executá-lo de novo sem mudanças não cria outro backup.

`probe/SessionPolicy.cs` aplica os controles correspondentes no simulador, após o mundo carregar, após a criação/importação dos jogadores e nas verificações periódicas chamadas pelo mod.

| Sistema | Opções comuns | Controle gerenciado |
|---|---|---|
| Sims e pets | autonomia UI 0; selecionado desativado | `AutonomyRestrictions.SetLevel(OffForAllSims)` e `SetPetLevel(OffForAllSims)` |
| História EA | `EnableStoryProgression=0` | `StoryProgressionService.SetMode(Disabled)` remove seu alarme |
| Envelhecimento | `EnableAging=0` | `AgingManager.Singleton.Enabled=false` desagenda transições e aborta tarefas de age-up |
| População de pets/celebridades | `EnablePets=0`, `EnableCelebrities=0` | Chaves consumidas pelas demografias de história; não removem Sims existentes |
| Clima | neblina, chuva, neve e granizo 0 | `SetWeatherEnabled(false)` e reset da fila quando necessário |
| Estações | somente verão habilitado | `SetSeasonEnabled` e `ForceRequestSeason(Summer)` quando necessário |
| Lua | ciclo e fase automática 0; fase configurada 4 | `EndLunarCycle` e `ForceLunarPhase(4)` fixam lua nova e retiram callbacks do ciclo |
| Tutoriais | tutorial e introdução 0 | Opções compartilhadas no `DeviceConfig` |
| Minimização | `SimWhileMinimized=1` | O launcher deve passar também `-SimWhileMinimized:true`, pois o consumidor nativo examinado lê a chave de inicialização |

**A diferença entre a UI e a API é relevante:** `autonomylevel=0` no INI não é o enum `OffForAllSims`. `OptionsModel.GetAutonomyLevelSavedOption()` mapeia UI 0 para enum `One=2`. A política utiliza diretamente o enum `OffForAllSims=0` em todas as instâncias.

`LogSessionPolicy()` registra os níveis reais de autonomia, o estado do gerenciador de envelhecimento, o modo privado do serviço de história quando a reflexão estiver disponível, a fase lunar e os valores de configuração consultados. Não substitui a verificação de aplicação dos comandos nem estabelece sincronização completa de todos os timers do motor.

## Evidência nas DLLs extraídas

- `artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il:1999611`: mapeamento da autonomia salva.
- `artifacts/AutonomyRestrictions.il`: enum e controles diretos da autonomia.
- `artifacts/multiplayer-options/StoryProgressionService.il:265`: `SetMode`; `Schedule` remove alarmes em Disabled.
- `artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il:1972554`: `AgingManager.Enabled`.
- `artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il:374451`: controle dos tipos de clima.
- `artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il:2625932`: `EndLunarCycle`.
- `artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il:1864343`: chave `EnablePets` na demografia de população de pets.

## Velocidade fixa e restrições dos jogadores

`probe/SessionClock.cs` fixa a velocidade Normal, sem pacotes de solicitação/estado de relógio. No modo Live, após o jogador estar selecionado, primeiro compara a velocidade atual e usa `Gameflow.SetGameSpeed(Normal, Automation)` se necessário. Em seguida usa `Gameflow.LockGameSpeed(Normal)`. A API trava o controle no motor e avisa a UI com `locked=true`; os botões de velocidade são desabilitados. Uma mudança posterior apenas agenda nova conferência no simulador.

A política respeita um lock pertencente a carregamento, CAS ou diálogo do motor. Não usa o contexto GameStates para forçar a execução de um estado que deve estar temporariamente bloqueado. `SimWhileMinimized=1` e o argumento nativo correspondente tratam a pausa por minimização.

`probe/SessionRestrictions.cs` desabilita os botões de construir/comprar com `HudController.EnableBuildMode/EnableBuyMode`, desliga os flags de edição dos lotes, `sAlwaysAllowBuildBuy`, testing cheats e MovieMaker cheats. Uma entrada residual em Build/Buy agenda retorno ao Live. Os flags dos lotes alterados são guardados para restauração no encerramento do mundo.

Os atalhos públicos de console de cheats e entrada em Build/Buy precisam também ser consumidos pela camada nativa antes de chegar ao motor; os comandos internos utilizados pelo mod permanecem registrados. Não basta desligar `testingCheatsEnabled` para impedir comandos normais como dinheiro/relógio no console.

`SimClock.CurrentTicks` soma ticks do simulador, início e ticks avançados. Os setters públicos `StartTime` e `TicksAdvanced` também alteram o relógio nativo; não realinham, por si só, todos os alarmes e estados de interações. Portanto, acertar a hora exibida não prova sincronização da simulação. Esses setters não são usados por esta política.

## Validação

Uma falha do mod no modo multiplayer interrompe o bootstrap e a replicação, grava o código/motivo e publica um pedido fatal independente do canal de arquivos. A ponte nativa apresenta um alerta do Windows e encerra somente aquela instância após o aviso ser confirmado. Isso cobre configuração inválida, inicialização incompleta, erro do codec, falha de transporte/aplicação de comando e exceções internas. Cancelamento de usuário, preempção normal e falha de rota do próprio jogo continuam no ciclo normal da interação.

O canal fatal usa offset 21200 (state 0, flags 4, código UTF-16 em 8 e mensagem em 136), sem esperar Simulator.Sleep ou uma operação de IO ocupada. Testes gerenciados e nativos verificam o mesmo layout, publicação única, aceite antes do diálogo e encerramento apenas do processo correspondente. Os watchdogs nativos aplicam limites de 15 minutos sem o componente de scripts e 60 segundos sem relay com o mundo ativo; carregamento e saída normal não consomem esse segundo prazo. O mod não salva automaticamente ao falhar.

```powershell
node .\tools\session-policy.test.js
node .\scripts\check-session-policy-build.js
```

Os testes exercitam perfis temporários, preservação das preferências locais, idempotência, backups, igualdade das chaves e recusa de chaves duplicadas. O check C# compila os partials atuais de `Bootstrap` em um artefato separado, usando apenas as referências extraídas do jogo.
