const dgram = require('node:dgram');
const crypto = require('node:crypto');
const net = require('node:net');

const BLOCKED = new net.BlockList();
for (const [address, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24],
  ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4],
  ['240.0.0.0', 4],
]) BLOCKED.addSubnet(address, bits, 'ipv4');

function publicIPv4(value) {
  return net.isIP(value) === 4 && !BLOCKED.check(value, 'ipv4');
}

function ipv4Mapped(address) {
  if (net.isIP(address) !== 4) throw Error('Expected an IPv4 address.');
  const result = Buffer.alloc(16);
  result[10] = 0xff; result[11] = 0xff;
  address.split('.').forEach((octet, index) => {result[12 + index] = Number(octet);});
  return result;
}

function fromPcpAddress(bytes) {
  if (bytes.length !== 16 || !bytes.subarray(0, 10).equals(Buffer.alloc(10)) ||
      bytes[10] !== 0xff || bytes[11] !== 0xff) return null;
  return [...bytes.subarray(12, 16)].join('.');
}

async function udpRequest(host, payload, {port = 5351, timeout = 900, accept = () => true} = {}) {
  const socket = dgram.createSocket('udp4');
  try {
    await new Promise((resolve, reject) => {
      socket.once('error', reject);
      socket.connect(port, host, error => {socket.off('error', reject); error ? reject(error) : resolve();});
    });
    const localAddress = socket.address().address;
    const message = typeof payload === 'function' ? payload(localAddress) : payload;
    const response = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {cleanup(); reject(Error('Gateway did not respond.'));}, timeout);
      function cleanup() {clearTimeout(timer); socket.off('message', receive); socket.off('error', fail);}
      function fail(error) {cleanup(); reject(error);}
      function receive(bytes) {if (accept(bytes, message)) {cleanup(); resolve(bytes);}}
      socket.on('message', receive); socket.once('error', fail);
      socket.send(message, error => {if (error) fail(error);});
    });
    return {response, localAddress};
  } finally {socket.close();}
}

function pcpPacket(localAddress, internalPort, externalPort, lifetime, nonce) {
  const packet = Buffer.alloc(60);
  packet[0] = 2; packet[1] = 1;
  packet.writeUInt32BE(lifetime, 4);
  ipv4Mapped(localAddress).copy(packet, 8);
  nonce.copy(packet, 24);
  packet[36] = 6;
  packet.writeUInt16BE(internalPort, 40);
  packet.writeUInt16BE(externalPort, 42);
  return packet;
}

function parsePcp(response, nonce, internalPort) {
  if (response.length < 60 || response[0] !== 2 || response[1] !== 0x81 ||
      !response.subarray(24, 36).equals(nonce) || response[36] !== 6 ||
      response.readUInt16BE(40) !== internalPort) throw Error('Invalid PCP MAP response.');
  if (response[3] !== 0) throw Error(`PCP MAP rejected: ${response[3]}.`);
  const address = fromPcpAddress(response.subarray(44, 60));
  const port = response.readUInt16BE(42);
  const lifetime = response.readUInt32BE(4);
  if (!address || !port || !lifetime) throw Error('PCP returned no usable IPv4 mapping.');
  return {address, port, lifetime};
}

async function mapPcp(gateway, internalPort, {externalPort = internalPort, lifetime = 1200, exchange = udpRequest} = {}) {
  const nonce = crypto.randomBytes(12);
  const {response} = await exchange(gateway, local => pcpPacket(local, internalPort, externalPort, lifetime, nonce), {
    accept: bytes => bytes.length >= 60 && bytes[0] === 2 && bytes[1] === 0x81 && bytes.subarray(24, 36).equals(nonce),
  });
  const mapping = {...parsePcp(response, nonce, internalPort), method: 'PCP'};
  mapping.renew = async () => {
    const next = await mapPcpWithNonce(gateway, internalPort, mapping.port, lifetime, nonce, exchange);
    mapping.address = next.address; mapping.port = next.port; mapping.lifetime = next.lifetime;
    return next;
  };
  mapping.close = () => mapPcpWithNonce(gateway, internalPort, mapping.port, 0, nonce, exchange).catch(() => {});
  return mapping;
}

async function mapPcpWithNonce(gateway, internalPort, externalPort, lifetime, nonce, exchange) {
  const {response} = await exchange(gateway, local => pcpPacket(local, internalPort, externalPort, lifetime, nonce), {
    accept: bytes => bytes.length >= 60 && bytes[0] === 2 && bytes[1] === 0x81 && bytes.subarray(24, 36).equals(nonce),
  });
  if (!lifetime) return;
  return parsePcp(response, nonce, internalPort);
}

function pmpPacket(internalPort, externalPort, lifetime) {
  const packet = Buffer.alloc(12);
  packet[1] = 2;
  packet.writeUInt16BE(internalPort, 4);
  packet.writeUInt16BE(externalPort, 6);
  packet.writeUInt32BE(lifetime, 8);
  return packet;
}

function parsePmp(response, internalPort) {
  if (response.length < 16 || response[0] !== 0 || response[1] !== 130 ||
      response.readUInt16BE(8) !== internalPort) throw Error('Invalid NAT-PMP response.');
  if (response.readUInt16BE(2) !== 0) throw Error(`NAT-PMP rejected: ${response.readUInt16BE(2)}.`);
  const port = response.readUInt16BE(10), lifetime = response.readUInt32BE(12);
  if (!port || !lifetime) throw Error('NAT-PMP returned no usable mapping.');
  return {port, lifetime};
}

async function mapPmp(gateway, internalPort, {externalPort = internalPort, lifetime = 1200, exchange = udpRequest} = {}) {
  const map = await exchange(gateway, pmpPacket(internalPort, externalPort, lifetime), {
    accept: bytes => bytes.length >= 16 && bytes[0] === 0 && bytes[1] === 130 && bytes.readUInt16BE(8) === internalPort,
  });
  const mapped = parsePmp(map.response, internalPort);
  let addressReply;
  try {
    addressReply = await exchange(gateway, Buffer.from([0, 0]), {
      accept: bytes => bytes.length >= 12 && bytes[0] === 0 && bytes[1] === 128,
    });
  } catch (error) {
    await exchange(gateway, pmpPacket(internalPort, 0, 0), {accept: bytes => bytes.length >= 16 && bytes[1] === 130}).catch(() => {});
    throw error;
  }
  if (addressReply.response.readUInt16BE(2) !== 0) {
    await exchange(gateway, pmpPacket(internalPort, 0, 0), {accept: bytes => bytes.length >= 16 && bytes[1] === 130}).catch(() => {});
    throw Error('NAT-PMP external address request failed.');
  }
  const address = [...addressReply.response.subarray(8, 12)].join('.');
  const mapping = {address, ...mapped, method: 'NAT-PMP'};
  mapping.renew = async () => {
    const next = parsePmp((await exchange(gateway, pmpPacket(internalPort, mapping.port, lifetime), {
      accept: bytes => bytes.length >= 16 && bytes[1] === 130 && bytes.readUInt16BE(8) === internalPort,
    })).response, internalPort);
    mapping.port = next.port; mapping.lifetime = next.lifetime;
    return next;
  };
  mapping.close = () => exchange(gateway, pmpPacket(internalPort, 0, 0), {
      accept: bytes => bytes.length >= 16 && bytes[1] === 130 && bytes.readUInt16BE(8) === internalPort,
    }).catch(() => {});
  return mapping;
}

module.exports = {publicIPv4, ipv4Mapped, fromPcpAddress, udpRequest, pcpPacket, parsePcp, mapPcp,
  pmpPacket, parsePmp, mapPmp};
