# Pacote compilado do mod

`TS3MultiplayerObservation-v35.package` foi compilado do código nesta preparação, **sem** o asset NoIntroMaxis. Seu hash e tamanho constam em `manifest.json`. O pacote contém o mod C#; não contém o jogo completo, save baseline, bridge ASI, overlay ou S3MM. Um clone com este package sozinho não inicia o multiplayer. Este build não foi testado em jogo real nesta rodada.

O [guia de build e início](../SETUP-E-BUILD.md) ensina a gerar o package a partir do código com uma instalação própria do jogo e iniciar duas instâncias. Para reproduzir este candidato, use `node .\tools\build-player-spawn-package.js --without-nointro`.
