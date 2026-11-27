const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {prepareSessionSaves} = require('./session-save');

test('dead-world sessions clone one baseline to every profile and preserve the original', () => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'ts3-session-save-'));
  const host = path.join(fixture, 'host'), guest = path.join(fixture, 'guest');
  const source = path.join(host, 'Electronic Arts/The Sims 3/Saves/Base.sims3');
  const session = path.join(fixture, '1793400000000-abcdef');
  try {
    fs.mkdirSync(source, {recursive: true}); fs.mkdirSync(session);
    fs.writeFileSync(path.join(source, 'Meta.data'), 'metadata');
    fs.writeFileSync(path.join(source, 'world.nhd'), 'original world');
    const save = prepareSessionSaves(host, [host, guest], 'Base.sims3', session);
    const hostCopy = path.join(host, 'Electronic Arts/The Sims 3/Saves', save, 'world.nhd');
    const guestCopy = path.join(guest, 'Electronic Arts/The Sims 3/Saves', save, 'world.nhd');
    assert.equal(fs.readFileSync(hostCopy, 'utf8'), fs.readFileSync(guestCopy, 'utf8'));
    fs.writeFileSync(hostCopy, 'dead multiplayer world');
    assert.equal(fs.readFileSync(path.join(source, 'world.nhd'), 'utf8'), 'original world');
    assert.equal(fs.readFileSync(guestCopy, 'utf8'), 'original world');
    assert.throws(() => prepareSessionSaves(host, [host, guest], 'Base.sims3', session), /ja existe/);
  } finally {
    // fixture is created above, resolved under the OS temporary directory only.
    const resolved = path.resolve(fixture);
    assert.ok(resolved.startsWith(path.resolve(os.tmpdir()) + path.sep));
    fs.rmSync(resolved, {recursive: true});
  }
});
