const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'artifacts/web-port');
const screenshot = path.join(output, 'first-render.png');
const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const server = spawn(process.execPath, [path.join(root, 'web-port/server.js')], {
  cwd: root, windowsHide: true, stdio: 'ignore',
});
const pause = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
function ping() {
  return new Promise(resolve => {
    const request = http.get('http://127.0.0.1:47660/', response => {
      response.resume();
      resolve(response.statusCode === 200);
    });
    request.on('error', () => resolve(false));
  });
}

(async () => {
  try {
    let ready = false;
    for (let i = 0; i < 30; i++) {
      if (await ping()) { ready = true; break; }
      await pause(200);
    }
    if (!ready) throw new Error('Servidor local não iniciou');
    const run = spawnSync(chrome, [
      '--headless=new', '--no-first-run', '--no-default-browser-check',
      `--user-data-dir=${path.join(output, 'chrome-profile')}`,
      '--window-size=1200,1500', '--virtual-time-budget=15000',
      `--screenshot=${screenshot}`, '--dump-dom',
      'http://127.0.0.1:47660/',
    ], { encoding: 'utf8', windowsHide: true, timeout: 45000, maxBuffer: 4 * 1024 * 1024 });
    if (run.error || run.status !== 0) throw run.error || new Error(run.stderr || `Chrome exit ${run.status}`);
    const rendered = run.stdout.match(/Render concluído: (\d+)×(\d+), (DXT\d)/);
    if (!rendered || !fs.existsSync(screenshot)) {
      throw new Error(`Browser não confirmou o render: ${run.stdout.slice(-1000)} ${run.stderr.slice(-1000)}`);
    }
    console.log(JSON.stringify({ status: 'rendered-in-chrome', width: Number(rendered[1]), height: Number(rendered[2]), format: rendered[3], screenshot, screenshotBytes: fs.statSync(screenshot).size }, null, 2));
  } finally {
    server.kill();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
