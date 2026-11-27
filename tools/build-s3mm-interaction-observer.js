const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {directory, commit, sha256} = require('./prepare-s3mm-experiment');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'artifacts/s3mm-interaction-observer');
const references = path.join(root, 'artifacts/references');
const source = path.join(root, 'probe/S3MMInteractionObserver.cs');
const il = fs.readFileSync(path.join(root, 'artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il'), 'utf8');
const target = '.method /*060000BE*/ public hidebysig instance bool \r\n          RunInteractionWithoutCleanup() cil managed';
if (!il.includes(target) || !il.includes('call       instance bool Sims3.Gameplay.Interactions.InteractionInstance/*02000003*/::RunInteractionWithoutCleanup() /* 060000BE */'))
  throw Error('Assinatura/caminho de RunInteractionWithoutCleanup nao conferem com o IL EA local.');

const preparation = JSON.parse(fs.readFileSync(path.join(directory, 'preparation.json'), 'utf8'));
if (preparation.api !== 3 || preparation.commit !== commit) throw Error('Preparacao S3MM API 3 ausente ou diferente.');
for (const item of preparation.files)
  if (sha256(fs.readFileSync(path.join(root, item.file))) !== item.sha256) throw Error('Fonte S3MM upstream alterada: ' + item.file);

fs.mkdirSync(output, {recursive: true});
const compiler = 'C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe';
function compile(args) {
  const result = spawnSync(compiler, ['/nologo', '/noconfig', '/target:library', '/platform:x86', '/nostdlib+', ...args], {cwd: root, encoding: 'utf8'});
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error('Compilacao falhou: ' + result.status);
}
const helper = path.join(output, 'S3MM.Helper.dll');
const observer = path.join(output, 'TS3MP.S3MMInteractionObserver.dll');
compile(['/reference:' + path.join(references, 'mscorlib.dll'), '/out:' + helper,
  path.join(directory, 'upstream/S3MM.cs')]);
compile(['/reference:' + path.join(references, 'mscorlib.dll'), '/reference:' + path.join(references, 'SimIFace.dll'),
  '/reference:' + path.join(references, 'Sims3GameplaySystems.dll'), '/reference:' + path.join(references, 'UI.dll'),
  '/reference:' + helper,
  '/out:' + observer, source]);
const result = {api: 3, commit, target: 'Sims3.Gameplay.Interactions.InteractionInstance:RunInteractionWithoutCleanup',
  targetToken: '0x060000BE', installed: false,
  files: [source, helper, observer].map(file => ({file: path.relative(root, file), sha256: sha256(fs.readFileSync(file))}))};
fs.writeFileSync(path.join(output, 'build.json'), JSON.stringify(result, null, 2) + '\n');
console.log('Observer compilado sem instalacao no jogo:', observer);
