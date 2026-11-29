const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

const root = path.resolve(__dirname, '..');
const asset = path.join(root, 'assets/launcher/icon.png');
const icon = path.join(root, 'assets/launcher/icon.ico');
if (process.argv[2]) fs.copyFileSync(path.resolve(process.argv[2]), asset);
if (!fs.existsSync(asset)) throw Error(`Launcher icon source is missing: ${asset}`);

const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'ts3-launcher-icon-'));
try {
  const images = [];
  for (const size of [256, 64, 48, 32, 16]) {
    const output = path.join(temporary, `${size}.png`);
    const result = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y',
      '-i', asset, '-vf', `scale=${size}:${size}:flags=lanczos`, '-pix_fmt', 'rgba',
      '-frames:v', '1', output], {encoding: 'utf8'});
    if (result.status !== 0) throw Error(`Could not resize launcher icon: ${result.stderr || result.error}`);
    images.push({size, data: fs.readFileSync(output)});
  }
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  for (let index = 0; index < images.length; index++) {
    const {size, data} = images[index];
    const entry = 6 + 16 * index;
    header.writeUInt8(size === 256 ? 0 : size, entry);
    header.writeUInt8(size === 256 ? 0 : size, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  }
  fs.writeFileSync(icon, Buffer.concat([header, ...images.map(image => image.data)]));
  console.log(`Launcher icon ready: ${images.length} sizes, ${fs.statSync(icon).size} bytes.`);
} finally {
  if (path.dirname(temporary) !== path.resolve(os.tmpdir()) ||
      !path.basename(temporary).startsWith('ts3-launcher-icon-'))
    throw Error('Unsafe icon fixture cleanup path.');
  fs.rmSync(temporary, {recursive: true, force: true});
}
