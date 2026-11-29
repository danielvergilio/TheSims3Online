// Starts a normal new game with base-game content and a disposable Documents profile.
// Keep this process open until TS3 exits so the previously installed bridge is restored.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawn, execFileSync} = require('node:child_process');
const {loadConfig} = require('./network-client');
const {assertSupportedGameVersion} = require('./game-version-policy');
const {createRuntimeProfile} = require('./runtime-profile');

async function main() {
  const config = loadConfig();
  assertSupportedGameVersion(config.gameExecutable);
  const listing = execFileSync('tasklist.exe', ['/FI', 'IMAGENAME eq TS3W.exe', '/FO', 'CSV', '/NH'], {encoding: 'utf8'});
  if (/"TS3W\.exe"/i.test(listing)) throw Error('Feche o TS3W antes de preparar o save base.');

  const root = path.resolve(__dirname, '..');
  const sourceBridge = path.join(root, 'artifacts/native/TS3RingBridge.asi');
  const targetBridge = path.join(path.dirname(config.gameExecutable), 'TS3RingBridge.asi');
  const packageSource = path.join(root, 'artifacts/baseline-preparation.package');
  for (const file of [sourceBridge, targetBridge, packageSource]) {
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw Error(`Componente ausente: ${file}`);
  }
  const profile = createRuntimeProfile(config.documents, {packageSource});
  profile.verify();
  const backupDirectory = path.join(root, 'artifacts/baseline-preparation', crypto.randomUUID());
  fs.mkdirSync(backupDirectory, {recursive: true});
  const backupBridge = path.join(backupDirectory, 'TS3RingBridge.asi.previous');
  fs.copyFileSync(targetBridge, backupBridge, fs.constants.COPYFILE_EXCL);
  fs.copyFileSync(sourceBridge, targetBridge);

  const env = {...process.env};
  for (const key of Object.keys(env)) if (key.startsWith('TS3_MP_') || key === 'TS3_AUTOLOAD_SAVE' || key === 'TS3_TRACE_ONLY') delete env[key];
  Object.assign(env, {
    TS3_TEST_DOCUMENTS: profile.documents,
    TS3_MP_DOCUMENTS: profile.documents,
    TS3_MP_PREPARE_BASE: '1',
    TS3_MP_BASE_ONLY: '1',
  });
  console.log(`Documentos temporarios: ${profile.documents}`);
  console.log('Abra Sunset Valley como um jogo novo, crie uma familia provisoria de um Sim e entre no Modo Vivido.');
  console.log('Espere o aviso "Limpeza concluida", salve como um novo jogo e feche o TS3 normalmente.');
  let child;
  try {
    child = spawn(config.gameExecutable, ['-w', '-disablestoryprogression', '-tutorial:off', '-tutorialIntro:off'], {
      cwd: path.dirname(config.gameExecutable), env, stdio: 'ignore', windowsVerbatimArguments: true,
      argv0: `"${config.gameExecutable}"`,
    });
    await new Promise((resolve, reject) => {child.once('spawn', resolve); child.once('error', reject);});
    console.log(`TS3 iniciado: PID ${child.pid}.`);
    await new Promise((resolve, reject) => {child.once('exit', resolve); child.once('error', reject);});
  } finally {
    // The old bridge remains available in artifacts if the process is interrupted.
    if (!child || !child.pid || child.exitCode !== null) fs.copyFileSync(backupBridge, targetBridge);
    console.log(`Perfil de preparacao preservado: ${profile.gameDirectory}`);
    console.log(`Ponte anterior guardada em: ${backupBridge}`);
  }
  const logFile = path.join(profile.gameDirectory, 'TS3MultiplayerObservation.log');
  const log = fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8') : '';
  const saves = path.join(profile.gameDirectory, 'Saves');
  const candidates = fs.readdirSync(saves, {withFileTypes: true})
    .filter(entry => entry.isDirectory() && /\.sims3$/i.test(entry.name)).map(entry => entry.name);
  console.log(`Limpeza confirmada no log: ${log.includes('baseline preparation cleanup complete')}.`);
  console.log(`Saves no perfil temporario: ${candidates.length ? candidates.join(', ') : '(nenhum)'}.`);
}

if (require.main === module) main().catch(error => {console.error(error.stack || error.message); process.exitCode = 1;});
