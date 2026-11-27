const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const name = 'TS3MultiplayerObservation-v35.package';
// Public candidate is built from source without the separate NoIntro asset.
const source = path.join(root, 'artifacts/github-build/TS3MultiplayerObservation-no-nointro.package');
const destination = path.join(root, 'release', name);
const manifest = path.join(root, 'release', 'manifest.json');
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const bytes = fs.readFileSync(source);
fs.mkdirSync(path.dirname(destination), {recursive: true});
const previous = '172d0b967a7e7f0025494efdc3fadfb53f6b63a48c18ccee0d797a4b69342ebb';
const result = {file: `release/${name}`, bytes: bytes.length, sha256: hash(bytes),
  source: 'artifacts/github-build/TS3MultiplayerObservation-no-nointro.package', includesNoIntro: false,
  scope: 'Package compilado do mod sem NoIntro; bridge, overlay, S3MM e save nao incluidos.'};
if (fs.existsSync(manifest)) {
  const existing = JSON.parse(fs.readFileSync(manifest, 'utf8'));
  if (existing.sha256 !== previous && existing.sha256 !== result.sha256)
    throw Error('Manifesto anterior difere. Revise a release antes de substitui-lo.');
}
if (fs.existsSync(destination) && !fs.readFileSync(destination).equals(bytes)) {
  if (hash(fs.readFileSync(destination)) !== previous || !fs.existsSync(path.join(root, 'artifacts', name)))
    throw Error('O package da release difere do build local. Revise a nova versao antes de substitui-lo.');
  fs.copyFileSync(source, destination);
} else if (!fs.existsSync(destination)) fs.copyFileSync(source, destination, fs.constants.COPYFILE_EXCL);
fs.writeFileSync(manifest, JSON.stringify(result, null, 2) + '\n');
if (hash(fs.readFileSync(destination)) !== result.sha256) throw Error('Copia do package nao confere.');
console.log(`${result.file} ${result.bytes} bytes SHA-256 ${result.sha256}`);
