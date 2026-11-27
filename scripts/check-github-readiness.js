const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');

const root = path.resolve(__dirname, '..');
const candidates = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {cwd: root})
  .toString('utf8').split('\0').filter(Boolean);
const problems = [];
const forbidden = /\.(?:asi|dll|exe|package|nhd|s3sa|obj|pdb|log|mdmp|dmp|bak|wire|zip|7z|pem|pfx|key)$/i;
const approvedPackage = 'release/TS3MultiplayerObservation-v35.package';
for (const relative of candidates) {
  const file = path.join(root, relative);
  const stat = fs.statSync(file);
  if (forbidden.test(relative) && relative.replaceAll('\\', '/') !== approvedPackage)
    problems.push(`${relative}: binary, generated or private extension`);
  if (stat.size > 1024 * 1024) problems.push(`${relative}: larger than 1 MiB`);
  if (!/\.(?:md|js|json|cs|cpp|c|h|xml|cmd|ps1|txt|java|csproj|cmake)$/i.test(relative) &&
      !['.gitignore', 'CMakeLists.txt'].includes(path.basename(relative))) continue;
  const content = fs.readFileSync(file, 'utf8');
  const lines = content.split(/\r?\n/);
  for (let index = 0; index < lines.length; index++) {
    if (/[\t ]+$/.test(lines[index])) problems.push(`${relative}:${index + 1}: trailing whitespace`);
  }
}
for (const relative of ['README.md', 'CONTRIBUTING.md', 'GUIA-IA-CONTRIBUIDOR.md', 'PUBLICACAO-GITHUB.md', 'SETUP-E-BUILD.md', 'GUIA-RE-ENGINE.md', 'release/README.md']) {
  const content = fs.readFileSync(path.join(root, relative), 'utf8');
  for (const match of content.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
    const target = decodeURIComponent(match[1].split('#')[0]);
    if (target && !/^https?:/i.test(target) && !fs.existsSync(path.resolve(root, path.dirname(relative), target)))
      problems.push(`${relative}: broken link ${target}`);
  }
}
JSON.parse(fs.readFileSync(path.join(root, 'multiplayer.config.example.json'), 'utf8'));
let origin = '';
try { origin = execFileSync('git', ['remote', 'get-url', 'origin'], {cwd: root, stdio: ['ignore', 'pipe', 'ignore']}).toString('utf8').trim(); }
catch { /* No remote in the unpublished preparation tree. */ }
if (origin) {
  const expectedCloneUrl = /^git@github\.com:(.+)$/.test(origin)
    ? `https://github.com/${origin.slice('git@github.com:'.length)}` : origin;
  if (!fs.readFileSync(path.join(root, 'README.md'), 'utf8').includes(`git clone ${expectedCloneUrl}`))
    problems.push('README.md: the clone command does not match the origin remote');
}
if (candidates.includes(approvedPackage)) {
  const crypto = require('node:crypto');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'release/manifest.json'), 'utf8'));
  const bytes = fs.readFileSync(path.join(root, approvedPackage));
  const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
  if (manifest.sha256 !== sha256 || manifest.bytes !== bytes.length)
    problems.push(`${approvedPackage}: manifest hash or size mismatch`);
}
console.log(`Git candidates: ${candidates.length}; ${candidates.reduce((sum, item) => sum + fs.statSync(path.join(root, item)).size, 0)} bytes.`);
if (problems.length) {
  for (const problem of problems) console.error(problem);
  process.exitCode = 1;
} else console.log('No forbidden candidate files, oversized files, trailing whitespace or broken entry-guide links.');
