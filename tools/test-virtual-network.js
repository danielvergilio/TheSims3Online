const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawn, spawnSync} = require('node:child_process');
const {root, loadConfig} = require('./network-client');
const {parseLocalInvitation, virtualAddress} = require('./direct-link-session');

async function run() {
  assert.throws(() => virtualAddress('25.12.34.56'), /not assigned/);
  assert.throws(() => virtualAddress('127.0.0.1'), /Enter your own/);
  const assigned = Object.values(os.networkInterfaces()).flat()
    .find(address => address.family === 'IPv4' && !address.internal &&
      /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address.address));
  if (!assigned) {
    console.log('Virtual-network test: invalid IPs rejected; no private adapter available for a local bind check.');
    return;
  }
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ts3-virtual-network-'));
  const config = loadConfig();
  config.server = {...config.server, storageDirectory: path.join(directory, 'server')};
  const configFile = path.join(directory, 'config.json');
  fs.writeFileSync(configFile, JSON.stringify(config));
  const child = spawn(process.execPath, [path.join(root, 'tools/direct-link-session.js'),
    'host', '--launcher', '--virtual', '--virtual-ip', assigned.address], {
    cwd: root, env: {...process.env, TS3_MP_CONFIG: configFile},
    stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true,
  });
  let stdout = '', stderr = '';
  child.stdout.on('data', data => {stdout += data.toString();});
  child.stderr.on('data', data => {stderr += data.toString();});
  try {
    const code = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error(`Virtual host timed out: ${stderr}`)), 15000);
      const check = () => {
        const match = /^TS3_LAUNCHER_READY\t([^\r\n]+)/m.exec(stdout);
        if (match) {clearTimeout(timer); resolve(match[1]);}
      };
      child.stdout.on('data', check);
      child.once('exit', exit => {clearTimeout(timer); reject(Error(`Virtual host exited ${exit}: ${stderr}`));});
      check();
    });
    assert.match(code, new RegExp(`^TS3VPN-${assigned.address.replace(/\./g, '\\.')}-(\\d+)-room_[a-f0-9]{16}$`));
    assert.equal(new URL(parseLocalInvitation(code).serverUrl).hostname, assigned.address);
    const joined = spawnSync(process.execPath, [path.join(root, 'tools/direct-link-session.js'),
      'join', code, '--launcher'], {cwd: root, env: {...process.env, TS3_MP_CONFIG: configFile},
      encoding: 'utf8', timeout: 10000, windowsHide: true});
    assert.equal(joined.status, 0, joined.stderr || joined.error?.message);
    assert.match(joined.stdout, /TS3_LAUNCHER_CONNECTED/);
    console.log('Manual-IP virtual mode bound to the selected local address, generated a code, and accepted a local join without opening TS3.');
  } finally {
    if (child.exitCode === null) {
      const exited = new Promise(resolve => child.once('exit', resolve));
      child.stdin.write('STOP\n');
      await Promise.race([exited, new Promise(resolve => setTimeout(resolve, 3000))]);
    }
    if (child.exitCode === null) child.kill();
    if (path.dirname(directory) !== path.resolve(os.tmpdir()) ||
        !path.basename(directory).startsWith('ts3-virtual-network-'))
      throw Error('Unsafe test cleanup path.');
    fs.rmSync(directory, {recursive: true, force: true});
  }
}

run().catch(error => {console.error(error.stack || error.message); process.exitCode = 1;});
