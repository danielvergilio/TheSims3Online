const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawnSync} = require('node:child_process');

const root = path.resolve(__dirname, '..');
const output = path.resolve(process.env.TS3_LOADING_OUTPUT_DIR || path.join(root, 'artifacts/loading-music'));
const encoder = path.join(root, 'artifacts/audio-tools/ealayer3-0.6.2-win32/ealayer3.exe');
const encoderSha256 = '18e80afa646c35e04ec2cc70a34b4327d9551ca2f7159e7bc17420a73f7fbbe9';
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

function run(command, args) {
  const result = spawnSync(command, args, {encoding: 'utf8', windowsHide: true, maxBuffer: 4 * 1024 * 1024});
  if (result.error || result.status !== 0)
    throw Error(`${path.basename(command)} failed: ${result.error?.message || result.stderr || result.stdout || result.status}`);
}

function encode(name, source) {
  if (!fs.statSync(source).isFile()) throw Error(`Not a file: ${source}`);
  const mp3 = path.join(output, `${name}.mp3`);
  const rawSnr = path.join(output, `${name}.raw.snr`);
  const sns = path.join(output, `${name}.sns`);
  const snr = path.join(output, `${name}.snr`);
  run(process.env.TS3_FFMPEG || 'ffmpeg.exe', ['-hide_banner', '-loglevel', 'error', '-y', '-i', source,
    '-map', '0:a:0', '-vn', '-sn', '-dn', '-ac', '2', '-ar', '44100',
    '-c:a', 'libmp3lame', '-b:a', '160k', '-joint_stereo', '1', '-write_xing', '0',
    '-id3v2_version', '0', '-write_id3v1', '0', mp3]);
  run(encoder, ['-E', mp3, '-o', rawSnr, '--single-block']);
  run(encoder, ['-E', mp3, '-o', sns]);
  const header = fs.readFileSync(rawSnr);
  if (header.length < 8 || header[0] !== 0x05 || header[1] !== 0x04)
    throw Error(`Unexpected EALayer3 header: ${rawSnr}`);
  const shortHeader = Buffer.from(header.subarray(0, 8));
  shortHeader[4] = 0x40;
  fs.writeFileSync(snr, shortHeader);
  if (fs.statSync(sns).size < 1024) throw Error(`Encoded audio is too small: ${sns}`);
  return {source, sourceSha256: hash(source), normalizedMp3: mp3, mp3Sha256: hash(mp3),
    sns, snsBytes: fs.statSync(sns).size, snsSha256: hash(sns),
    snr, snrSha256: hash(snr), headerHex: shortHeader.toString('hex')};
}

function main() {
  const [loadingSource, themeSource] = process.argv.slice(2);
  if (!loadingSource || !themeSource) throw Error('Usage: node .\\scripts\\encode-loading-music.js LOADING_AUDIO THEME_AUDIO');
  if (hash(encoder) !== encoderSha256) throw Error('EALayer3 encoder does not match the checked v0.6.2 binary.');
  fs.mkdirSync(output, {recursive: true});
  const result = {encoderSha256, loading: encode('loading', path.resolve(loadingSource)),
    theme: encode('theme', path.resolve(themeSource))};
  const s3pe = process.env.TS3_S3PE_DIR || 'C:/Program Files/s3pe';
  const packager = path.join(output, 'create-loading-music-package.exe');
  const packageFile = path.join(output, 'TS3MultiplayerLoadingMusic.package');
  for (const name of fs.readdirSync(s3pe).filter(name => /^s3pi\..*\.dll$/i.test(name)))
    fs.copyFileSync(path.join(s3pe, name), path.join(output, name));
  run('C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe', ['/nologo', '/target:exe', `/out:${packager}`,
    `/reference:${path.join(s3pe, 's3pi.Interfaces.dll')}`,
    `/reference:${path.join(s3pe, 's3pi.Package.dll')}`,
    path.join(root, 'tools/create-loading-music-package.cs')]);
  if (fs.existsSync(packageFile) && fs.statSync(packageFile).size === 0) fs.unlinkSync(packageFile);
  if (fs.existsSync(packageFile)) throw Error(`Existing package preserved: ${packageFile}`);
  run(packager, [result.loading.sns, result.loading.snr, result.theme.sns, result.theme.snr, packageFile]);
  result.package = {file: packageFile, bytes: fs.statSync(packageFile).size, sha256: hash(packageFile)};
  fs.writeFileSync(path.join(output, 'encoding.json'), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify({loading: {snsBytes: result.loading.snsBytes, header: result.loading.headerHex},
    theme: {snsBytes: result.theme.snsBytes, header: result.theme.headerHex}, package: result.package}, null, 2));
}

try {main();} catch (error) {console.error(error.message); process.exitCode = 1;}
