const net = require('node:net');
const crypto = require('node:crypto');
const { TextDecoder } = require('node:util');
const eventLabels = new Map([[2, 'selecionou um Sim'], [0xffffffb0, 'iniciou uma interacao'], [0xfffffff4, 'enfileirou uma interacao'], [0xfffffff3, 'cancelou uma interacao'], [0xffffffe0, 'alterou um objeto'], [0xffffffe4, 'removeu um objeto'], [0xffffffe5, 'alterou paredes']]);

// The chat connection is independent of the simulation-event connection.
function createChatRelay({ host = '127.0.0.1', port = 47638, authenticate = null } = {}) {
  const clients = new Map();
  const names = new Set();
  const sessionNames = new Map();
  const selectedSims = new Map();
  const gameConnections = new Map();
  const gameSessions = new Map();
  const spawnAnnouncements = new Set();
  const playerLabels = new Map();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const frame = s => `LINE ${Buffer.from(s, 'utf8').toString('base64')}\n`;
  function broadcast(text) {
    if (clients.size === 0) return;
    const packet = frame(text);
    for (const peer of clients.values()) if (!peer.socket.destroyed) peer.socket.write(packet);
  }
  function publishPlayer(peer, recipient) {
    const sim = selectedSims.get(peer.pid);
    if (!sim) return;
    const previous = playerLabels.get(peer.pid);
    if (previous?.sim === sim && previous.name === peer.name) {
      if (recipient) recipient.write(previous.packet);
      return;
    }
    if (BigInt(sim) <= 0x5453335000000000n || BigInt(sim) > 0x5453335000000008n) return;
    const packet = `PLAYER ${sim} ${Buffer.from(peer.name, 'utf8').toString('base64')}\n`;
    if (recipient) recipient.write(packet);
    else {
      playerLabels.set(peer.pid, {sim, name: peer.name, packet});
      for (const client of clients.values()) if (!client.socket.destroyed) client.socket.write(packet);
    }
  }
  function newName() {
    let name;
    do { name = `Jogador-${crypto.randomInt(100000, 1000000)}`; } while (names.has(name));
    names.add(name); return name;
  }
  const server = net.createServer(socket => {
    socket.setEncoding('utf8');
    let buffer = '', peer = null;
    socket.on('error', () => {});
    socket.on('data', chunk => {
      buffer += chunk;
      if (buffer.length > 4096) return socket.destroy();
      while (buffer.includes('\n')) {
        const n = buffer.indexOf('\n'); const line = buffer.slice(0, n); buffer = buffer.slice(n + 1);
        if (!peer) {
          if (line === 'PING') { socket.end(`TS3-CHAT-RELAY/${authenticate ? 2 : 1}\n`); continue; }
          const match = (authenticate ? /^HELLO (\d{1,10})-(\d{1,20}) ([a-f0-9]{64})$/ : /^HELLO (\d{1,10})-(\d{1,20})$/).exec(line);
          if (!match || (clients.get(match[1]) && !clients.get(match[1]).socket.destroyed)) return socket.destroy();
          const session = `${match[1]}-${match[2]}`;
          const identity = authenticate ? authenticate(session, match[3]) : null;
          if (authenticate && !identity) return socket.destroy();
          if (!sessionNames.has(session)) sessionNames.set(session, identity ? identity.name : newName());
          peer = { pid: match[1], name: sessionNames.get(session), socket, ready: false };
          for (const other of clients.values()) socket.write(frame(`Sistema: ${other.name} ${other.ready ? 'esta pronto' : 'esta carregando'}.`));
          clients.set(peer.pid, peer);
          socket.write(`WELCOME ${peer.name}\n`);
          broadcast(`Sistema: ${peer.name} entrou e esta carregando.`);
          if (gameConnections.get(peer.pid)) socket.write(frame('Sistema: ponte de sincronizacao do jogo conectada.'));
          for (const known of clients.values()) publishPlayer(known, socket);
          publishPlayer(peer);
        } else if (line.startsWith('SAY ')) {
          const encoded = line.slice(4);
          if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)) return socket.destroy();
          const bytes = Buffer.from(encoded, 'base64');
          if (bytes.length === 0 || bytes.length > 512) return socket.destroy();
          let message;
          try { message = decoder.decode(bytes); } catch { return socket.destroy(); }
          message = message.replace(/[\x00-\x1f\x7f]/g, ' ').trim();
          if (message) {
            broadcast(`${peer.name}: ${message}`);
            const sim = selectedSims.get(peer.pid);
            if (sim && sim !== '0') {
              const bubble = `BUBBLE ${sim} ${Buffer.from(message, 'utf8').toString('base64')}\n`;
              for (const recipient of clients.values()) if (!recipient.socket.destroyed) recipient.socket.write(bubble);
            } else socket.write(frame('Sistema: selecione um Sim para exibir a mensagem sobre ele.'));
          }
        } else return socket.destroy();
      }
    });
    socket.on('close', () => {
      if (!peer || clients.get(peer.pid) !== peer) return;
      clients.delete(peer.pid);
      broadcast(`Sistema: ${peer.name} saiu.`);
    });
  });
  function observeEvent(event) {
    const pid = event.source.split('-')[0];
    const type = event.eventType;
    if ((type >= 0xffffffa0 && type <= 0xffffffac) || (type >= 0xffffffb1 && type <= 0xffffffb3) || (type >= 0xffffffc0 && type <= 0xffffffc8)) return;
    if ((type === 2 || type === 0xfffffff0 || type === 0xffffffde || type === 0xffffffd0) && event.sim !== '0') selectedSims.set(pid, event.sim);
    const peer = clients.get(pid);
    if (!peer) return;
    publishPlayer(peer);
    if (type === 0xffffffd0) {
      peer.ready = true;
      const announcement = `${event.source}:${event.sim}`;
      if (!spawnAnnouncements.has(announcement)) {
        spawnAnnouncements.add(announcement);
        broadcast(`Sistema: ${peer.name} apareceu no mundo.`);
      }
      return;
    }
    if (!peer.ready && (type === 0xfffffff2 || type === 0xffffffde || (type === 0xffffffe6 && event.sim === '5'))) {
      peer.ready = true; broadcast(`Sistema: ${peer.name} carregou o mundo e esta pronto.`);
    }
    const label = eventLabels.get(type);
    if (label) broadcast(`Sistema: ${peer.name} ${label}.`);
    else if (type < 0xffffffe0 && type !== 0xffffffde) broadcast(`Sistema: ${peer.name}: evento do jogo #${type}.`);
  }
  function observeConnection(session, connected) {
    const pid = session.split('-')[0];
    if (connected && gameSessions.get(pid) !== session) { gameSessions.set(pid, session); selectedSims.delete(pid); }
    gameConnections.set(pid, connected);
    const peer = clients.get(pid);
    if (peer) broadcast(connected ? `Sistema: ponte de jogo de ${peer.name} conectada.` : `Sistema: ${peer.name} foi desconectado/saiu.`);
    if (!connected) {
      const sim = selectedSims.get(pid);
      if (sim) for (const client of clients.values()) if (!client.socket.destroyed) client.socket.write(`REMOVE ${sim}\n`);
      selectedSims.delete(pid); playerLabels.delete(pid);
    }
  }
  function notifyPlayer(playerId, text) {
    const peer = clients.get(String(playerId));
    if (peer && !peer.socket.destroyed) peer.socket.write(frame(text));
  }
  return { server, clients, observeEvent, observeConnection, notifyPlayer, listen: () => new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, host, () => { server.off('error', reject); resolve(server.address()); }); }) };
}
module.exports = { createChatRelay };
