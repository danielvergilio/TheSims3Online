const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const configFile = path.join(root, 'multiplayer.config.json');
const input = process.argv[2];
if (!input) throw Error('Usage: node .\\scripts\\configure-loading-screen.js PATH_TO_PACKAGE');
const packageFile = path.resolve(input);
const info = fs.statSync(packageFile);
if (!info.isFile() || info.size < 1024 || info.size > 64 * 1024 * 1024)
  throw Error(`Invalid loading screen package: ${packageFile}`);
const relative = path.relative(root, packageFile);
const value = !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative) ? relative.replaceAll('\\', '/') : packageFile;
const config = JSON.parse(fs.readFileSync(configFile, 'utf8'));
config.loadingScreenPackage = value;
const next = JSON.stringify(config, null, 2) + '\n';
const temporary = `${configFile}.tmp-${process.pid}`;
try {
  fs.writeFileSync(temporary, next, {flag: 'wx'});
  JSON.parse(fs.readFileSync(temporary, 'utf8'));
  fs.renameSync(temporary, configFile);
} finally {if (fs.existsSync(temporary)) fs.unlinkSync(temporary);}
console.log(`Configured loading screen package: ${value}`);
