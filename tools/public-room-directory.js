const roomId = /^room_[a-f0-9]{16}$/;
const registryId = /^[a-f0-9]{32}$/;

function directoryUrl(value = process.env.TS3_PUBLIC_DIRECTORY_URL) {
  if (!value) return null;
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash)
    throw Error('Public room directory must be an HTTPS origin.');
  return url.origin;
}

async function call(origin, route, {method = 'GET', body, ownerKey} = {}) {
  const response = await fetch(origin + route, {method,
    headers: {'accept': 'application/json', ...(body ? {'content-type': 'application/json'} : {}),
      ...(ownerKey ? {authorization: `Bearer ${ownerKey}`} : {})},
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(8000)});
  const value = await response.json();
  if (!response.ok) throw Error(`Room directory ${response.status}: ${value.error || 'request-failed'}`);
  return value;
}

async function listRooms(origin = directoryUrl()) {
  if (!origin) return [];
  const value = await call(origin, '/rooms');
  if (!Array.isArray(value.rooms) || value.rooms.length > 100) throw Error('Invalid room directory response.');
  return value.rooms.filter(room => registryId.test(room.id) &&
    typeof room.name === 'string' && room.name.length <= 40 &&
    ['en', 'pt-BR', 'es'].includes(room.language) &&
    Number.isInteger(room.players) && room.players >= 0 && room.players <= 2);
}

async function createRoom(origin, {name, language, endpoint, gameRoomId}) {
  if (!roomId.test(gameRoomId)) throw Error('Invalid game room identity.');
  const result = await call(origin, '/rooms', {method: 'POST',
    body: {name, language, endpoint, roomId: gameRoomId}});
  if (!registryId.test(result.id) || !/^[a-f0-9]{64}$/.test(result.ownerKey) ||
      !/^[a-f0-9]{64}$/.test(result.signingKey)) throw Error('Invalid room registration response.');
  return result;
}

async function heartbeat(origin, id, ownerKey, players) {
  return call(origin, `/rooms/${id}/heartbeat`, {method: 'POST', ownerKey, body: {players}});
}

async function closeRoom(origin, id, ownerKey) {
  return call(origin, `/rooms/${id}`, {method: 'DELETE', ownerKey});
}

async function claimRoom(origin, id) {
  if (!registryId.test(id)) throw Error('Invalid public room identity.');
  const value = await call(origin, `/rooms/${id}/ticket`, {method: 'POST'});
  const endpoint = new URL(value.endpoint);
  if (endpoint.protocol !== 'https:' || endpoint.pathname !== '/' || endpoint.search || endpoint.hash ||
      !endpoint.hostname.endsWith('.app.lhr.life') || !roomId.test(value.roomId) ||
      !/^v1\.room_[a-f0-9]{16}\.\d{10}\.[a-f0-9]{32}\.[A-Za-z0-9_-]{43}$/.test(value.ticket))
    throw Error('Invalid public room ticket response.');
  return {publicUrl: endpoint.href, room: value.roomId, ticket: value.ticket};
}

module.exports = {directoryUrl, listRooms, createRoom, heartbeat, closeRoom, claimRoom};

if (require.main === module) {
  if (process.argv[2] !== 'list') {console.error('Usage: node tools/public-room-directory.js list'); process.exitCode = 1;}
  else listRooms().then(rooms => console.log(`TS3_PUBLIC_ROOMS\t${JSON.stringify(rooms)}`))
    .catch(error => {console.error(error.message); process.exitCode = 1;});
}
