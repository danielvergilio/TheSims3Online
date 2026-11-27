function hash(name) {
  let n = 14695981039346656037n;
  for (const c of Buffer.from(name.toLowerCase())) n = ((n * 1099511628211n) ^ BigInt(c)) & 0xffffffffffffffffn;
  return n.toString(16).padStart(16, '0').toUpperCase();
}
for (const name of ['TS3BuildStateMVP.Bootstrap', 'TS3MultiplayerObservation.Bootstrap']) console.log(`${name} ${hash(name)}`);
