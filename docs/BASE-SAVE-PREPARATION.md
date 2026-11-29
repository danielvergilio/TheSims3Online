# Preparar um save base sem NPCs

Use o Steam TS3W suportado, com o jogo fechado. Este fluxo cria um perfil temporário de Documentos e abre **Novo Jogo** pelo menu normal. O bridge filtra as expansões só nesse processo; o mod confirma `nativeProductFlags=1` antes de limpar. Telas de carregamento ainda podem mostrar arte de expansões instaladas, portanto use o log para confirmar o conteúdo realmente ativo.

```powershell
.\native\build_ring_bridge.cmd test
node .\tools\build-player-spawn-package.js --output artifacts/baseline-preparation.package
node .\tools\prepare-base-save.js
```

No jogo, escolha Sunset Valley, entre com uma família provisória e aguarde a notificação **Limpeza concluída**. A rotina existente em `probe/DeadWorld.cs` remove as demais descrições e Sims, interrompe serviços e geradores de NPCs e mantém as famílias técnicas vazias necessárias ao motor. Use **Salvar** com um nome novo no perfil temporário e feche o jogo normalmente. O iniciador conserva esse perfil e restaura o bridge que estava instalado antes do teste. Nenhum save dos Documentos pessoais é modificado.

Depois da saída, o iniciador mostra o caminho do perfil. Confira que o log contém `nativeProductFlags=1`, `baseline preparation cleanup complete` e um último `dead-world sweep` com `invariant=True`. Para copiar o save verificado e configurar `server.worldDirectory`:

```powershell
node .\scripts\adopt-prepared-base.js "<perfil>\Documents\Electronic Arts\The Sims 3" "<nome>.sims3"
node .\tools\verify-network-baseline.js
```

O script de adoção recusa um log sem limpeza completa, um save sem `Meta.data` ou `.nhd`, arquivos especiais e uma base de destino já existente. Confere por SHA-256 cada arquivo copiado. A cópia fica em `artifacts/baselines/`, fora do Git.

## Resultado local de 29/11/2026

O novo Sunset Valley carregou com `nativeProductFlags=1`. A limpeza tirou 64 Sims ativos e 106 descrições, interrompeu 15 serviços e terminou com 3 Sims na única família provisória, zero Sims/famílias não autorizados e `invariant=True`. O save resultante está em `artifacts/baselines/Sunset Valley.sims3`; `multiplayer.config.json` local aponta para ele. O teste de distribuição enviou seus 5 arquivos, 17.290.872 bytes por cliente, a duas cópias separadas.

A família provisória é removida pelo sweep normal quando os jogadores entram. Este procedimento reduz a limpeza inicial; não mede FPS e não substitui a checagem contínua contra novos NPCs. Na conclusão desta etapa de preparo ainda não havia teste de carregamento; depois, o save configurado carregou no teste `/2` com duas instâncias no mesmo PC, descrito em [DIRECT-LINK-TEST.md](DIRECT-LINK-TEST.md).
