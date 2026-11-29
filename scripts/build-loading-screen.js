const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawnSync} = require('node:child_process');

const root = path.resolve(__dirname, '..');
const imageFile = path.resolve(process.argv[2] || path.join(root, 'assets/loading-screen.png'));
const output = path.resolve(process.env.TS3_LOADING_OUTPUT_DIR || path.join(root, 'artifacts/loading-screen'));
const packageFile = path.join(output, 'TS3MultiplayerLoadingScreen.package');
const configFile = path.join(root, 'multiplayer.config.json');
const gameExecutable = fs.existsSync(configFile) ? JSON.parse(fs.readFileSync(configFile, 'utf8')).gameExecutable : null;
const gameRoot = process.argv[3] || (gameExecutable && path.resolve(path.dirname(gameExecutable), '../..'));
if (!gameRoot) throw Error('Usage: node .\\scripts\\build-loading-screen.js IMAGE.png GAME_ROOT');
const uiPackage = path.join(gameRoot, 'Game/Bin/UI/UI.package');
if (!fs.existsSync(uiPackage)) throw Error(`Game UI package not found: ${uiPackage}`);
const png = fs.readFileSync(imageFile);
if (png.length < 1024 || png.length > 32 * 1024 * 1024 || png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a')
  throw Error('Expected a PNG image smaller than 32 MiB.');
const width = png.readUInt32BE(16), height = png.readUInt32BE(20);
if (width < 512 || height < 512 || width > 4096 || height > 4096)
  throw Error(`Unexpected image dimensions: ${width}x${height}`);

fs.mkdirSync(output, {recursive: true});
const s3pe = process.env.TS3_S3PE_DIR || 'C:/Program Files/s3pe';
for (const name of fs.readdirSync(s3pe).filter(name => /^s3pi\..*\.dll$/i.test(name)))
  fs.copyFileSync(path.join(s3pe, name), path.join(output, name));
const program = path.join(output, 'create-loading-screen-package.exe');
const build = spawnSync('C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe', ['/nologo', '/target:exe', `/out:${program}`,
  `/reference:${path.join(s3pe, 's3pi.Interfaces.dll')}`,
  `/reference:${path.join(s3pe, 's3pi.Package.dll')}`,
  path.join(root, 'tools/create-loading-screen-package.cs')], {encoding: 'utf8', windowsHide: true});
if (build.error || build.status !== 0) throw Error(build.error?.message || build.stderr || build.stdout);
if (fs.existsSync(packageFile)) throw Error(`Existing package preserved: ${packageFile}`);
const run = spawnSync(program, [uiPackage, imageFile, packageFile], {encoding: 'utf8', windowsHide: true});
if (run.error || run.status !== 0) throw Error(run.error?.message || run.stderr || run.stdout);
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
console.log(`${run.stdout.trim()}\nImage: ${width}x${height}, SHA-256 ${hash(imageFile)}\nPackage: ${packageFile}, SHA-256 ${hash(packageFile)}`);
