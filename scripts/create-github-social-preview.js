const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

const root = path.resolve(__dirname, '..');
const source = path.join(root, 'assets/launcher/icon.png');
const output = path.join(root, 'assets/github-social-preview.png');
if (fs.existsSync(output)) throw Error(`Preview already exists; preserved: ${output}`);

const filter = 'color=c=0x06132a:s=1280x640:r=1[bg];' +
  '[0:v]scale=560:560:flags=lanczos[logo];' +
  '[bg][logo]overlay=(W-w)/2:(H-h)/2:format=auto,format=rgb24[out]';
const result = spawnSync('ffmpeg', [
  '-hide_banner', '-loglevel', 'error', '-nostdin', '-n', '-i', source,
  '-filter_complex', filter, '-map', '[out]', '-frames:v', '1',
  '-compression_level', '9', output,
], {encoding: 'utf8', windowsHide: true});
if (result.error || result.status !== 0)
  throw Error(`Could not create GitHub preview: ${result.error?.message || result.stderr || result.status}`);

const bytes = fs.statSync(output).size;
if (bytes >= 1024 * 1024) throw Error(`Preview exceeds GitHub's 1 MiB limit: ${bytes} bytes`);
console.log(`GitHub social preview ready: 1280x640, ${bytes} bytes, ${output}`);
