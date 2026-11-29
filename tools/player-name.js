// Player labels are displayed in the game and sent to other clients.
// The same narrow rule is enforced at the server boundary and launcher.
const allowed = /^[A-Za-zÀ-ÖØ-öø-ÿ0-9]+(?: [A-Za-zÀ-ÖØ-öø-ÿ0-9]+)*$/u;

function canonicalPlayerName(value) {
  if (typeof value !== 'string') return null;
  const result = value.normalize('NFC').trim();
  return result.length >= 2 && result.length <= 24 && allowed.test(result) ? result : null;
}

module.exports = {canonicalPlayerName};
