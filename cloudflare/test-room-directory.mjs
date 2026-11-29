import assert from 'node:assert/strict';
import {createHmac, webcrypto} from 'node:crypto';
import {RoomDirectory} from './room-directory.mjs';

globalThis.crypto ||= webcrypto;
const data = new Map();
const ctx = {storage: {
  get: async key => data.get(key), put: async (key, value) => data.set(key, structuredClone(value)),
}, blockConcurrencyWhile: callback => callback()};
const directory = new RoomDirectory(ctx);
const origin = 'https://directory.test';
async function call(method, route, value, owner) {
  const headers = {'cf-connecting-ip': '203.0.113.42'};
  if (owner) headers.authorization = `Bearer ${owner}`;
  if (value) headers['content-type'] = 'application/json';
  const response = await directory.fetch(new Request(origin + route, {method, headers,
    body: value ? JSON.stringify(value) : undefined}));
  return {status: response.status, value: await response.json()};
}

const invalid = await call('POST', '/rooms', {roomId: 'room_0123456789abcdef',
  name: '<script>', language: 'en', endpoint: 'https://test.app.lhr.life/'});
assert.equal(invalid.status, 400);
const created = await call('POST', '/rooms', {roomId: 'room_0123456789abcdef',
  name: 'Sunset Valley', language: 'pt-BR', endpoint: 'https://test.app.lhr.life/'});
assert.equal(created.status, 201);
assert.match(created.value.id, /^[a-f0-9]{32}$/);
const listed = await call('GET', '/rooms');
assert.equal(listed.value.rooms.length, 1);
assert.deepEqual(Object.keys(listed.value.rooms[0]).sort(),
  ['capacity', 'id', 'language', 'name', 'players', 'updatedAt']);
const issued = await call('POST', `/rooms/${created.value.id}/ticket`);
assert.equal(issued.status, 200);
assert.equal(issued.value.endpoint, 'https://test.app.lhr.life');
const parts = issued.value.ticket.split('.');
assert.equal(parts.length, 5);
const signature = createHmac('sha256', Buffer.from(created.value.signingKey, 'hex'))
  .update(parts.slice(0, 4).join('.')).digest('base64url');
assert.equal(parts[4], signature);
assert.equal((await call('POST', `/rooms/${created.value.id}/heartbeat`, {players: 2})).status, 403);
assert.equal((await call('POST', `/rooms/${created.value.id}/heartbeat`, {players: 2}, created.value.ownerKey)).status, 200);
assert.equal((await call('POST', `/rooms/${created.value.id}/ticket`)).status, 409);
assert.equal((await call('DELETE', `/rooms/${created.value.id}`, null, created.value.ownerKey)).status, 200);
assert.equal((await call('GET', '/rooms')).value.rooms.length, 0);
console.log('Public directory: sanitized listing, hidden endpoint/keys, signed tickets, owner heartbeat, full-room and close checks passed.');
