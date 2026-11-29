const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawnSync} = require('node:child_process');

const expectedArchive = 'bbaa07cb8cff919d7a29fe51716ddcb8d0df55a76f2745eed7ffb642b3549518';
const expectedEncoder = '18e80afa646c35e04ec2cc70a34b4327d9551ca2f7159e7bc17420a73f7fbbe9';
const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

async function main() {
  const url = 'https://bitbucket.org/Zenchreal/ealayer3/downloads/ealayer3-0.6.2-win32.zip';
  const output = path.resolve(__dirname, '../artifacts/audio-tools/ealayer3-0.6.2-win32.zip');
  fs.mkdirSync(path.dirname(output), {recursive: true});
  if (!fs.existsSync(output)) {
    const response = await fetch(url, {signal: AbortSignal.timeout(30000)});
    if (!response.ok) throw Error(`Upstream download failed: HTTP ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > 20 * 1024 * 1024 || bytes.subarray(0, 2).toString('ascii') !== 'PK' || sha256(bytes) !== expectedArchive)
      throw Error('EALayer3 archive does not match the verified v0.6.2 release.');
    fs.writeFileSync(output, bytes, {flag: 'wx'});
  }
  if (sha256(fs.readFileSync(output)) !== expectedArchive) throw Error('Local EALayer3 archive hash mismatch.');
  const encoder = path.join(path.dirname(output), 'ealayer3-0.6.2-win32/ealayer3.exe');
  if (!fs.existsSync(encoder)) {
    const extracted = spawnSync('tar.exe', ['-xf', output, '-C', path.dirname(output)], {encoding: 'utf8', windowsHide: true});
    if (extracted.error || extracted.status !== 0) throw Error(extracted.error?.message || extracted.stderr || 'Archive extraction failed.');
  }
  if (sha256(fs.readFileSync(encoder)) !== expectedEncoder) throw Error('Extracted EALayer3 encoder hash mismatch.');
  console.log(`Verified EALayer3 v0.6.2: ${encoder}`);
}
main().catch(error => {console.error(error.message); process.exitCode = 1;});
