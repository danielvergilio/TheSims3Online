const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {loadConfig} = require('./network-client');
const {assertGamesClosed} = require('./network-launcher');

const projectRoot = path.resolve(__dirname, '..');
const commit = 'd363c80ac1aa02396ce6628548e22088464ceecd';
const observerName = 'TS3MP.S3MMRoutingObserver.dll';
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

function context(options = {}) {
  const root = path.resolve(options.root || projectRoot);
  const directory = path.resolve(options.directory || path.join(root, 'artifacts/s3mm-experiment'));
  const config = options.config || loadConfig();
  if (!config.gameExecutable || !path.isAbsolute(config.gameExecutable)) throw Error('gameExecutable deve ser absoluto.');
  return {root, directory, config, receiptFile: path.join(directory, 'installation.json'),
    guard: options.assertGamesClosed || assertGamesClosed, copyFile: options.copyFile || fs.copyFileSync};
}

function assertNoLinks(file) {
  for (let current = path.resolve(file); ; current = path.dirname(current)) {
    const info = fs.lstatSync(current, {throwIfNoEntry: false});
    if (info && info.isSymbolicLink()) throw Error(`Link/junction nao permitido: ${current}`);
    if (path.dirname(current) === current) return;
  }
}

function s3mmPath(value) {
  if (typeof value !== 'string' || !path.isAbsolute(value) || path.basename(value).toLowerCase() !== 's3mm')
    throw Error('Informe --s3mm-dir com um caminho absoluto cuja ultima pasta seja S3MM.');
  const directory = path.resolve(value);
  assertNoLinks(directory);
  if (fs.existsSync(directory) && !fs.statSync(directory).isDirectory()) throw Error('S3MM deve ser um diretorio.');
  return directory;
}

function assertNoOtherMods(directory, allowedObserver) {
  function inspect(current) {
    if (!fs.existsSync(current)) return;
    assertNoLinks(current);
    if (!fs.statSync(current).isDirectory()) throw Error(`Pasta esperada: ${current}`);
    for (const entry of fs.readdirSync(current, {withFileTypes: true})) {
      const file = path.join(current, entry.name);
      if (entry.isSymbolicLink()) throw Error(`Link/junction nao permitido: ${file}`);
      if (entry.isDirectory()) inspect(file);
      else if (path.resolve(file) !== allowedObserver) throw Error(`Outro mod/script S3MM encontrado; preservado: ${file}`);
    }
  }
  for (const name of ['Mods', 'Source', 'Scripts']) inspect(path.join(directory, name));
}

function targets(ctx, directory) {
  return [path.join(path.dirname(ctx.config.gameExecutable), 'Sims3MonoModder.asi'), path.join(directory, 'Mods', observerName)];
}

function verifyFile(file, expected) {
  if (!/^[a-f0-9]{64}$/.test(expected || '')) throw Error(`SHA-256 invalido: ${file}`);
  assertNoLinks(file);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile() || hash(file) !== expected) throw Error(`Arquivo ausente ou hash diferente: ${file}`);
}

function readReceipt(ctx) {
  if (!fs.existsSync(ctx.receiptFile)) return null;
  assertNoLinks(ctx.receiptFile);
  const receipt = JSON.parse(fs.readFileSync(ctx.receiptFile, 'utf8'));
  if (receipt.version !== 1 || typeof receipt.id !== 'string' || !/^[a-f0-9-]{36}$/.test(receipt.id) || !Array.isArray(receipt.files) || receipt.files.length !== 2 ||
    !['installing', 'installed', 'rollback-incomplete', 'rolled-back', 'removing', 'removed'].includes(receipt.status))
    throw Error('Recibo S3MM invalido; nenhum arquivo sera alterado.');
  const directory = s3mmPath(receipt.s3mmDirectory);
  const expectedTargets = targets(ctx, directory);
  if (receipt.gameExecutable !== ctx.config.gameExecutable || receipt.files.some((item, index) => item.target !== expectedTargets[index] || typeof item.created !== 'boolean' || !/^[a-f0-9]{64}$/.test(item.sha256 || '')))
    throw Error('Recibo nao corresponde aos destinos configurados; preservado.');
  return receipt;
}

function saveReceipt(ctx, receipt, initial = false) {
  if (initial) {
    // Reserve ownership exclusively so two installers cannot replace each other's plan.
    fs.writeFileSync(ctx.receiptFile, JSON.stringify(receipt, null, 2) + '\n', {flag: 'wx'});
    return;
  }
  const temporary = `${ctx.receiptFile}.${receipt.id}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(receipt, null, 2) + '\n', {flag: 'wx'});
  try {fs.renameSync(temporary, ctx.receiptFile);} catch (error) {fs.unlinkSync(temporary); throw error;}
}

function archiveReceipt(ctx, receipt) {
  const destination = path.join(ctx.directory, `installation.${receipt.id}.${receipt.status}.json`);
  if (fs.existsSync(destination)) {
    if (hash(destination) !== hash(ctx.receiptFile)) throw Error('Historico preexistente difere; preservado.');
  } else fs.copyFileSync(ctx.receiptFile, destination, fs.constants.COPYFILE_EXCL);
  fs.unlinkSync(ctx.receiptFile);
  return destination;
}

function inputs(ctx) {
  const preparation = JSON.parse(fs.readFileSync(path.join(ctx.directory, 'preparation.json'), 'utf8'));
  const build = JSON.parse(fs.readFileSync(path.join(ctx.directory, 'build.json'), 'utf8'));
  if (preparation.api !== 3 || build.api !== 3 || preparation.commit !== commit || build.commit !== commit)
    throw Error('Experimento requer a release fixada S3MM API 3.');
  function manifestPath(item) {
    if (!item || typeof item.file !== 'string') throw Error('Arquivo ausente no manifesto.');
    const file = path.resolve(ctx.root, item.file);
    const relative = path.relative(ctx.root, file);
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw Error('Arquivo do manifesto esta fora do projeto.');
    verifyFile(file, item.sha256);
    return file;
  }
  const binary = preparation.binary;
  const binaryFile = manifestPath(binary);
  if (binaryFile !== path.join(ctx.directory, 'release/Sims3MonoModder.asi')) throw Error('Binario inesperado no manifesto.');
  if (!Array.isArray(build.files)) throw Error('Lista de arquivos de build ausente.');
  const observerFile = path.join(ctx.directory, 'build', observerName);
  const observer = build.files.find(item => path.resolve(ctx.root, item.file) === observerFile);
  if (!observer) throw Error('Observer ausente no manifesto de build.');
  for (const item of build.files) manifestPath(item);
  return [{source: binaryFile, sha256: binary.sha256}, {source: observerFile, sha256: observer.sha256}];
}

function status(options = {}) {
  const ctx = context(options);
  const receipt = readReceipt(ctx);
  if (!receipt) return {status: 'not-installed', receipt: ctx.receiptFile};
  const files = receipt.files.map(item => ({target: item.target, owned: item.created,
    present: fs.existsSync(item.target), matches: fs.existsSync(item.target) && fs.lstatSync(item.target).isFile() && hash(item.target) === item.sha256}));
  return {status: receipt.status, consistent: receipt.status === 'installed' && files.every(item => item.owned && item.matches),
    s3mmDirectory: receipt.s3mmDirectory, receipt: ctx.receiptFile, files};
}

function install(options = {}) {
  const ctx = context(options);
  const directory = s3mmPath(options.s3mmDirectory);
  const previous = readReceipt(ctx);
  if (previous) {
    assertNoOtherMods(directory, previous.files[1].target);
    if (previous.s3mmDirectory === directory && status(options).consistent) return {...status(options), alreadyInstalled: true};
    throw Error('Existe recibo de outra instalacao ou estado incompleto. Inspecione --status e remova com --remove.');
  }
  const planned = inputs(ctx).map((item, index) => ({...item, target: targets(ctx, directory)[index], created: false}));
  assertNoOtherMods(directory);
  for (const item of planned) {
    assertNoLinks(item.target);
    if (fs.existsSync(item.target)) throw Error(`Componente preexistente; preservado: ${item.target}`);
  }
  if (!fs.existsSync(ctx.config.gameExecutable) || !fs.statSync(ctx.config.gameExecutable).isFile()) throw Error('Executavel configurado nao encontrado.');
  assertNoLinks(ctx.directory);
  // The startup guard runs before the first mutation, including the receipt.
  ctx.guard();
  const receipt = {version: 1, id: crypto.randomUUID(), status: 'installing', gameExecutable: ctx.config.gameExecutable,
    s3mmDirectory: directory, createdAt: new Date().toISOString(), files: planned};
  fs.mkdirSync(ctx.directory, {recursive: true});
  saveReceipt(ctx, receipt, true);
  try {
    for (const item of planned) {
      fs.mkdirSync(path.dirname(item.target), {recursive: true});
      ctx.copyFile(item.source, item.target, fs.constants.COPYFILE_EXCL);
      item.created = true;
      verifyFile(item.target, item.sha256);
      saveReceipt(ctx, receipt);
    }
    receipt.status = 'installed';
    saveReceipt(ctx, receipt);
    return status(options);
  } catch (error) {
    const problems = [];
    for (const item of planned.filter(item => item.created).reverse()) {
      try {verifyFile(item.target, item.sha256); fs.unlinkSync(item.target); item.created = false;}
      catch (rollbackError) {problems.push(rollbackError.message);}
    }
    receipt.status = problems.length ? 'rollback-incomplete' : 'rolled-back';
    receipt.error = error.message;
    receipt.rollbackErrors = problems;
    saveReceipt(ctx, receipt);
    if (!problems.length) archiveReceipt(ctx, receipt);
    throw Error(`Instalacao falhou: ${error.message}${problems.length ? '; rollback incompleto: ' + problems.join('; ') : '; arquivos criados removidos.'}`);
  }
}

function remove(options = {}) {
  const ctx = context(options);
  const receipt = readReceipt(ctx);
  if (!receipt) return {status: 'not-installed'};
  for (const item of receipt.files) {
    if (!fs.existsSync(item.target)) continue;
    if (!item.created) throw Error(`Arquivo sem propriedade confirmada; preservado: ${item.target}`);
    verifyFile(item.target, item.sha256);
  }
  ctx.guard();
  receipt.status = 'removing';
  saveReceipt(ctx, receipt);
  for (const item of receipt.files) {
    if (item.created && fs.existsSync(item.target)) {verifyFile(item.target, item.sha256); fs.unlinkSync(item.target);}
    item.created = false;
    saveReceipt(ctx, receipt);
  }
  receipt.status = 'removed';
  receipt.removedAt = new Date().toISOString();
  saveReceipt(ctx, receipt);
  return {status: 'removed', history: archiveReceipt(ctx, receipt)};
}

function main(args = process.argv.slice(2)) {
  const actions = args.filter(arg => ['--status', '--install', '--remove'].includes(arg));
  if (actions.length !== 1) throw Error('Uso: --status | --install --s3mm-dir CAMINHO_ABSOLUTO_S3MM | --remove');
  let s3mmDirectory;
  for (let index = 0; index < args.length; index++) {
    if (args[index] === '--s3mm-dir') {s3mmDirectory = args[++index]; if (!s3mmDirectory) throw Error('Falta caminho de --s3mm-dir.');}
    else if (!actions.includes(args[index])) throw Error(`Argumento desconhecido: ${args[index]}`);
  }
  if (actions[0] !== '--install' && s3mmDirectory !== undefined) throw Error('--s3mm-dir somente se aplica a --install.');
  const result = actions[0] === '--install' ? install({s3mmDirectory}) : actions[0] === '--remove' ? remove() : status();
  console.log(JSON.stringify(result, null, 2));
  return result;
}

if (require.main === module) {try {main();} catch (error) {console.error(error.message); process.exitCode = 1;}}
module.exports = {install, remove, status, main};
