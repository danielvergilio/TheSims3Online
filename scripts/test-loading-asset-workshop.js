const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

const root = path.resolve(__dirname, '..');
const game = process.argv[2] || path.resolve(path.dirname(JSON.parse(
  fs.readFileSync(path.join(root, 'multiplayer.config.json'), 'utf8')).gameExecutable), '../..');
const output = path.join(root, 'artifacts/loading-asset-tests');
fs.mkdirSync(output, {recursive: true});
const jpeg = path.join(output, 'input.jpg');
const converted = spawnSync(process.env.TS3_FFMPEG || 'ffmpeg.exe', [
  '-hide_banner', '-loglevel', 'error', '-y', '-i', path.join(root, 'assets/loading-screen.png'),
  '-frames:v', '1', jpeg], {encoding: 'utf8', windowsHide: true});
assert.equal(converted.status, 0, converted.stderr || converted.error?.message);
const build = spawnSync(process.execPath, [path.join(__dirname, 'create-loading-assets.js'),
  'image', jpeg, game, '--no-configure'], {encoding: 'utf8', windowsHide: true, maxBuffer: 1024 * 1024});
assert.equal(build.status, 0, build.stderr || build.stdout || build.error?.message);
const outputLine = build.stdout.split(/\r?\n/).find(line => line.startsWith('Output directory: '));
assert.ok(outputLine, build.stdout);
const packageFile = path.join(outputLine.slice('Output directory: '.length), 'TS3MultiplayerLoadingScreen.package');
const bytes = fs.readFileSync(packageFile);
assert.equal(bytes.subarray(0, 4).toString('ascii'), 'DBPF');
assert.ok(bytes.length > 100000);
console.log(`JPEG conversion and loading-screen package passed: ${packageFile}`);
