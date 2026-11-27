<!-- project-agility-rule -->
Regra permanente: agir com agilidade, evitar overengineering, reutilizar o existente e validar de forma focada; aprofundar com REA/Ghidra apenas quando necessário. Consulte AGENTS.md e NRAAS-CONSULTA.md na raiz do projeto.

# Entrada dos jogadores no save

O launcher multiplayer usa o carregamento nativo `-worldFile:"nome.sims3"`. Depois que o mundo termina de carregar, o mod cria um Sim humano jovem adulto aleatório para cada jogador, com roupas, nome e traços gerados pelas rotinas do jogo.

O fluxo atual atende às duas instâncias locais: `host` no slot 1 e `guest` no slot 2. Cada jogador tem uma família com um único membro e um lote residencial diferente. A seleção de um jogador não troca a família ativa da outra janela.

## Uso

Execute `Iniciar-TS3-Multiplayer.cmd`. As duas cópias do save devem corresponder ao mesmo mundo e conter os mesmos lotes. São necessários dois lotes residenciais desocupados, ou as famílias dos jogadores já criadas e salvas.

O launcher cria uma pasta por sessão em `artifacts/player-sessions/`. Essa pasta contém as famílias exportadas para que a outra instância receba o mesmo Sim, incluindo aparência e roupas. O transporte continua restrito a esta máquina.

O perfil principal fica em `Documents/Electronic Arts/The Sims 3`; o segundo em `artifacts/second-game/Documents/Electronic Arts/The Sims 3`. Os perfis permanecem separados.

## Criação, chegada e reentrada

1. O mod reserva lotes residenciais por `LotId`, antes de criar qualquer família.
2. `Genetics.MakeSim(YoungAdult, sexoAleatorio, mundoAtual, uint.MaxValue)` constrói o Sim e suas categorias de roupa; `AssignRandomTraits` e `SimUtils` atribuem traços e nome.
3. `Household.Create`, `Add` e `Lot.MoveIn` criam a família individual. Famílias existentes do save não recebem os jogadores.
4. `PlumbBob.ForceSelectActor` seleciona o jogador local. O mod confirma também `Sim.ActiveActor` e `Household.ActiveHousehold`.
5. A chegada usa o efeito base `repoTeleport` e `FadeIn(false)`. É o efeito visual de teleporte, sem depender de expansão ou teleporter físico.
6. A família é exportada pelas APIs `HouseholdContents`/`DownloadContent` e importada na outra instância. Cada cópia conserva seus IDs internos; o mod mapeia um ID lógico estável por jogador.

As famílias recebem um marcador em `BioText` (`TS3MP/v1:host` ou `TS3MP/v1:guest`). Quando essas famílias estão no save, o mod as reutiliza para evitar duplicatas. Não salva a partida automaticamente.

## Ponte nativa

O runtime gerenciado do TS3 não resolve as chamadas Win32 usadas diretamente por P/Invoke neste teste: foi observado `EntryPointNotFoundException GetEnvironmentVariableW`. A configuração e as operações de arquivo passam pelo `TS3RingBridge.asi` já usado pelo projeto.

O launcher informa `TS3_MP_DOCUMENTS` explicitamente para a configuração de ambos os jogadores. Somente o convidado recebe `TS3_TEST_DOCUMENTS`, que ativa o redirecionamento do perfil e a separação do mutex. Assim, o host mantém seu perfil normal e não depende da resolução de documentos por Shell32 no worker.

Layout adicional no buffer `TS3NETRINGV002!!`:

| Offset | Uso |
|---|---|
| 12288 | Configuração dos jogadores; magic `MPC1`, slot, nome, sessão e Library. |
| 17000 | Mailbox de arquivos: atributos, cópia, diretório e append. |
| 24576 | Fila de logs UTF-16 consumida pela ponte e gravada como UTF-8 no perfil. |

As operações do jogo e os pedidos de arquivo são executados em `OneShotFunctionTask`. O tick da interface agenda novas tentativas mesmo com a simulação pausada.

O relay de eventos responde `TS3-EVENT-RELAY/2` ao `PING`. Cada Sim registrado aceita posições somente da sua sessão proprietária. Novas conexões recebem anúncio e última posição; sessões offline não recebem novos eventos que poderiam bloquear a fila atual.

## Build e instalação

Com os jogos fechados, na raiz do projeto:

```powershell
.\native\build_ring_bridge.cmd test
node .\tools\build-player-spawn-package.js
node .\tools\install-player-spawn.js
```

O instalador preserva o pacote, o cache e a ponte anteriores em `artifacts/player-spawn-backups/`, confere SHA-256 das cópias e restaura os arquivos se a instalação falhar. Não altera saves.

## Teste isolado

```powershell
node .\scripts\test-player-spawn.js
```

Abre somente o convidado em uma cópia descartável do save principal. Para testar a replicação e as duas famílias:

```powershell
node .\scripts\test-player-spawn.js --pair
node .\scripts\verify-player-spawn.js
```

Os saves originais são apenas a fonte das cópias. O teste não salva nem remove os arquivos. O verificador exige criação, seleção confirmada, família singleton, exportação e chamada do efeito. Com duas instâncias, exige também importação, nomes correspondentes e famílias/lotes distintos. O resultado fica em `verification.json` na pasta da sessão.

Logs: `TS3MultiplayerObservation.log` em cada perfil e `%TEMP%/TS3RingBridge-<PID>.log` para a ponte.

### Validação em execução — 30/10/2026

O teste individual criou e selecionou **Fred Wilburn**, com uma família de um membro, efeito de chegada e exportação confirmados.

O teste em dupla criou **Adrian Lindsay** no host e **Christian Serna** no convidado. Cada janela manteve um único retrato na família ativa após importar o outro jogador. Dentro de cada mundo, a família local ficou com ID 382 e a família remota com ID 383, em lotes distintos. Os pacotes importados foram comparados byte a byte com os exportados pelo outro jogador.

O verificador confirmou criação, seleção, um membro por família, exportação, importação e chamada de `repoTeleport` para ambos os Sims em ambas as instâncias. A conferência visual confirmou famílias ativas separadas. O efeito foi registrado pela chamada executada pelo mod; não foi gravado um vídeo da animação.

Evidência completa: [verification.json](artifacts/player-sessions/1793406887527-3687ce56-7797-48a9-a33c-01cc1dc0c510/verification.json). Saves originais preservados; o teste usou cópias `TS3MP-Test-1793406887527.sims3`.

Também passaram: sete testes do launcher, testes de relay/posse/replay e chat, self-test nativo da configuração/mailbox/logs, compilação C# x86 com as referências extraídas do jogo e checagem de whitespace.

## Limites

- Este fluxo não resolve a sincronização geral de construção, paredes ou pisos.
- A mesma aparência depende dos mesmos recursos de CAS disponíveis nos dois perfis.
- Famílias salvas anteriormente são reutilizadas; não é criado outro Sim a cada reabertura.
- Se os saves tiverem lotes ou famílias diferentes, a reserva de lotes pode divergir. O teste em dupla usa cópias da mesma origem.
