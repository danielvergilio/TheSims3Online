// Fail-closed structural gate for EA-exported player-state DBPF packages.
// This is deliberately narrower than a general Sims 3 package parser.
const allowedTypes = new Set([
  0xb4dd716b, // exported household metadata
  0x0341acc9, 0x033a1435, 0x025ed6f4,
  0x05ed1226, 0x062853a8,
]);

function invalid(reason) {throw Error(`player-package-rejected:${reason}`);}

function validatePlayerPackage(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 128 || bytes.length > 2 * 1024 * 1024)
    invalid('size');
  if (bytes.toString('ascii', 0, 4) !== 'DBPF' || bytes.readUInt32LE(4) !== 2)
    invalid('format');
  const count = bytes.readUInt32LE(0x24), indexSize = bytes.readUInt32LE(0x2c);
  const indexOffset = bytes.readUInt32LE(0x40);
  if (count < 1 || count > 256 || indexSize !== 4 + count * 32 ||
      indexOffset < 96 || indexOffset + indexSize !== bytes.length ||
      bytes.readUInt32LE(indexOffset) !== 0)
    invalid('index');
  const resources = new Set(), spans = [];
  let totalExpanded = 0, household = 0;
  for (let index = 0; index < count; index++) {
    const at = indexOffset + 4 + index * 32;
    const type = bytes.readUInt32LE(at), group = bytes.readUInt32LE(at + 4);
    const instance = bytes.toString('hex', at + 8, at + 16);
    const offset = bytes.readUInt32LE(at + 16);
    const storedField = bytes.readUInt32LE(at + 20);
    const stored = storedField & 0x7fffffff;
    const expanded = bytes.readUInt32LE(at + 24);
    const flags = bytes.readUInt32LE(at + 28);
    if (!allowedTypes.has(type) ||
        !((type === 0x05ed1226 && group === 0x00283095) ||
          (type === 0x033a1435) || (type !== 0x05ed1226 && group === 0)))
      invalid('resource-type');
    if (flags !== 0x0001ffff || stored < 1 || expanded < 1 || expanded > 1024 * 1024 ||
        offset < 96 || offset + stored > indexOffset ||
        ((storedField >>> 31) === 0 && stored !== expanded))
      invalid('resource-bound');
    const key = `${type}:${group}:${instance}`;
    if (resources.has(key)) invalid('duplicate-resource');
    resources.add(key);
    spans.push([offset, offset + stored]);
    totalExpanded += expanded;
    if (totalExpanded > 4 * 1024 * 1024) invalid('expanded-size');
    if (type === 0xb4dd716b) household++;
  }
  if (!household || household > 8) invalid('household-count');
  spans.sort((a, b) => a[0] - b[0]);
  for (let index = 1; index < spans.length; index++)
    if (spans[index][0] < spans[index - 1][1]) invalid('overlapping-resources');
  return {resources: count, expandedBytes: totalExpanded};
}

module.exports = {validatePlayerPackage};
