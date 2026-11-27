const fs = require('node:fs');

// Extract the actual method source for fixtures without duplicating a production
// branch. Ignore braces inside C# comments and ordinary/verbatim string literals.
function extractMethod(file, signature) {
  const source = fs.readFileSync(file, 'utf8');
  const start = source.indexOf(signature);
  if (start < 0) throw new Error(`Method signature not found: ${signature}`);
  let depth = 0, opened = false, state = 'code';
  for (let index = start; index < source.length; ++index) {
    const char = source[index], next = source[index + 1];
    if (state === 'line') { if (char === '\n') state = 'code'; continue; }
    if (state === 'block') { if (char === '*' && next === '/') { ++index; state = 'code'; } continue; }
    if (state === 'string' || state === 'char') {
      if (char === '\\') ++index;
      else if (char === (state === 'char' ? "'" : '"')) state = 'code';
      continue;
    }
    if (state === 'verbatim') {
      if (char === '"') { if (next === '"') ++index; else state = 'code'; }
      continue;
    }
    if (char === '/' && next === '/') { ++index; state = 'line'; continue; }
    if (char === '/' && next === '*') { ++index; state = 'block'; continue; }
    if (char === '@' && next === '"') { ++index; state = 'verbatim'; continue; }
    if (char === '"' || char === "'") { state = char === '"' ? 'string' : 'char'; continue; }
    if (char === '{') { ++depth; opened = true; }
    else if (char === '}' && opened && --depth === 0) return source.slice(start, index + 1);
  }
  throw new Error(`Unclosed method body: ${signature}`);
}

module.exports = { extractMethod };
