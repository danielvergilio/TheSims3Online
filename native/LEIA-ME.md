<!-- project-agility-rule -->
Regra permanente: agir com agilidade, evitar overengineering, reutilizar o existente e validar de forma focada; aprofundar com REA/Ghidra apenas quando necessário. Consulte AGENTS.md e NRAAS-CONSULTA.md na raiz do projeto.

# Sonda de rede nativa

Esta prova carrega uma biblioteca x86 no processo do The Sims 3 e faz um handshake TCP local. Ela não sincroniza o jogo, não recebe comandos de simulação e não oferece multiplayer ainda.

O teste real de 28/10/2026 carregou `TS3NetworkProbe.asi` no `TS3W.exe`, PID 4920, e registrou `HANDSHAKE_OK`. O Windows confirmou que o processo carregou tanto o `wininet.dll` da pasta do jogo como a sonda.

Para repetir o teste, feche o jogo primeiro e, na pasta do projeto, execute:

```powershell
node .\native\test_game.js
```

O script abre um servidor TCP apenas em `127.0.0.1:47633`, instala a sonda se ela não existir, inicia `TS3W.exe` e espera até 90 segundos. Não substitui uma sonda instalada com conteúdo diferente. O jogo permanece aberto. O log da DLL fica em `%TEMP%\TS3NetworkProbe.log`. A conexão é feita uma vez na inicialização; o servidor precisa estar aberto antes do jogo iniciar.

Para compilar novamente, execute `.\native\build.cmd`. Caso a nova compilação tenha hash diferente da cópia instalada, feche o jogo e remova somente a sonda antiga antes de repetir o teste; o script não sobrescreve essa cópia automaticamente.

Para testar sem abrir o jogo, use `node .\native\test.js` para carregar diretamente a biblioteca num processo de teste ou `node .\native\test_loader.js` para testar uma cópia isolada do loader existente. Para remover a sonda do jogo, feche o jogo e remova somente `Game\Bin\TS3NetworkProbe.asi`; não remova `wininet.dll` nem os outros arquivos.

O protocolo atual é uma troca de prova: `TS3NET/1 HELLO` e `TS3NET/1 WELCOME`, cada um terminado por quebra de linha. Não há autenticação, conexão externa, serialização de estado ou tratamento de reconexão; não usar este teste como servidor público.

## Observar candidato a contador do simulador

Com o jogo aberto, identifique seu PID com `Get-Process TS3W` e execute `node .\native\inspect_simulator.js PID`. O programa lê a memória de outro processo sem escrever nela, identifica o objeto e registra cinco amostras de um campo candidato a contador. Em Sunset Valley, o valor subiu em velocidade normal, permaneceu constante em pausa e voltou a subir na retomada. O observador não envia essas amostras pela rede, e a correspondência entre instâncias ainda não foi testada.

## Testar transmissão do contador

Com o jogo aberto, rode `node .\native\test_telemetry.js PID`. O teste inicia um servidor em `127.0.0.1:47634`, uma ponte Node e o observador externo de leitura; envia cinco amostras com sequência e recebe confirmação para cada uma. O valor de 64 bits é transportado como texto decimal para evitar perda de precisão em JavaScript. O processo auxiliar é encerrado depois do teste. Use `.\native\build_observer.cmd` para recompilar somente o observador, sem reconstruir a DLL carregada no jogo.

Esta demonstração envia dados por um **processo externo**, não pela DLL instalada. Ela é limitada ao próprio PC e não possui autenticação nem sincronização de mundos. Não exponha esse servidor à rede.

## Telemetria enviada pela DLL dentro do jogo

Execute `.\native\build_game_telemetry.cmd` e, com o jogo aberto, `node .\native\test_native_telemetry.js PID`. O teste confere o hash do executável no disco, inicia o receptor local, carrega a DLL no processo do jogo e pede que ela envie cinco amostras. A DLL verifica o caminho do processo e os bytes das funções investigadas antes de ler o contador; nenhuma função interna do jogo é chamada e nenhum dado do jogo é escrito. Cada mensagem recebe confirmação do servidor.

No teste em Sunset Valley, a DLL enviou `1201` cinco vezes com o jogo pausado e `1324, 1354, 1384, 1414, 1444` em velocidade normal. O módulo permanece carregado até fechar o jogo; evite repetir o teste desnecessariamente, pois cada carregamento acrescenta uma referência. A comparação do hash é feita no arquivo em disco, e não garante isoladamente a identidade da imagem já mapeada no processo. A leitura de 64 bits não garante atomicidade. O servidor atende somente loopback e não tem autenticação, reconexão ou sincronização de mundo.

## Experimento de reconexão

Execute `.\native\build_persistent.cmd` e `node .\native\test_reconnect.js PID`. O teste roda por aproximadamente 12 segundos: inicia o receptor em `127.0.0.1:47635`, injeta uma DLL experimental, encerra a primeira conexão após duas amostras e verifica se a DLL volta a conectar e enviar dados. A sequência reinicia a cada conexão; a amostra que estiver em trânsito na queda pode ser perdida. Há uma trava para impedir dois trabalhadores simultâneos na mesma DLL. O módulo carregado fica no processo até o jogo fechar, e execuções repetidas acrescentam referências.

Não é um serviço permanente: não retém amostras perdidas, não garante entrega exatamente uma vez e não autentica conexões. É limitado ao computador local e lê o mesmo candidato a tick; não sincroniza estado entre jogos.

## Ponte entre mod e DLL

`.\native\build_mod_bridge.cmd` compila uma DLL x86 com uma fila FIFO limitada de eventos; `node .\tools\test-mod-bridge.js` verifica a interface C# e o comportamento da fila. `node .\tools\build-probe.js` compila o mod de observação com chamadas à ponte. O mod acompanha seleção e interações já expostas pelo jogo e passa IDs à DLL sem executar operações de rede no callback.

O teste de interoperabilidade roda em processo auxiliar. Os valores de IDs e a semântica dos eventos precisam ser validados na partida e entre clientes antes de usá-los para sincronização.

Atualização: a ponte tem um consumidor TCP local de teste, verificado com eventos sintéticos por `node .\tools\test-mod-bridge-network.js`. O pacote do mod e a DLL foram instalados e o jogo reconheceu o pacote, mas o bootstrap ainda não foi confirmado e nenhum evento real chegou à DLL. A fila mantém o evento até o ACK; após uma queda pode haver duplicação. A conexão é local e o worker dura cinco segundos.
