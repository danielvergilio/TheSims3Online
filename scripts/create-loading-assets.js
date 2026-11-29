const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawnSync} = require('node:child_process');

const root = path.resolve(__dirname, '..');
const configFile = path.join(root, 'multiplayer.config.json');
const usage = `Usage (run from the repository root):
  node .\\scripts\\create-loading-assets.js music LOADING_AUDIO THEME_AUDIO [--no-configure]
  node .\\scripts\\create-loading-assets.js image IMAGE [GAME_ROOT_OR_TS3W.exe] [--no-configure]
  node .\\scripts\\create-loading-assets.js text [GAME_ROOT_OR_TS3W.exe] [CAPTIONS_JSON] [--no-configure]

Music accepts audio formats supported by FFmpeg. Images accept PNG, JPEG, WebP,
BMP, TIFF, or GIF; non-PNG images are converted to PNG without resizing.
Each run creates a new ignored output directory. If multiplayer.config.json
exists, the new package is selected for the next client/server session.
Set TS3_S3PE_DIR or TS3_FFMPEG when those tools are outside their default paths.`;

function run(command, args, env = process.env) {
  const result = spawnSync(command, args, {cwd: root, env, encoding: 'utf8', windowsHide: true,
    maxBuffer: 4 * 1024 * 1024});
  if (result.error || result.status !== 0)
    throw Error(`${path.basename(command)} failed: ${result.error?.message || result.stderr || result.stdout || result.status}`);
  if (result.stdout) process.stdout.write(result.stdout);
}

function inputFile(value) {
  const file = path.resolve(value);
  const stat = fs.statSync(file);
  if (!stat.isFile() || stat.size === 0 || stat.size > 64 * 1024 * 1024)
    throw Error(`Expected a nonempty local file smaller than 64 MiB: ${file}`);
  return file;
}

function gameRoot(value) {
  let location = value;
  if (!location && fs.existsSync(configFile))
    location = JSON.parse(fs.readFileSync(configFile, 'utf8')).gameExecutable;
  if (!location) throw Error('Supply GAME_ROOT or run multiplayer setup first.');
  location = path.resolve(location);
  if (/\.exe$/i.test(location)) location = path.resolve(path.dirname(location), '../..');
  if (!fs.existsSync(path.join(location, 'Game/Bin/UI/UI.package')))
    throw Error(`Game UI package not found under ${location}`);
  return location;
}

function main(args = process.argv.slice(2)) {
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    console.log(usage);
    return;
  }
  const configure = !args.includes('--no-configure');
  args = args.filter(value => value !== '--no-configure');
  const [kind, ...inputs] = args;
  if (!['music', 'image', 'text'].includes(kind)) throw Error(usage);
  if ((kind === 'music' && inputs.length !== 2) ||
      (kind === 'image' && (inputs.length < 1 || inputs.length > 2)) ||
      (kind === 'text' && inputs.length > 2)) throw Error(usage);
  const output = path.join(root, 'artifacts', 'loading-assets',
    `${new Date().toISOString().replace(/[:.]/g, '-')}-${kind}-${crypto.randomBytes(3).toString('hex')}`);
  fs.mkdirSync(output, {recursive: true});
  const env = {...process.env, TS3_LOADING_OUTPUT_DIR: output};
  let packageFile, configureScript;
  if (kind === 'music') {
    const sources = inputs.map(inputFile);
    run(process.execPath, [path.join(__dirname, 'download-ealayer3.js')], env);
    run(process.execPath, [path.join(__dirname, 'encode-loading-music.js'), ...sources], env);
    packageFile = path.join(output, 'TS3MultiplayerLoadingMusic.package');
    configureScript = 'configure-loading-music.js';
  } else if (kind === 'image') {
    const source = inputFile(inputs[0]);
    const installation = gameRoot(inputs[1]);
    const formats = new Set(['.png', '.jpg', '.jpeg', '.webp', '.bmp', '.tif', '.tiff', '.gif']);
    if (!formats.has(path.extname(source).toLowerCase())) throw Error(`Unsupported image format: ${source}`);
    let png = source;
    if (path.extname(source).toLowerCase() !== '.png') {
      png = path.join(output, 'loading-screen.png');
      run(env.TS3_FFMPEG || 'ffmpeg.exe', ['-hide_banner', '-loglevel', 'error', '-i', source,
        '-map', '0:v:0', '-frames:v', '1', '-pix_fmt', 'rgba', png], env);
    }
    run(process.execPath, [path.join(__dirname, 'build-loading-screen.js'), png, installation], env);
    packageFile = path.join(output, 'TS3MultiplayerLoadingScreen.package');
    configureScript = 'configure-loading-screen.js';
  } else {
    const installation = gameRoot(inputs[0]);
    const captions = inputFile(inputs[1] || path.join(root, 'loading-text.json'));
    run(process.execPath, [path.join(__dirname, 'build-loading-text.js'), installation, captions], env);
    packageFile = path.join(output, 'TS3MultiplayerLoadingText.package');
    configureScript = 'configure-loading-text.js';
  }
  if (!fs.existsSync(packageFile) || fs.statSync(packageFile).size < 100)
    throw Error(`Builder did not produce the package: ${packageFile}`);
  if (configure && fs.existsSync(configFile))
    run(process.execPath, [path.join(__dirname, configureScript), packageFile], env);
  else console.log(`Package ready; select it after multiplayer setup: ${packageFile}`);
  console.log(`Output directory: ${output}`);
}

if (require.main === module) {
  try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}

module.exports = {main, gameRoot};
