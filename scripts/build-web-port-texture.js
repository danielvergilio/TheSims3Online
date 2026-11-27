const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const game = 'C:/Program Files (x86)/Steam/steamapps/common/The Sims 3';
const data = path.join(game, 'GameData/Shared/Packages');
const outputDir = path.join(root, 'artifacts/web-port');
const extractor = path.join(outputDir, 'extract-web-port-texture.exe');
const texture = path.join(outputDir, 'first-texture.dds');
const compiler = 'C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe';
const s3pe = 'C:/Program Files/s3pe';

fs.mkdirSync(outputDir, { recursive: true });
for (const name of fs.readdirSync(s3pe).filter(name => /^s3pi\..*\.dll$/i.test(name))) {
  fs.copyFileSync(path.join(s3pe, name), path.join(outputDir, name));
}
const compile = spawnSync(compiler, [
  '/nologo', '/target:exe', `/out:${extractor}`,
  `/reference:${path.join(s3pe, 's3pi.Interfaces.dll')}`,
  `/reference:${path.join(s3pe, 's3pi.Package.dll')}`,
  path.join(root, 'tools/extract-web-port-texture.cs'),
], { stdio: 'inherit', windowsHide: true });
if (compile.status !== 0) process.exit(compile.status || 1);

for (const name of ['FullBuild0.package', 'FullBuild1.package', 'FullBuild2.package']) {
  const packagePath = path.join(data, name);
  const run = spawnSync(extractor, [packagePath, texture], { encoding: 'utf8', windowsHide: true, maxBuffer: 1024 * 1024 });
  if (run.status === 0) {
    const metadata = { sourcePackage: name, sourceGame: game, extraction: run.stdout.trim(), texture };
    fs.writeFileSync(path.join(outputDir, 'texture.json'), `${JSON.stringify(metadata, null, 2)}\n`);
    process.stdout.write(`${JSON.stringify(metadata, null, 2)}\n`);
    process.exit(0);
  }
  process.stderr.write(`${name}: ${run.stderr || run.error?.message || `exit ${run.status}`}\n`);
}
process.exit(1);
