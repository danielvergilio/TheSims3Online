const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const configFile = path.join(root, 'multiplayer.config.json');
const input = process.argv[2];
if (!input) throw Error('Usage: node .\\scripts\\configure-loading-text.js PATH_TO_PACKAGE');
const packageFile = path.resolve(input);
const info = fs.statSync(packageFile);
if (!info.isFile() || info.size < 256 || info.size > 64 * 1024 * 1024)
  throw Error(`Invalid loading text package: ${packageFile}`);
const relative = path.relative(root, packageFile);
const value = !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative) ? relative.replaceAll('\\', '/') : packageFile;
const config = JSON.parse(fs.readFileSync(configFile, 'utf8'));
config.loadingTextPackage = value;
const next = JSON.stringify(config, null, 2) + '\n';
const temporary = `${configFile}.tmp-${process.pid}`;
try {
  fs.writeFileSync(temporary, next, {flag: 'wx'});
  JSON.parse(fs.readFileSync(temporary, 'utf8'));
  fs.renameSync(temporary, configFile);
} finally {if (fs.existsSync(temporary)) fs.unlinkSync(temporary);}
console.log(`Configured loading text package: ${value}`);
