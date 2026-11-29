const {spawn} = require('node:child_process');

function extractTunnelUrl(output) {
  const matches = [...output.matchAll(/tunneled with tls termination,\s*(https:\/\/[a-z0-9.-]+)/gi)];
  return matches.at(-1)?.[1] || null;
}

async function openHttpTunnel(port, {startProcess = spawn, timeout = 20000, onUrl = () => {}} = {}) {
  const child = startProcess('ssh.exe', ['-T', '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=accept-new',
    '-o', 'ExitOnForwardFailure=yes', '-o', 'ServerAliveInterval=60',
    '-R', `80:127.0.0.1:${port}`, 'nokey@localhost.run'],
  {windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']});
  try {
    const url = await new Promise((resolve, reject) => {
      let output = '', settled = false, lastUrl = null;
      const timer = setTimeout(() => finish(Error('Temporary HTTP tunnel did not provide a URL.')), timeout);
      function finish(error, value) {
        if (settled) return;
        settled = true; clearTimeout(timer);
        error ? reject(error) : resolve(value);
      }
      function receive(chunk) {
        output = (output + chunk.toString('utf8')).slice(-32768);
        const found = extractTunnelUrl(output);
        if (found && found !== lastUrl) {
          lastUrl = found; onUrl(found);
          finish(null, found);
        }
      }
      child.stdout?.on('data', receive);
      child.stderr?.on('data', receive);
      child.once('error', finish);
      child.once('exit', code => finish(Error(`Temporary HTTP tunnel closed before giving a URL (${code}).`)));
    });
    return {url, child, close: async () => {
      if (child.exitCode !== null) return;
      child.kill();
      await Promise.race([new Promise(resolve => child.once('exit', resolve)),
        new Promise(resolve => setTimeout(resolve, 2000))]);
    }};
  } catch (error) {child.kill(); throw error;}
}

module.exports = {extractTunnelUrl, openHttpTunnel};
