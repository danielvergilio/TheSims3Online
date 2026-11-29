const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {SESSION_POLICY, parseOptions, applyPolicyText, validatePolicyText, ensureSessionPolicy} = require('./session-policy');

test('gameplay policy is complete and preserves independent render/audio settings', () => {
  const input = '\uFEFF[Options]\r\nautonomylevel = 2\r\nmastervolume = 0.2\r\nresolution = 1600 900 60\r\n';
  const result = applyPolicyText(input);
  assert.ok(result.startsWith('\uFEFF[Options]\r\n'));
  assert.match(result, /mastervolume = 0.2\r\nresolution = 1600 900 60/);
  assert.equal(validatePolicyText(result), true);
  for (const [key, value] of Object.entries(SESSION_POLICY)) assert.equal(parseOptions(result).get(key), value);
  assert.equal(applyPolicyText(result), result);
});

test('missing policy keys remain inside Options rather than another INI section', () => {
  const result = applyPolicyText('[Options]\nmastervolume = 1\n\n[Other]\ncustom = unchanged\n');
  assert.ok(result.indexOf('simwhileminimized = 1') < result.indexOf('[Other]'));
  assert.match(result, /\[Other\]\ncustom = unchanged\n$/);
});

test('graphical launcher forces fullscreen only in its temporary profile', () => {
  const original = '[Options]\nfullscreen = 0\nsimwhileminimized = 0\n';
  const fullscreen = applyPolicyText(original, {fullscreen: true});
  assert.equal(parseOptions(fullscreen).get('fullscreen'), '1');
  assert.equal(parseOptions(fullscreen).get('simwhileminimized'), '1');
  assert.equal(validatePolicyText(fullscreen, {fullscreen: true}), true);
  assert.equal(parseOptions(applyPolicyText(original)).get('fullscreen'), '0');
});

test('invalid or duplicated profile values fail before a mutation', () => {
  assert.throws(() => applyPolicyText('[Options]\nEnableAging = 0\nenableaging = 1\n'), /duplicada/);
  assert.throws(() => applyPolicyText('mastervolume = 0.5\n'), /Options/);
  assert.throws(() => validatePolicyText('[Options]\nenableaging = 1\n'), /divergente/);
});

test('preflight normalizes both profiles, saves originals, and is idempotent', () => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'ts3-session-policy-'));
  const documents = [path.join(fixture, 'host'), path.join(fixture, 'guest')];
  try {
    for (const [index, root] of documents.entries()) {
      const directory = path.join(root, 'Electronic Arts/The Sims 3');
      fs.mkdirSync(directory, {recursive: true});
      fs.writeFileSync(path.join(directory, 'Options.ini'), `[Options]\nenableaging = ${index}\nmastervolume = ${index}\n`);
    }
    const first = ensureSessionPolicy(documents);
    assert.equal(first.length, 2);
    for (const [index, result] of first.entries()) {
      assert.equal(result.changed, true);
      assert.equal(fs.readFileSync(result.backup, 'utf8'), `[Options]\nenableaging = ${index}\nmastervolume = ${index}\n`);
      const current = fs.readFileSync(result.file, 'utf8');
      assert.equal(validatePolicyText(current), true);
      assert.match(current, new RegExp(`mastervolume = ${index}\\n`));
    }
    const second = ensureSessionPolicy(documents);
    assert.ok(second.every(result => result.changed === false && result.backup === null));
    // A duplicate in the guest must leave the host unchanged as well.
    fs.appendFileSync(second[1].file, '\nenableaging = 1\n');
    const hostBefore = fs.readFileSync(second[0].file, 'utf8');
    assert.throws(() => ensureSessionPolicy(documents), /duplicada/);
    assert.equal(fs.readFileSync(second[0].file, 'utf8'), hostBefore);
  } finally {
    const absolute = path.resolve(fixture);
    assert.ok(absolute.startsWith(path.join(path.resolve(os.tmpdir()), 'ts3-session-policy-')));
    fs.rmSync(absolute, {recursive: true});
  }
});
