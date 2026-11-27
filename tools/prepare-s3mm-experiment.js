const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const directory = path.join(root, 'artifacts/s3mm-experiment');
const repository = 'sims3fiend/Sims3MonoModder';
const tag = '1.3.0-beta';
const commit = 'd363c80ac1aa02396ce6628548e22088464ceecd';
const releaseSha256 = '4a7a0d778561efcbdc53288abe76acbf787f9b0403dbe713e093e6fa8c5222b3';
const sourceFiles = {
  'S3MM.cs': 'S3MM.Helper/S3MM.cs',
  'README.md': 'README.md',
  'LICENSE': 'LICENSE',
  'mod_loader.cpp': 'src/modding/mod_loader.cpp',
  'hook_manager.cpp': 'src/modding/hook_manager.cpp',
  'mod_compiler.cpp': 'src/modding/mod_compiler.cpp',
  'dllmain.cpp': 'src/dllmain.cpp',
  'script_host_hook.cpp': 'src/core/script_host_hook.cpp',
  'config_paths.cpp': 'src/util/config_paths.cpp',
};
const sha256 = data => crypto.createHash('sha256').update(data).digest('hex');

async function fetchBytes(url) {
  const response = await fetch(url, {
    headers: {'User-Agent': 'TS3MP-S3MM-observation-experiment', Accept: 'application/vnd.github+json'},
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) throw Error(`HTTP ${response.status}: ${url}`);
  const data = Buffer.from(await response.arrayBuffer());
  if (data.length > 32 * 1024 * 1024) throw Error(`Download excede 32 MiB: ${url}`);
  return data;
}

function writeVerified(file, data) {
  if (fs.existsSync(file)) {
    if (sha256(fs.readFileSync(file)) !== sha256(data)) throw Error(`Arquivo existente diferente; preservado: ${file}`);
    return;
  }
  fs.mkdirSync(path.dirname(file), {recursive: true});
  fs.writeFileSync(file, data, {flag: 'wx'});
}

async function prepare(options = {}) {
  const manifestFile = path.join(directory, 'preparation.json');
  const previous = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')) : null;
  if (previous) {
    if (previous.commit !== commit || previous.api !== 3) throw Error('Preparacao anterior pertence a outra versao; preservada.');
    for (const item of previous.files) {
      if (sha256(fs.readFileSync(path.join(root, item.file))) !== item.sha256) throw Error(`Fonte local alterada; preservada: ${item.file}`);
    }
  }
  const upstream = path.join(directory, 'upstream');
  const rawBase = `https://raw.githubusercontent.com/${repository}/${commit}/`;
  const entries = Object.entries(sourceFiles);
  const fetched = await Promise.all(entries.map(async ([name, source]) => {
    const url = rawBase + source;
    const file = path.join(upstream, name);
    const data = fs.existsSync(file) ? fs.readFileSync(file) : await fetchBytes(url);
    return {name, source, url, file, data};
  }));
  if (!/public const int Api = 3;/.test(fetched.find(item => item.name === 'S3MM.cs').data.toString('utf8'))) {
    throw Error('Helper nao corresponde a API 3 esperada.');
  }
  for (const item of fetched) writeVerified(item.file, item.data);

  let release;
  const releaseFile = path.join(directory, 'release.json');
  if (fs.existsSync(releaseFile)) release = JSON.parse(fs.readFileSync(releaseFile, 'utf8'));
  else {
    const [releaseData, refData] = await Promise.all([
      fetchBytes(`https://api.github.com/repos/${repository}/releases/tags/${tag}`),
      fetchBytes(`https://api.github.com/repos/${repository}/git/ref/tags/${tag}`),
    ]);
    release = JSON.parse(releaseData.toString('utf8'));
    const ref = JSON.parse(refData.toString('utf8'));
    if (ref.object.type !== 'commit' || ref.object.sha !== commit) throw Error('Tag remota nao aponta para o commit fixado.');
    writeVerified(releaseFile, releaseData);
  }
  if (release.tag_name !== tag) throw Error('Release inesperada.');
  const assets = release.assets.map(asset => ({name: asset.name, url: asset.browser_download_url, size: asset.size, digest: asset.digest || null}));
  let binary = previous ? previous.binary : null;
  if (options.fetchRelease) {
    const asset = assets.find(item => item.name === 'Sims3MonoModder.asi');
    if (!asset) throw Error(`ASI direto nao encontrado. Assets disponiveis: ${assets.map(item => item.name).join(', ')}`);
    const file = path.join(directory, 'release', asset.name);
    const data = fs.existsSync(file) ? fs.readFileSync(file) : await fetchBytes(asset.url);
    const digest = sha256(data);
    if (data.length !== asset.size || digest !== releaseSha256 || (asset.digest && asset.digest !== `sha256:${digest}`)) throw Error('Tamanho/hash da release nao confere.');
    writeVerified(file, data);
    binary = {file: path.relative(root, file), bytes: data.length, sha256: digest, url: asset.url};
  }
  const manifest = {repository: `https://github.com/${repository}`, tag, commit, api: 3,
    files: fetched.map(item => ({file: path.relative(root, item.file), url: item.url, sha256: sha256(item.data)})), assets, binary,
    ...(previous && previous.reference ? {reference: previous.reference} : {})};
  if (options.reference) {
    const data = fs.readFileSync(path.resolve(options.reference));
    const destination = path.join(root, 'REFERENCIA-FERRAMENTAS-MULTIPLAYER.md');
    writeVerified(destination, data);
    manifest.reference = {file: path.relative(root, destination), sha256: sha256(data)};
  }
  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + '\n');
  console.log(`S3MM ${tag}, API 3: fontes fixadas em ${commit}.`);
  console.log(`Assets oficiais: ${assets.map(item => item.name).join(', ')}`);
  if (binary) console.log(`ASI preparado em artifacts; nenhum componente instalado no jogo. SHA-256 ${binary.sha256}`);
  return manifest;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const options = {};
  for (let index = 0; index < args.length; index++) {
    if (args[index] === '--fetch-release') options.fetchRelease = true;
    else if (args[index] === '--reference' && args[index + 1] && !args[index + 1].startsWith('--')) options.reference = args[++index];
    else throw Error('Uso: node .\\tools\\prepare-s3mm-experiment.js [--fetch-release] [--reference CAMINHO]');
  }
  prepare(options)
    .catch(error => { console.error(error.message); process.exitCode = 1; });
}

module.exports = {prepare, directory, commit, tag, releaseSha256, sha256};
