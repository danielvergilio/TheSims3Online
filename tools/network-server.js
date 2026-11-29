const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {createRelay, PlayerSimBase, PlayerSpawnAnnouncement} = require('./event-relay');
const {createChatRelay} = require('./chat-relay');
const {sha256, httpError, safeRelative, containedPath, wireTokens, createArtifactStore, worldManifest} = require('./network-artifact-store');
const {deriveClaims, readClaimSidecar} = require('./server-wire-claims');
const {ActionCoordinator} = require('./server-action-coordinator');
const {WorldClock} = require('./server-world-clock');
const {canonicalPlayerName} = require('./player-name');

const PROTOCOL = 'TS3-MULTIPLAYER/2';
const F = {DRAIN: 0xffffffc0, CLOCK: 0xffffffc1, CLOCK_REF: 0xffffffc2, REJOIN: 0xffffffc3, FINAL: 0xffffffc4,
  STATE: 0xffffffc5, REPAIR: 0xffffffc6, CHECKPOINT: 0xffffffc7, READY: 0xffffffc8, COMMAND: 0xffffffb0, LIFECYCLE: 0xffffffb1};
const uint = value => {
  value = String(value);
  if (!/^\d{1,20}$/.test(value) || BigInt(value) > 0xffffffffffffffffn) throw httpError(422, 'invalid-unsigned-value');
  return value;
};
const wire = values => values.map(value => {value = String(value); return `${value.length}:${value}`;}).join('');
function compatible(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw httpError(400, 'compatibility-required');
  const result = {};
  for (const key of Object.keys(value).sort()) {
    if (!/^[a-z][a-z0-9_-]{0,31}$/i.test(key) || typeof value[key] !== 'string' || !value[key] || value[key].length > 128) throw httpError(400, 'invalid-compatibility');
    result[key] = value[key];
  }
  for (const key of ['game', 'mod', 'bridge', 'overlay', 'content']) if (!result[key]) throw httpError(400, `compatibility-${key}-required`);
  return result;
}
function sameCompatibility(left, right) {return JSON.stringify(compatible(left)) === JSON.stringify(compatible(right));}
function decodeFloat(value) {const b = Buffer.allocUnsafe(4); b.writeUInt32LE(Number(BigInt(value) & 0xffffffffn)); return b.readFloatLE();}
function encodeFloat(value) {const b = Buffer.allocUnsafe(4); b.writeFloatLE(value); return BigInt(b.readUInt32LE());}
function finite(value) {const number = Number(value); if (!Number.isFinite(number) || Math.abs(number) >= 65536) throw httpError(422, 'invalid-state-coordinate'); return number;}
function distance(a, b) {return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;}
function atomicJson(file, value) {
  const temporary = `${file}.tmp-${crypto.randomUUID()}`;
  try {fs.writeFileSync(temporary, JSON.stringify(value), {flag: 'wx'}); fs.renameSync(temporary, file);}
  finally {if (fs.existsSync(temporary)) fs.unlinkSync(temporary);}
}

function createNetworkServer({host = '127.0.0.1', httpPort = 47649, eventPort = 47647, chatPort = 47648,
  worldDirectory, storageDirectory = path.resolve(__dirname, '../artifacts/network-server'), compatibility = null,
  strictPackages = false, onLog = () => {}} = {}) {
  if (!worldDirectory) throw Error('worldDirectory is required.');
  const world = worldManifest(worldDirectory), expected = compatibility ? compatible(compatibility) : null;
  storageDirectory = path.resolve(storageDirectory); fs.mkdirSync(storageDirectory, {recursive: true});
  const stateFile = path.join(storageDirectory, 'active-room.json');
  const credentials = new Map(), sessions = new Map();
  let room = null, incompatiblePersistedRoom = false, nextPlayerId = 100000 + crypto.randomInt(100000000), addresses = null, coordinator, relay, closed = false, lastClockPersist = 0;
  function makeRoom(roomId, clientCompatibility, restored) {
    const sessionId = restored?.sessionId || crypto.randomUUID();
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(sessionId)) throw Error('Invalid persisted room identity.');
    const folder = path.join(storageDirectory, sessionId); fs.mkdirSync(folder, {recursive: true});
    const result = {roomId, sessionId, players: [], compatibility: expected || clientCompatibility,
      saveName: `TS3MP-${sessionId}.sims3`, store: createArtifactStore(path.join(folder, 'artifacts'), {strictPackages}),
      order: restored?.order || 0, repairSequence: restored?.repairSequence || 0, latestAction: new Map(), admitted: new Map(),
      relationships: new Map(restored?.relationships || []), funds: new Map(restored?.funds || []), clock: new WorldClock({snapshot: restored?.clock}),
      journal: path.join(folder, 'commits.jsonl')};
    if (restored) for (const data of restored.players) {
      if (![1, 2].includes(data.slot) || !Number.isSafeInteger(data.incarnation) || data.incarnation < 1 || !/^[a-f0-9]{64}$/.test(data.resumeHash)) throw Error('Invalid persisted player.');
      result.players.push({...data, room: result, roomId, connected: false, retired: true, ready: false, token: null, session: null, joinedAt: 0, stateParts: null});
      nextPlayerId = Math.max(nextPlayerId, Number(data.playerId));
      if (data.checkpoint) for (const key of [data.checkpoint.familyKey, data.checkpoint.inventory.manifestKey, data.checkpoint.inventory.packageKey]) result.store.read(key);
    }
    return result;
  }
  function persist() {
    if (!room) return;
    atomicJson(stateFile, {version: 2, roomId: room.roomId, sessionId: room.sessionId, compatibility: room.compatibility,
      worldManifestHash: world.sha256, order: room.order, repairSequence: room.repairSequence, clock: room.clock.snapshot(),
      relationships: [...room.relationships], funds: [...room.funds], players: room.players.map(player => ({
        slot: player.slot, playerId: player.playerId, sim: player.sim, name: player.name, incarnation: player.incarnation,
        resumeHash: player.resumeHash, everSpawned: Boolean(player.everSpawned), checkpoint: player.checkpoint || null, inventory: player.inventory || null,
        canonicalState: player.canonicalState || null,
      }))});
  }
  if (fs.existsSync(stateFile)) {
    const saved = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    let matches = false;
    try {matches = saved.version === 2 && saved.worldManifestHash === world.sha256 && (!expected || sameCompatibility(saved.compatibility, expected));}
    catch { /* An invalid compatibility record must never become a fresh room. */ }
    if (matches) room = makeRoom(saved.roomId, saved.compatibility, saved);
    else incompatiblePersistedRoom = true;
  }
  function journal(value) {if (room) fs.appendFileSync(room.journal, JSON.stringify({...value, order: ++room.order}) + '\n');}
  function liveSessions() {return [...relay.peers].filter(([, peer]) => peer.socket && !peer.socket.destroyed).map(([session]) => session);}
  function playerForSim(sim) {return room?.players.find(player => player.sim === String(sim));}
  function freshRevision(event, player) {return (BigInt(event.actor) >> 32n) === BigInt(player.incarnation);}
  function control(type, sim, actor, target, options) {return relay.emitControl(type, sim, actor, target, options);}
  function rejectAction(event, reason) {
    const key = `${event.sim}:${event.actor}`;
    const state = relay.actionStates.get(key) || {source: event.source}; state.terminal = 3; relay.actionStates.set(key, state);
    control(F.LIFECYCLE, event.sim, event.actor, 3);
    const author = sessions.get(event.source);
    if (author) chat.notifyPlayer(author.playerId, reason.includes('recovery') ?
      'Sistema: a sala esta recuperando um jogador. Aguarde para iniciar a acao.' :
      'Sistema: o servidor nao liberou esta acao. Aguarde a acao atual terminar e tente novamente.');
    journal({type: 'action-rejected', sim: event.sim, command: event.actor, reason});
  }
  function finalizeAction(event) {
    control(F.FINAL, event.sim, event.actor, ++room.order);
    const state = relay.actionStates.get(`${event.sim}:${event.actor}`); if (state) state.finalized = true;
  }
  function stopLiveActionsForJoin() {
    for (const waiting of [...coordinator.pending.values()]) coordinator.finishPending(waiting.event, 'recovery-barrier');
    for (const action of coordinator.actions.values()) if (!action.finalized) {
      action.stopped = true; action.stoppedAt ||= Date.now(); rejectAction(action.event, 'recovery-barrier');
    }
  }
  function commitAction(event, action) {
    const key = `${event.sim}:${event.actor}`, player = playerForSim(event.sim);
    if (!player || player.session !== event.source || player.retired || !player.ready) {rejectAction(event, 'source-no-longer-ready'); return;}
    if (!room.admitted.has(key)) {
      const order = ++room.order;
      room.admitted.set(key, {order, sim: event.sim, command: event.actor, checksum: event.target}); room.latestAction.set(event.sim, order);
      fs.appendFileSync(room.journal, JSON.stringify({type: 'action-admitted', order, sim: event.sim, command: event.actor, checksum: event.target}) + '\n');
    }
    relay.actionStates.set(key, {source: event.source, terminal: 0});
    if (action) relay.deliver(event, [...action.expected]);
  }
  function configureCoordinator() {
    coordinator = new ActionCoordinator({reject: rejectAction, finalize: finalizeAction, grant: commitAction});
  }
  function authenticate(session, token) {
    const player = sessions.get(session);
    if (player && !player.connected && Date.now() - player.joinedAt > 15 * 60 * 1000) player.retired = true;
    if (!player || player.retired || typeof token !== 'string' || token.length !== player.token.length) return null;
    return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(player.token)) ? player : null;
  }
  function authenticateHttp(req, roomId) {
    const match = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || ''), player = match ? credentials.get(match[1]) : null;
    if (!room || room.roomId !== roomId || !player || player.room !== room || player.retired) throw httpError(401, 'authentication-required');
    return player;
  }
  function artifact(key, checksum) {
    const entry = room.store.get(key);
    if (!entry) throw httpError(422, 'required-artifact-missing');
    if (checksum !== undefined && entry.checksum !== checksum) throw httpError(422, 'artifact-checksum-mismatch');
    return room.store.read(key);
  }
  function currentState(player, event) {
    const sequence = Number(BigInt(event.target) >> 32n), part = event.eventType - 0xffffffa0;
    if (!sequence) throw httpError(422, 'invalid-state-sequence');
    let state = player.stateParts;
    if (!state || sequence > state.sequence) state = player.stateParts = {sequence, packets: []};
    if (sequence !== state.sequence) return;
    state.packets[part] = {actor: event.actor, target: event.target};
    if (![0, 1, 2].every(index => state.packets[index])) return;
    const [position, forward, outfit] = state.packets;
    const p = {x: finite(decodeFloat(position.actor)), y: finite(decodeFloat(BigInt(position.actor) >> 32n)), z: finite(decodeFloat(position.target))};
    const f = {x: finite(decodeFloat(forward.actor)), y: finite(decodeFloat(forward.target)), z: finite(decodeFloat(BigInt(forward.actor) >> 32n))};
    const low = Number(BigInt(outfit.target) & 0xffffffffn), categoryCode = low >>> 16;
    if (categoryCode > 19 || f.x ** 2 + f.y ** 2 + f.z ** 2 < 0.25 || f.x ** 2 + f.y ** 2 + f.z ** 2 > 2.25) throw httpError(422, 'invalid-complete-state');
    player.canonicalState = {sequence, position: p, forward: f, outfit: {category: 1 << categoryCode, index: low & 0xffff},
      positionPacket: position, forwardPacket: forward, outfitPacket: outfit};
  }
  function relationshipReport(event, identity) {
    const {bytes} = artifact(`actions/relationship-${identity.slot}-${event.actor}.wire`, event.target), tokens = wireTokens(bytes.toString('utf8'));
    if (tokens[0] !== 'TS3RS1' || tokens[3] !== event.actor) throw httpError(422, 'relationship-identity-mismatch');
    const a = BigInt(uint(tokens[1])), b = BigInt(uint(tokens[2]));
    if (a <= PlayerSimBase || b <= PlayerSimBase || a > PlayerSimBase + 2n || b > PlayerSimBase + 2n || a === b || ![a.toString(), b.toString()].includes(event.sim)) throw httpError(422, 'relationship-pair-invalid');
    const candidates = room.players.filter(player => !player.retired && [a.toString(), b.toString()].includes(player.sim));
    const pair = [a, b].sort((left, right) => left < right ? -1 : 1).join(':');
    candidates.sort((left, right) => (room.latestAction.get(right.sim) || 0) - (room.latestAction.get(left.sim) || 0) || sha256(`${room.sessionId}:${pair}:${left.playerId}`).localeCompare(sha256(`${room.sessionId}:${pair}:${right.playerId}`)));
    return {route: candidates[0] === identity, echo: true, relationshipPair: pair};
  }
  function checkpointReport(event, player) {
    const {bytes} = artifact(`checkpoints/${event.sim}-${event.actor}.wire`, event.target), values = wireTokens(bytes.toString('utf8'));
    if (![18, 19].includes(values.length) || values[0] !== 'TS3CHECK1' || values[1] !== event.sim || values[2] !== String(player.incarnation) || values[3] !== event.actor)
      throw httpError(422, 'checkpoint-identity-mismatch');
    const [, , , revision, familyKey, inventoryGeneration, inventoryManifestKey, inventoryPackageKey, funds, px, py, pz, fx, fy, fz, category, index, logicalInventoryDigest] = values;
    if (coordinator.busy(player.sim)) return {route: false, checkpointBusy: true};
    if (familyKey !== `checkpoints/${player.sim}-${revision}.package`) throw httpError(422, 'checkpoint-family-key');
    artifact(familyKey); artifact(inventoryManifestKey); artifact(inventoryPackageKey);
    if (!player.inventory || player.inventory.actor !== inventoryGeneration || inventoryManifestKey !== `inventory/${player.sim}-${inventoryGeneration}.wire` || inventoryPackageKey !== `inventory/${player.sim}-${inventoryGeneration}.package`)
      return {route: false, checkpointStale: true};
    const money = Number(uint(funds)), outfitCategory = Number(uint(category)), outfitIndex = Number(uint(index));
    if (money > 99999999 || !Number.isSafeInteger(outfitCategory) || outfitCategory < 1 || outfitCategory > 0x80000 || (outfitCategory & (outfitCategory - 1)) || outfitIndex > 65535 || !/^\d{1,20}$/.test(logicalInventoryDigest)) throw httpError(422, 'invalid-checkpoint-state');
    const position = {x: finite(px), y: finite(py), z: finite(pz)}, forward = {x: finite(fx), y: finite(fy), z: finite(fz)};
    const lot = values.length === 19 ? uint(values[18]) : player.canonicalState?.outfitPacket.actor;
    if (!lot || lot === '0') return {route: false, checkpointStale: true};
    const length = forward.x ** 2 + forward.y ** 2 + forward.z ** 2; if (length < 0.25 || length > 2.25) throw httpError(422, 'invalid-checkpoint-forward');
    const old = player.checkpoint;
    if (old && BigInt(old.revision) > BigInt(revision)) return {route: false, checkpointStale: true};
    if (old?.revision === revision && old.checksum !== event.target) throw httpError(422, 'checkpoint-revision-conflict');
    return {route: true, echo: true, checkpoint: {revision, incarnation: player.incarnation, checksum: event.target, familyKey,
      inventory: {generation: inventoryGeneration, manifestKey: inventoryManifestKey, packageKey: inventoryPackageKey},
      funds: money, position, forward, lot, outfit: {category: outfitCategory, index: outfitIndex}, logicalInventoryDigest}};
  }
  function packetsFromCheckpoint(checkpoint) {
    const sequence = 1n;
    const positionPacket = {actor: String(encodeFloat(checkpoint.position.x) | encodeFloat(checkpoint.position.y) << 32n), target: String(encodeFloat(checkpoint.position.z) | sequence << 32n)};
    const forwardPacket = {actor: String(encodeFloat(checkpoint.forward.x) | encodeFloat(checkpoint.forward.z) << 32n), target: String(encodeFloat(checkpoint.forward.y) | sequence << 32n)};
    let categoryCode = 0, value = checkpoint.outfit.category; while ((value >>>= 1)) ++categoryCode;
    const outfitPacket = {actor: checkpoint.lot || '0', target: String((sequence << 32n) | BigInt(categoryCode << 16 | checkpoint.outfit.index))};
    return {positionPacket, forwardPacket, outfitPacket};
  }
  function recoveryCheckpoint(player) {
    if (!player.checkpoint) return null;
    const checkpoint = structuredClone(player.checkpoint);
    // Newer scalar/transform state may be combined only while inventory still
    // refers to the exact confirmed checkpoint generation.
    if (player.inventory?.actor === checkpoint.inventory.generation) {
      if (player.canonicalState) Object.assign(checkpoint, player.canonicalState);
      const funds = room.funds.get(player.sim); if (funds) checkpoint.funds = Number(funds.target);
    }
    return {...checkpoint, ...packetsFromCheckpoint(checkpoint), ...(player.canonicalState && player.inventory?.actor === checkpoint.inventory.generation ? {
      positionPacket: player.canonicalState.positionPacket, forwardPacket: player.canonicalState.forwardPacket, outfitPacket: player.canonicalState.outfitPacket,
    } : {})};
  }
  function recoveryView(player) {
    return {sessionId: room.sessionId, incarnation: player.incarnation, restoring: player.restoring, checkpoint: player.restoreCheckpoint || recoveryCheckpoint(player),
      players: room.players.map(peer => ({slot: peer.slot, incarnation: peer.incarnation, connected: !peer.retired, checkpoint: recoveryCheckpoint(peer)})),
      relationships: [...room.relationships.values()].map(value => value.event), clock: room.clock.snapshot()};
  }
  function divergenceReport(event, player) {
    const tokens = wireTokens(artifact(`state/${event.sim}-${event.actor}.wire`, event.target).bytes.toString('utf8'));
    if (tokens.length !== 14 || tokens[0] !== 'TS3STATE1' || tokens[1] !== player.sim || tokens[2] !== event.actor) throw httpError(422, 'invalid-divergence-report');
    const [, , , observed, generation, sequence, funds, px, py, pz, category, index, digest, idle] = tokens;
    const target = playerForSim(observed), canonical = target?.canonicalState;
    if (!target || target.retired || idle !== '1' || coordinator.busy(observed) || !canonical || !target.inventory || target.inventory.actor !== generation || String(canonical.sequence) !== sequence) return null;
    const checkpoint = target.checkpoint, canonicalDigest = checkpoint?.inventory.generation === generation ? checkpoint.logicalInventoryDigest : '';
    const position = {x: finite(px), y: finite(py), z: finite(pz)}, money = room.funds.get(observed)?.target;
    const different = distance(position, canonical.position) > 0.0625 || Number(category) !== canonical.outfit.category || Number(index) !== canonical.outfit.index ||
      (money !== undefined && funds !== money) || (canonicalDigest && digest !== canonicalDigest);
    if (!different) return null;
    const repairSequence = String(++room.repairSequence), manifestKey = `inventory/${observed}-${generation}.wire`, packageKey = `inventory/${observed}-${generation}.package`;
    artifact(manifestKey); artifact(packageKey);
    const payload = wire(['TS3REPAIR1', observed, repairSequence, generation, manifestKey, packageKey, money ?? funds,
      canonical.positionPacket.actor, canonical.positionPacket.target, canonical.forwardPacket.actor, canonical.forwardPacket.target,
      canonical.outfitPacket.actor, canonical.outfitPacket.target, canonicalDigest || digest]);
    const saved = room.store.putServer(`control/repair-${observed}-${repairSequence}.wire`, Buffer.from(payload));
    return {sim: observed, sequence: repairSequence, checksum: saved.checksum};
  }
  const authority = {
    version: 10, authenticate,
    replay(session) {
      if (!room) return [];
      const controls = room.players.filter(player => !player.retired).map(player => control(F.REJOIN, player.sim, player.incarnation, player.checkpoint?.revision || '0', {sessions: []}));
      return [...controls, ...[...room.relationships.values()].sort((a, b) => a.order - b.order).map(item => item.event)];
    },
    validateEvent({event, identity, actionStates}) {
      if (!room || !identity || identity.room !== room || identity.retired || identity.session !== event.source || sessions.get(event.source) !== identity) return {error: 'room-not-active'};
      const kind = event.eventType, own = event.sim === identity.sim;
      if ([F.CLOCK, F.STATE, F.CHECKPOINT, F.READY].includes(kind) && !own) return {error: 'assigned-sim-mismatch'};
      if ([F.COMMAND, 0xffffffa3, 0xffffffa6, 0xffffffac, 0xffffffb2, 0xffffffb3, F.STATE, F.CHECKPOINT].includes(kind) && !freshRevision(event, identity)) return {error: 'stale-player-incarnation'};
      try {
        if (kind === F.CLOCK) return {route: false, clock: room.clock.probe(identity.playerId, event.target)};
        if (kind === F.READY) {
          if (event.actor !== String(identity.incarnation) || (identity.restoring && event.target !== identity.restoreCheckpoint?.revision)) return {error: 'recovery-ready-mismatch'};
          return {route: true, echo: true, ready: true};
        }
        if (kind === F.DRAIN) {
          if (Number(BigInt(event.target) >> 32n) !== identity.slot || Number(BigInt(event.target) & 0xffffffffn) !== 1) return {error: 'invalid-drain-reporter'};
          return {route: false, drained: true};
        }
        if (kind === F.STATE) return {route: false, repair: divergenceReport(event, identity)};
        if (kind === F.CHECKPOINT) return checkpointReport(event, identity);
        if (kind === PlayerSpawnAnnouncement) {artifact(`player-${identity.slot}-${identity.incarnation}.package`); return {};}
        if (kind === F.COMMAND) {
          if (actionStates.get(`${event.sim}:${event.actor}`)?.finalized) return {route: false};
          if (!identity.ready || room.players.some(peer => !peer.retired && !peer.ready)) return {route: false, rejectAction: 'recovery-not-ready'};
          const payload = artifact(`actions/${event.sim}-${event.actor}.wire`, event.target).bytes.toString('utf8');
          const claims = readClaimSidecar(artifact(`actions/${event.sim}-${event.actor}.claims`).bytes.toString('utf8'), event.sim, event.actor, event.target, deriveClaims(payload, event.sim));
          const result = coordinator.propose(event, claims, liveSessions());
          return result.granted ? {route: true, echo: true, command: true, action: result.action || result.existing} : {route: false, deferred: result.deferred, rejectAction: result.reason};
        }
        if (kind === 0xffffffa3) {artifact(`inventory/${event.sim}-${event.actor}.wire`, event.target); artifact(`inventory/${event.sim}-${event.actor}.package`); return {inventory: true};}
        if (kind === 0xffffffa6) {artifact(`actions/${event.sim}-${event.actor}.travel`, event.target); return {};}
        if (kind === 0xffffffac) {artifact(`events/${event.sim}-${event.actor}.wire`, event.target); return {route: false};}
        if (kind >= 0xffffffa9 && kind <= 0xffffffab) return {error: 'legacy-rng-tape-not-supported'};
        if (kind === 0xffffffb2) {if (BigInt(event.target) > 99999999n) return {error: 'invalid-funds-state'}; return {echo: true, funds: true};}
        if (kind === 0xffffffb3) return relationshipReport(event, identity);
        if (kind === F.LIFECYCLE && !actionStates.has(`${event.sim}:${event.actor}`) && !coordinator.pending.has(`${event.sim}:${event.actor}`)) return {error: 'lifecycle-before-server-admission'};
        return {};
      } catch (error) {return {error: error.status ? error.message : 'authority-validation-error'};}
    },
    accepted(event, decision, routed, recipients) {
      const identity = sessions.get(event.source);
      if (decision.clock?.calibrated) control(F.CLOCK_REF, identity.sim, event.actor, decision.clock.ticks, {sessions: [event.source]});
      if (decision.clock && Date.now() - lastClockPersist > 5000) {lastClockPersist = Date.now(); persist();}
      if (decision.ready) {identity.ready = true; identity.restoring = false; persist();}
      if (decision.command) commitAction(event);
      if (decision.deferred) relay.actionStates.set(`${event.sim}:${event.actor}`, {source: event.source, terminal: 0, deferred: true});
      if (decision.rejectAction) {rejectAction(event, decision.rejectAction); finalizeAction(event);}
      if (decision.drained) coordinator.drained(event, event.source);
      if (decision.repair) {
        control(F.REPAIR, decision.repair.sim, decision.repair.sequence, decision.repair.checksum, {sessions: [event.source]});
        journal({type: 'state-repair', reporter: identity.playerId, sim: decision.repair.sim, revision: decision.repair.sequence});
      }
      if (decision.inventory) identity.inventory = event;
      if (event.eventType >= 0xffffffa0 && event.eventType <= 0xffffffa2) currentState(identity, event);
      if (decision.checkpoint) {identity.checkpoint = decision.checkpoint; journal({type: 'checkpoint-confirmed', sim: identity.sim, revision: decision.checkpoint.revision}); persist();}
      if (decision.checkpointBusy || decision.checkpointStale) control(F.CHECKPOINT, event.sim, event.actor, 0, {sessions: [event.source]});
      if (routed && decision.relationshipPair) room.relationships.set(decision.relationshipPair, {event, order: ++room.order});
      if (routed && decision.funds) room.funds.set(event.sim, event);
      if (event.eventType === F.LIFECYCLE) coordinator.lifecycle(event);
      if (routed && (decision.relationshipPair || decision.funds || event.eventType === F.LIFECYCLE)) {
        journal({type: 'state-committed', event}); if (decision.relationshipPair || decision.funds) persist();
      }
    },
  };
  const chat = createChatRelay({host, port: chatPort, authenticate});
  relay = createRelay({host, port: eventPort, authoritativePositions: true, authority,
    onReject: diagnostic => onLog({type: 'relay-rejected', reason: diagnostic.reason, session: diagnostic.session}),
    onEvent(event) {chat.observeEvent(event);},
    onConnection(session, connected, identity) {
      onLog({type: 'relay-connection', session, connected, slot: identity?.slot || null});
      if (identity && identity.session === session) {
        identity.connected = connected;
        if (!connected) {identity.retired = true; identity.ready = false; if (!closed) coordinator.depart(session, identity.sim);}
        room.clock.setActive(room.players.some(player => player.connected)); if (!closed) persist();
      }
      chat.observeConnection(session, connected);
    }});
  configureCoordinator();
  const maintenance = setInterval(() => {
    coordinator.flush();
    for (const action of coordinator.actions.values()) if (!action.finalized && action.stoppedAt && Date.now() - action.stoppedAt > 30000)
      for (const session of action.expected) if (!action.receipts.has(session)) relay.peers.get(session)?.socket?.destroy();
  }, 500); maintenance.unref();
  function sendJson(res, status, data) {const bytes = Buffer.from(JSON.stringify(data)); res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Content-Length': bytes.length, 'Cache-Control': 'no-store'}); res.end(bytes);}
  async function readBody(req, maximum) {
    const length = Number(req.headers['content-length']);
    if (req.headers['content-length'] !== undefined && (!Number.isSafeInteger(length) || length < 0 || length > maximum)) throw httpError(413, 'request-size-limit');
    const chunks = []; let size = 0; for await (const chunk of req) {size += chunk.length; if (size > maximum) throw httpError(413, 'request-size-limit'); chunks.push(chunk);} return Buffer.concat(chunks);
  }
  function sendBytes(res, bytes, hash) {res.writeHead(200, {'Content-Type': 'application/octet-stream', 'Content-Length': bytes.length, 'X-Content-SHA256': hash, 'Cache-Control': 'no-store'}); res.end(bytes);}
  function resultFor(player, resumeKey) {
    return {protocol: PROTOCOL, roomId: room.roomId, sessionId: room.sessionId, playerId: player.playerId, slot: player.slot,
      incarnation: player.incarnation, token: player.token, resumeKey, connectionNonce: player.connectionNonce,
      name: player.name, eventPort: addresses?.event.port || eventPort, chatPort: addresses?.chat.port || chatPort,
      saveName: room.saveName, worldManifestHash: world.sha256, compatibility: room.compatibility, ...recoveryView(player)};
  }
  const api = http.createServer(async (req, res) => {
    try {
      const rawPath = (req.url || '').split('?')[0];
      if (req.method === 'GET' && rawPath === '/status') return sendJson(res, 200, {protocol: PROTOCOL, eventPort: addresses?.event.port || eventPort,
        chatPort: addresses?.chat.port || chatPort, worldManifestHash: world.sha256, maxPlayers: 2, authority: 'server-clock-claims-checkpoints'});
      const match = /^\/rooms\/([a-zA-Z0-9_-]{1,64})\/(.+)$/.exec(rawPath); if (!match) throw httpError(404, 'endpoint-not-found');
      const roomId = match[1], operation = match[2];
      if (req.method === 'POST' && operation === 'join') {
        let data; try {data = JSON.parse((await readBody(req, 8192)).toString('utf8'));} catch (error) {if (error.status) throw error; throw httpError(400, 'invalid-join-json');}
        // Validate the mode before archiving/resetting any confirmed room.
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw httpError(400, 'invalid-join-json');
        if (data.fresh !== undefined && typeof data.fresh !== 'boolean') throw httpError(400, 'invalid-fresh-mode');
        if (data.resumeKey !== undefined && typeof data.resumeKey !== 'string') throw httpError(400, 'invalid-resume-key');
        if (data.fresh === true && data.resumeKey !== undefined) throw httpError(400, 'conflicting-join-modes');
        const playerName = canonicalPlayerName(data.name);
        if (!playerName || playerName !== data.name) throw httpError(400, 'invalid-player-name');
        const clientCompatibility = compatible(data.compatibility);
        if (expected && !sameCompatibility(expected, clientCompatibility)) throw httpError(409, 'server-compatibility-mismatch');
        if (incompatiblePersistedRoom) {
          if (data.fresh !== true) throw httpError(409, 'persisted-room-incompatible-use-fresh');
          const archive = path.join(storageDirectory, `active-room.incompatible-${Date.now()}-${crypto.randomUUID()}.json`);
          fs.renameSync(stateFile, archive);
          incompatiblePersistedRoom = false;
        }
        if (room) for (const player of room.players) if (!player.connected && !player.retired && Date.now() - player.joinedAt > 15 * 60 * 1000) player.retired = true;
        const active = room?.players.some(player => player.connected || !player.retired);
        if (data.fresh && active) throw httpError(409, 'room-still-active');
        if (!room || (data.fresh && !active)) {
          if ([...relay.peers.values()].some(peer => peer.socket && !peer.socket.destroyed)) throw httpError(409, 'previous-room-is-closing');
          relay.reset(); credentials.clear(); sessions.clear(); room = makeRoom(roomId, clientCompatibility); configureCoordinator();
        }
        if (room.roomId !== roomId) throw httpError(409, 'another-room-is-active');
        if (!sameCompatibility(room.compatibility, clientCompatibility)) throw httpError(409, 'room-compatibility-mismatch');
        let player, resumeKey, newlyJoined = false;
        if (data.resumeKey !== undefined) {
          if (!/^[a-f0-9]{64}$/.test(data.resumeKey)) throw httpError(401, 'invalid-resume-key');
          const digest = sha256(data.resumeKey);
          player = room.players.find(candidate => candidate.resumeHash === digest);
          if (!player) throw httpError(401, 'unknown-resume-key');
          if (player.connected) throw httpError(409, 'player-already-connected');
          if (!player.checkpoint && player.everSpawned) throw httpError(409, 'no-confirmed-checkpoint');
          if (player.incarnation >= 0xffffffff) throw httpError(409, 'incarnation-limit');
          player.restoreCheckpoint = recoveryCheckpoint(player); player.incarnation++; player.restoring = Boolean(player.restoreCheckpoint);
          chat.clients.get(player.playerId)?.socket?.destroy();
          if (player.token) credentials.delete(player.token); if (player.session) sessions.delete(player.session);
          room.clock.forget(player.playerId); relay.reactivate(player.sim);
          // restoreCheckpoint already captured the last coherent old state.
          // Never merge its transform into a checkpoint of the new incarnation.
          player.inventory = null; player.stateParts = null; player.canonicalState = null;
          // The recovered client never replays old actions. Cancel live roots
          // so all remaining copies settle before the new incarnation is ready.
          stopLiveActionsForJoin();
          control(F.REJOIN, player.sim, player.incarnation, player.restoreCheckpoint?.revision || 0);
        } else {
          if (room.players.length >= 2) throw httpError(409, 'room-full-use-resume-key');
          const slot = room.players.length + 1;
          player = {room, roomId, slot, playerId: String(++nextPlayerId), name: playerName, sim: String(PlayerSimBase + BigInt(slot)), incarnation: 1, checkpoint: null, restoring: false};
          room.players.push(player); newlyJoined = true;
        }
        resumeKey = crypto.randomBytes(32).toString('hex'); player.resumeHash = sha256(resumeKey);
        player.token = crypto.randomBytes(32).toString('hex'); player.connectionNonce = String(crypto.randomInt(1, 0xffffffff));
        player.session = `${player.playerId}-${player.connectionNonce}`; player.joinedAt = Date.now(); player.connected = false; player.retired = false; player.ready = false;
        credentials.set(player.token, player); sessions.set(player.session, player); persist();
        // A client may already have bootstrapped before this slot existed.
        // Announce it before D0 so that client clears its disconnected marker.
        if (newlyJoined) {
          control(F.REJOIN, player.sim, player.incarnation, 0);
          stopLiveActionsForJoin();
        }
        return sendJson(res, 201, resultFor(player, resumeKey));
      }
      const player = authenticateHttp(req, roomId);
      const requestIncarnation = player.incarnation, requestToken = player.token;
      if (req.method === 'POST' && operation === 'leave') {
        player.retired = true; player.ready = false;
        const peer = relay.peers.get(player.session);
        if (peer?.socket && !peer.socket.destroyed) peer.socket.destroy();
        else control(0xffffffad, player.sim, player.incarnation, 0);
        chat.clients.get(player.playerId)?.socket?.destroy(); persist();
        return sendJson(res, 200, {left: true});
      }
      if (req.method === 'GET' && operation === 'recovery') return sendJson(res, 200, recoveryView(player));
      if (req.method === 'GET' && operation === 'world/manifest') return sendJson(res, 200, {saveName: room.saveName, sessionId: room.sessionId, sha256: world.sha256, files: world.files, compatibility: room.compatibility});
      if (req.method === 'GET' && operation.startsWith('world/files/')) {
        let key; try {key = safeRelative(decodeURIComponent(operation.slice(12)));} catch (error) {if (error.status) throw error; throw httpError(400, 'invalid-path-encoding');}
        const entry = world.files.find(file => file.path === key); if (!entry) throw httpError(404, 'world-file-not-found');
        // Disk/AV latency must not block the event relay's heartbeat loop.
        const bytes = await fs.promises.readFile(containedPath(world.root, key));
        if (player.retired || player.incarnation !== requestIncarnation || player.token !== requestToken || room !== player.room)
          throw httpError(401, 'connection-incarnation-expired');
        if (bytes.length !== entry.size || sha256(bytes) !== entry.sha256) throw httpError(503, 'world-baseline-changed');
        return sendBytes(res, bytes, entry.sha256);
      }
      if (operation.startsWith('artifacts/')) {
        let key; try {key = safeRelative(decodeURIComponent(operation.slice(10)));} catch (error) {if (error.status) throw error; throw httpError(400, 'invalid-path-encoding');}
        if (req.method === 'GET') {const {entry, bytes} = room.store.read(key); return sendBytes(res, bytes, entry.sha256);}
        if (req.method === 'PUT') {
          const bytes = await readBody(req, key.endsWith('.package') ?
            (strictPackages ? 2 : 64) * 1024 * 1024 : 4 * 1024 * 1024);
          if (player.retired || player.incarnation !== requestIncarnation || player.token !== requestToken) throw httpError(401, 'connection-incarnation-expired');
          const stored = room.store.put(key, bytes, req.headers['x-content-sha256'], player);
          if (key === `player-${player.slot}-${player.incarnation}.package`) {player.everSpawned = true; persist();}
          return sendJson(res, stored.created ? 201 : 200, {size: stored.size, sha256: stored.sha256});
        }
      }
      throw httpError(404, 'endpoint-not-found');
    } catch (error) {
      if (!res.headersSent) sendJson(res, error.status || 500, {error: error.status ? error.message : 'internal-server-error'}); else res.destroy();
      if (!error.status) onLog({type: 'server-error', message: error.message});
    }
  });
  api.requestTimeout = 120000; api.headersTimeout = 15000;
  async function close() {
    closed = true; clearInterval(maintenance);
    if (room) {room.clock.setActive(false); persist();}
    for (const peer of relay.peers.values()) peer.socket?.destroy(); for (const peer of chat.clients.values()) peer.socket.destroy();
    await Promise.all([api, relay.server, chat.server].map(server => new Promise(resolve => server.listening ? server.close(resolve) : resolve())));
  }
  async function listen() {
    try {
      const event = await relay.listen(), chatAddress = await chat.listen();
      const httpAddress = await new Promise((resolve, reject) => {api.once('error', reject); api.listen(httpPort, host, () => {api.off('error', reject); resolve(api.address());});});
      addresses = {http: httpAddress, event, chat: chatAddress}; return addresses;
    } catch (error) {await close(); throw error;}
  }
  return {api, relay, chat, listen, close, get room() {return room;}, get coordinator() {return coordinator;}, world};
}
if (require.main === module) {
  const server = createNetworkServer({host: process.env.TS3_SERVER_BIND || '127.0.0.1', httpPort: Number(process.env.TS3_HTTP_PORT || 47649), eventPort: Number(process.env.TS3_EVENT_PORT || 47647), chatPort: Number(process.env.TS3_CHAT_PORT || 47648),
    worldDirectory: process.argv[2] || process.env.TS3_SERVER_WORLD, storageDirectory: process.env.TS3_SERVER_STORAGE || path.resolve(__dirname, '../artifacts/network-server'), onLog: value => console.log(JSON.stringify(value))});
  server.listen().then(addresses => console.log(JSON.stringify({protocol: PROTOCOL, addresses}))).catch(error => {console.error(error.message); process.exitCode = 1;});
}
module.exports = {PROTOCOL, F, createNetworkServer};
