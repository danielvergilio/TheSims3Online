const encoder = new TextEncoder();
const TTL_MS = 45_000;
const MAX_ROOMS = 100;
const roomIdPattern = /^room_[a-f0-9]{16}$/;
const textPattern = /^[A-Za-zÀ-ÖØ-öø-ÿ0-9]+(?: [A-Za-zÀ-ÖØ-öø-ÿ0-9]+)*$/u;

function json(value, status = 200) {
  return new Response(JSON.stringify(value), {status, headers: {
    'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  }});
}
function randomHex(bytes = 16) {
  const data = new Uint8Array(bytes); crypto.getRandomValues(data);
  return [...data].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
async function digest(value) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
  return [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function sign(keyHex, value) {
  const key = await crypto.subtle.importKey('raw', Uint8Array.from(keyHex.match(/../g), item => parseInt(item, 16)),
    {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  return base64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(value))));
}
async function body(request) {
  if (Number(request.headers.get('content-length') || 0) > 2048) throw Error('body-too-large');
  const text = await request.text();
  if (text.length > 2048) throw Error('body-too-large');
  const value = JSON.parse(text);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('invalid-json');
  return value;
}
function endpoint(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.pathname === '/' && !url.search && !url.hash &&
      !url.username && !url.password && /^[a-z0-9.-]{1,253}$/.test(url.hostname) &&
      url.hostname.endsWith('.app.lhr.life') ? url.origin : null;
  } catch {return null;}
}
function publicRoom(room) {
  return {id: room.id, name: room.name, language: room.language,
    players: room.players, capacity: 2, updatedAt: room.updatedAt};
}

export class RoomDirectory {
  constructor(ctx) {this.ctx = ctx; this.rate = new Map();}

  async fetch(request) {
    return this.ctx.blockConcurrencyWhile(() => this.handle(request));
  }

  async handle(request) {
    const url = new URL(request.url), route = url.pathname;
    const ip = request.headers.get('cf-connecting-ip') || 'unknown';
    const now = Date.now();
    try {
      const rooms = await this.ctx.storage.get('rooms') || {};
      for (const [id, room] of Object.entries(rooms))
        if (now - room.updatedAt > TTL_MS) delete rooms[id];
      if (request.method === 'GET' && route === '/rooms') {
        await this.ctx.storage.put('rooms', rooms);
        return json({rooms: Object.values(rooms).map(publicRoom)});
      }
      if (request.method === 'POST' && route === '/rooms') {
        const value = await body(request);
        const name = value.name?.normalize('NFC');
        const publicUrl = endpoint(value.endpoint);
        if (typeof name !== 'string' || name.length < 3 || name.length > 40 || !textPattern.test(name) ||
            !['en', 'pt-BR', 'es'].includes(value.language) || !publicUrl ||
            !roomIdPattern.test(value.roomId || '')) return json({error: 'invalid-room'}, 400);
        if (Object.keys(rooms).length >= MAX_ROOMS ||
            Object.values(rooms).filter(room => room.ip === ip).length >= 2)
          return json({error: 'room-limit'}, 429);
        const id = randomHex(), ownerKey = randomHex(32), signingKey = randomHex(32);
        rooms[id] = {id, roomId: value.roomId, name, language: value.language,
          endpoint: publicUrl, ownerHash: await digest(ownerKey), signingKey,
          ip, players: 1, updatedAt: now};
        await this.ctx.storage.put('rooms', rooms);
        return json({id, ownerKey, signingKey, expiresIn: TTL_MS / 1000}, 201);
      }
      const match = /^\/rooms\/([a-f0-9]{32})\/(heartbeat|ticket)$/.exec(route);
      const deletion = /^\/rooms\/([a-f0-9]{32})$/.exec(route);
      const id = match?.[1] || deletion?.[1], room = id ? rooms[id] : null;
      if (!room) return json({error: 'room-not-found'}, 404);
      if ((match?.[2] === 'heartbeat' && request.method === 'POST') ||
          (deletion && request.method === 'DELETE')) {
        const owner = request.headers.get('authorization')?.replace(/^Bearer /, '') || '';
        if (!/^[a-f0-9]{64}$/.test(owner) || await digest(owner) !== room.ownerHash)
          return json({error: 'forbidden'}, 403);
        if (deletion) {delete rooms[id]; await this.ctx.storage.put('rooms', rooms); return json({closed: true});}
        const value = await body(request);
        if (![1, 2].includes(value.players)) return json({error: 'invalid-player-count'}, 400);
        room.players = value.players; room.updatedAt = now;
        await this.ctx.storage.put('rooms', rooms);
        return json({ok: true});
      }
      if (match?.[2] === 'ticket' && request.method === 'POST') {
        if (room.players >= 2) return json({error: 'room-full'}, 409);
        const key = `rate:${ip}:${id}`, rate = this.rate.get(key) || {since: now, count: 0};
        if (now - rate.since > 60_000) {rate.since = now; rate.count = 0;}
        if (++rate.count > 6) return json({error: 'try-later'}, 429);
        const aggregate = room.ticketRate || {since: now, count: 0};
        if (now - aggregate.since > 60_000) {aggregate.since = now; aggregate.count = 0;}
        if (++aggregate.count > 60) return json({error: 'try-later'}, 429);
        room.ticketRate = aggregate;
        this.rate.set(key, rate);
        if (this.rate.size > 1024) for (const [oldKey, oldRate] of this.rate)
          if (now - oldRate.since > 60_000) this.rate.delete(oldKey);
        await this.ctx.storage.put('rooms', rooms);
        const expiry = Math.floor(now / 1000) + 60, nonce = randomHex(16);
        const unsigned = `v1.${room.roomId}.${expiry}.${nonce}`;
        const ticket = `${unsigned}.${await sign(room.signingKey, unsigned)}`;
        return json({endpoint: room.endpoint, roomId: room.roomId, ticket});
      }
      return json({error: 'method-not-allowed'}, 405);
    } catch {return json({error: 'invalid-request'}, 400);}
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!/^\/rooms(?:\/[a-f0-9]{32}(?:\/(?:heartbeat|ticket))?)?$/.test(url.pathname) || url.search)
      return json({error: 'not-found'}, 404);
    const id = env.ROOM_DIRECTORY.idFromName('global-v1');
    return env.ROOM_DIRECTORY.get(id).fetch(request);
  },
};
