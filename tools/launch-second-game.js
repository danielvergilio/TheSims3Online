const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const { resolveSave, gameArguments, multiplayerEnvironment, preparePlayerSession } = require('./game-startup');
const { ensureSessionPolicy } = require('./session-policy');
const { prepareSessionSaves } = require('./session-save');
const root = path.resolve(__dirname, '..');
const docs = path.join(root, 'artifacts/second-game/Documents');
if (!fs.existsSync(docs)) throw Error('Perfil de teste ausente');
const bin = 'C:/Program Files (x86)/Steam/steamapps/common/The Sims 3/Game/Bin';
const exe = path.join(bin, 'TS3W.exe');
ensureSessionPolicy([docs]);
const sessionDirectory = preparePlayerSession(root);
const saveManifest = path.join(sessionDirectory, 'save-manifest.json');
const save = fs.existsSync(saveManifest)
  ? resolveSave(docs, JSON.parse(fs.readFileSync(saveManifest, 'utf8')).save)
  : prepareSessionSaves(docs, [docs], resolveSave(docs), sessionDirectory);
fs.mkdirSync(path.join(docs, 'Electronic Arts', 'The Sims 3', 'Library'), {recursive:true});
console.log(`${process.env.TS3_MP_SESSION_DIR ? 'Participando da sessao compartilhada' : 'Sessao solo criada (defina TS3_MP_SESSION_DIR para participar de outra)'}: ${sessionDirectory}`);
const child = spawn(exe, gameArguments(save), {cwd: bin, detached: true, stdio: 'ignore', windowsVerbatimArguments: true, argv0: `"${exe}"`, env: multiplayerEnvironment('guest', 'Jogador 2', {TS3_TEST_DOCUMENTS: docs, TS3_MP_DOCUMENTS:docs, TS3_MP_SESSION_DIR:sessionDirectory})});
child.on('error', error => { console.error(error.message); process.exitCode = 1; });
child.on('spawn', () => { console.log(`Segunda instancia iniciada: PID ${child.pid}`); child.unref(); });
