const fs = require('node:fs');
const path = require('node:path');

// Production policy: latest version per supported edition. Steam is the only
// implemented edition; adding another requires its native bridge port/validation.
const supported = {channel: 'steam', version: '1.67.2.024037', code: '0.Steam-0.0.32'};

function readGameVersion(executable) {
  if (typeof executable !== 'string' || !executable.trim()) throw Error('Executavel do The Sims 3 ausente para verificar a versao.');
  const sku = path.join(path.dirname(path.resolve(executable)), 'skuversion.txt');
  let contents;
  try {
    const info = fs.statSync(sku);
    if (!info.isFile() || info.size > 16384) throw Error('arquivo SKU invalido');
    contents = fs.readFileSync(sku, 'utf8').replace(/^\uFEFF/, '');
  } catch (error) {
    throw Error(`Nao foi possivel verificar a versao do The Sims 3 em ${sku}: ${error.message}`);
  }
  const fields = {};
  for (const line of contents.split(/\r?\n/)) {
    const entry = /^\s*(GameVersion|Code)\s*([=:])\s*(.*?)\s*$/i.exec(line);
    if (!entry) continue;
    const key = entry[1].toLowerCase();
    if (Object.hasOwn(fields, key)) throw Error(`SKU do The Sims 3 contem campo duplicado: ${entry[1]}.`);
    if ((key === 'gameversion' && entry[2] !== '=') || (key === 'code' && entry[2] !== ':'))
      throw Error(`SKU do The Sims 3 contem campo malformado: ${entry[1]}.`);
    fields[key] = entry[3];
  }
  if (!/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,8}$/.test(fields.gameversion || '') ||
      !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/.test(fields.code || ''))
    throw Error('SKU do The Sims 3 sem GameVersion/Code validos.');
  return {channel: fields.code.startsWith('0.Steam-') ? 'steam' : 'unknown', version: fields.gameversion, code: fields.code};
}

function assertSupportedGameVersion(executable) {
  const actual = readGameVersion(executable);
  if (path.basename(executable).toLowerCase() !== 'ts3w.exe' || actual.channel !== supported.channel ||
      actual.version !== supported.version || actual.code !== supported.code) {
    const otherEdition = actual.version.startsWith('1.69.') ? ' A edicao EA 1.69 usa outra trilha e ainda nao foi validada neste multiplayer.' : '';
    throw Error(`Versao do The Sims 3 nao suportada: ${actual.version} (${actual.code}, ${path.basename(executable)}). ` +
      `Esta versao do multiplayer exige Steam ${supported.version}, Code:${supported.code}, TS3W.exe.${otherEdition}`);
  }
  return actual;
}

module.exports = {readGameVersion, assertSupportedGameVersion};
