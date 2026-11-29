const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const source = path.join(root, 'artifacts/references/NRaas');
const files = [];
function walk(directory, relative = '') {
  for (const entry of fs.readdirSync(directory, {withFileTypes: true})) {
    if (entry.name === '.git' || entry.isSymbolicLink()) continue;
    const child = relative ? `${relative}/${entry.name}` : entry.name;
    if (entry.isDirectory()) walk(path.join(directory, entry.name), child);
    else if (entry.isFile()) files.push(child);
  }
}
walk(source);
files.sort();
const modules = {};
for (const file of files) {
  const module = file.includes('/') ? file.split('/')[0] : '(root)';
  const item = modules[module] ??= {files: 0, csharp: 0, projects: []};
  item.files++;
  if (file.endsWith('.cs')) item.csharp++;
  if (file.endsWith('.csproj')) item.projects.push(file);
}
const commit = execFileSync('git', ['-C', source, 'rev-parse', 'HEAD'], {encoding: 'utf8', windowsHide: true}).trim();
const report = {
  repository: 'https://github.com/Chain-Reaction/NRaas', commit,
  scope: 'Complete worktree file inventory excluding .git; no claim of line-by-line semantic audit.',
  fileCount: files.length, csharpCount: files.filter(file=>file.endsWith('.cs')).length,
  moduleCount: Object.keys(modules).filter(module=>module!=='(root)').length,
  modules, files,
};
const output = path.join(root, 'artifacts/nraas-index.json');
fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
const guidePath = path.join(root, 'docs/NRAAS-REFERENCE.md');
let guideWords;
if (fs.existsSync(guidePath)) {
  const guide = fs.readFileSync(guidePath, 'utf8');
  const missing = Object.keys(modules).filter(module=>module!=='(root)'&&!guide.includes(module));
  if (missing.length) throw Error('Diretórios ausentes no guia: '+missing.join(', '));
  guideWords = guide.split(/\s+/).length;
}
console.log(JSON.stringify({commit, files:report.fileCount, csharp:report.csharpCount, modules:report.moduleCount, guideWords, output}, null, 2));
