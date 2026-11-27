const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {performance} = require('node:perf_hooks');
const {createChatRelay} = require('./chat-relay');
const previous = require('../artifacts/performance-before-20261101/chat-relay.before');

function measure(factory, repeats) {
  const relay = factory(), counts = [0,0];
  for (let index = 0; index < 2; ++index) relay.clients.set(String(index + 11), {
    pid: String(index + 11), name: 'Teste', ready: true,
    socket: {destroyed: false, write: packet => {assert.ok(packet.startsWith('LINE ') || packet.startsWith('PLAYER ')); ++counts[index];}},
  });
  relay.observeEvent({source: '11-1', eventType: 0xffffffd0, sim: '6076256740943331329', actor: '1', target: '1'});
  counts.fill(0);
  const value = {source: '11-1', eventType: 0xffffffb0, sim: '0', actor: '1', target: '0'};
  let encodings = 0;
  const original = Buffer.from;
  Buffer.from = function(...args) {++encodings; return original.apply(this, args);};
  const begin = performance.now();
  try {for (let index = 0; index < repeats; ++index) relay.observeEvent(value);}
  finally {Buffer.from = original;}
  return {ms: performance.now() - begin, encodings, deliveries: counts[0] + counts[1]};
}
const repetitions = 20000, runs = [];
for (let run = 0; run < 7; ++run) runs.push({previous: measure(previous.createChatRelay, repetitions), current: measure(createChatRelay, repetitions)});
const median = name => runs.slice(2).map(value => value[name].ms).sort((a,b) => a-b)[2];
const result = {gameLaunched: false, messages: repetitions, recipients: 2, previousMedianMs: +median('previous').toFixed(3),
  currentMedianMs: +median('current').toFixed(3), encodingsBefore: runs[0].previous.encodings, encodingsAfter: runs[0].current.encodings,
  deliveries: runs[0].current.deliveries};
assert.equal(result.encodingsBefore, repetitions * 3); assert.equal(result.encodingsAfter, repetitions);
assert.equal(result.deliveries, repetitions * 2);
fs.writeFileSync(path.resolve(__dirname, '../artifacts/performance-chat-broadcast.json'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result));
