const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const {spawn, spawnSync} = require('node:child_process');
const {root, loadConfig} = require('./network-client');
const {parseInvitation} = require('./direct-link-session');

async function run() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ts3-launcher-host-'));
  const config = loadConfig();
  config.room = 'launcher_probe';
  const occupied = [];
  for (let index = 0; index < 3; index++) {
    const listener = net.createServer();
    await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
    occupied.push(listener);
  }
  config.server = {...config.server, bind: '127.0.0.1',
    httpPort: occupied[0].address().port, eventPort: occupied[1].address().port,
    chatPort: occupied[2].address().port,
    storageDirectory: path.join(directory, 'server')};
  fs.mkdirSync(config.server.storageDirectory, {recursive: true});
  fs.writeFileSync(path.join(config.server.storageDirectory, 'active-room.json'), '{"version":0}');
  const configFile = path.join(directory, 'config.json');
  fs.writeFileSync(configFile, JSON.stringify(config));
  const child = spawn(process.execPath, [path.join(root, 'tools/direct-link-session.js'), 'host', '--launcher'], {
    cwd: root, env: {...process.env, TS3_MP_CONFIG: configFile}, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true,
  });
  let stderr = '', output = '';
  child.stderr.on('data', data => {stderr = (stderr + data.toString()).slice(-2000);});
  try {
    const link = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Launcher host did not provide an invitation.')), 30000);
      child.stdout.on('data', data => {
        output += data.toString();
        const match = /^TS3_LAUNCHER_READY\t([^\r\n]+)/m.exec(output);
        if (match) {clearTimeout(timer); resolve(match[1]);}
      });
      child.once('error', error => {clearTimeout(timer); reject(error);});
      child.once('exit', code => {clearTimeout(timer); reject(Error(`Host exited before ready (${code}): ${stderr}`));});
    });
    assert.match(link, /^TS3-[A-Za-z0-9_-]+\.[a-f0-9]{64}\.room_[a-f0-9]{16}$/);
    assert.match(parseInvitation(link).room, /^room_[a-f0-9]{16}$/);
    assert.throws(() => parseInvitation(link.replace(/^TS3-./, 'TS3-!')), /Invalid invitation/);
    const joined = spawnSync(process.execPath, [path.join(root, 'tools/direct-link-session.js'),
      'join', '--stdin', '--launcher'], {cwd: root, env: {...process.env, TS3_MP_CONFIG: configFile},
      input: `${link}\n`, encoding: 'utf8', timeout: 20000, windowsHide: true});
    assert.equal(joined.status, 0, joined.stderr || joined.error?.message);
    assert.match(joined.stdout, /TS3_LAUNCHER_CONNECTED/);
    const stopped = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Launcher host did not close after STOP.')), 7000);
      child.once('exit', value => {clearTimeout(timer); resolve(value);});
    });
    child.stdin.write('STOP\n');
    const code = await stopped;
    assert.equal(code, 0);
    console.log('Launcher host bypassed occupied ports and incompatible configured room state, exchanged an invitation and closed the tunnel without starting the game.');
  } finally {
    if (child.exitCode === null) {
      if (child.stdin.writable) child.stdin.write('STOP\n');
      await new Promise(resolve => setTimeout(resolve, 2500));
    }
    if (child.exitCode === null) child.kill();
    await Promise.all(occupied.map(server => new Promise(resolve => server.close(resolve))));
    const resolved = path.resolve(directory);
    if (path.dirname(resolved) !== path.resolve(os.tmpdir()) || !path.basename(resolved).startsWith('ts3-launcher-host-'))
      throw Error('Unsafe launcher fixture cleanup.');
    fs.rmSync(resolved, {recursive: true, force: true});
  }
}

run().catch(error => {console.error(error.message); process.exitCode = 1;});
