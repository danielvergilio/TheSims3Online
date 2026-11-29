const assert = require('node:assert/strict');
const {ipv4Mapped, pcpPacket, parsePcp, mapPcp, pmpPacket, parsePmp, mapPmp, publicIPv4} = require('./direct-link/nat');
const {localGatewayAddress, serviceFromXml, mapUpnp} = require('./direct-link/upnp');
const {extractTunnelUrl} = require('./direct-link/tunnel');
const {optionsFrom, start} = require('./direct-link');

async function run() {
  let checks = 0;
  const check = (condition, message) => {assert.ok(condition, message); ++checks;};
  check(publicIPv4('8.8.8.8'), 'public IPv4 accepted');
  for (const address of ['127.0.0.1', '192.168.1.1', '100.64.1.1', '203.0.113.1', '0.0.0.0'])
    check(!publicIPv4(address), `non-public address rejected: ${address}`);
  check(localGatewayAddress('192.168.1.1') && !localGatewayAddress('8.8.8.8'), 'local gateway validation');

  const nonce = Buffer.alloc(12, 7);
  const packet = pcpPacket('192.168.1.4', 47649, 47649, 1200, nonce);
  check(packet.length === 60 && packet[0] === 2 && packet[1] === 1 && packet[36] === 6, 'PCP header');
  check(packet.readUInt16BE(40) === 47649 && packet.readUInt16BE(42) === 47649, 'PCP ports');
  check(packet.subarray(20, 24).equals(Buffer.from([192, 168, 1, 4])), 'PCP mapped IPv4');
  const pcpResponse = Buffer.from(packet);
  pcpResponse[1] = 0x81;
  pcpResponse.writeUInt32BE(900, 4);
  ipv4Mapped('8.8.8.8').copy(pcpResponse, 44);
  check(parsePcp(pcpResponse, nonce, 47649).address === '8.8.8.8', 'PCP response address');
  assert.throws(() => parsePcp(pcpResponse, Buffer.alloc(12), 47649), /Invalid PCP/); ++checks;
  const pcpLifetimes = [];
  const pcpExchange = async (_gateway, payload) => {
    const request = payload('192.168.1.4');
    pcpLifetimes.push(request.readUInt32BE(4));
    const response = Buffer.from(request);
    response[1] = 0x81;
    response.writeUInt32BE(request.readUInt32BE(4) || 0, 4);
    ipv4Mapped('8.8.8.8').copy(response, 44);
    return {response};
  };
  const pcp = await mapPcp('192.168.1.1', 47649, {exchange: pcpExchange});
  check(pcp.address === '8.8.8.8' && pcp.port === 47649, 'PCP mapping');
  await pcp.renew(); await pcp.close();
  check(pcpLifetimes.join(',') === '1200,1200,0', 'PCP lease renewal and deletion');

  const pmpRequest = pmpPacket(47649, 47649, 1200);
  check(pmpRequest.length === 12 && pmpRequest[1] === 2 && pmpRequest.readUInt16BE(4) === 47649, 'NAT-PMP packet');
  const pmpResponse = Buffer.alloc(16);
  pmpResponse[1] = 130; pmpResponse.writeUInt16BE(47649, 8);
  pmpResponse.writeUInt16BE(49123, 10); pmpResponse.writeUInt32BE(900, 12);
  check(parsePmp(pmpResponse, 47649).port === 49123, 'NAT-PMP assigned external port');
  const pmpLifetimes = [];
  const pmpExchange = async (_gateway, payload) => {
    if (payload[1] === 0) {
      const response = Buffer.alloc(12); response[1] = 128;
      Buffer.from([8, 8, 4, 4]).copy(response, 8);
      return {response};
    }
    pmpLifetimes.push(payload.readUInt32BE(8));
    const response = Buffer.from(pmpResponse);
    if (!payload.readUInt32BE(8)) {response.writeUInt16BE(0, 10); response.writeUInt32BE(0, 12);}
    return {response};
  };
  const pmp = await mapPmp('192.168.1.1', 47649, {exchange: pmpExchange});
  check(pmp.address === '8.8.4.4' && pmp.port === 49123, 'NAT-PMP mapping and address');
  await pmp.renew(); await pmp.close();
  check(pmpLifetimes.join(',') === '1200,1200,0', 'NAT-PMP lease renewal and deletion');

  const service = serviceFromXml('<root><service><serviceType>urn:schemas-upnp-org:service:WANIPConnection:1</serviceType><controlURL>/upnp/control</controlURL></service></root>', 'http://192.168.1.1/root.xml');
  check(service.controlUrl === 'http://192.168.1.1/upnp/control', 'UPnP control URL');
  assert.throws(() => serviceFromXml('<root/>', 'http://192.168.1.1/root.xml'), /no WAN/); ++checks;
  const actions = [];
  const request = async (_url, options) => {
    const action = /#(\w+)"/.exec(options.headers.SOAPAction)[1];
    actions.push(action);
    return new Response(action === 'GetExternalIPAddress' ? '<NewExternalIPAddress>8.8.8.8</NewExternalIPAddress>' : '<ok/>');
  };
  const upnp = await mapUpnp(service, '192.168.1.4', 47649, {request});
  check(upnp.address === '8.8.8.8' && upnp.port === 47649, 'UPnP mapping');
  await upnp.renew(); await upnp.close();
  check(actions.join(',') === 'AddPortMapping,GetExternalIPAddress,AddPortMapping,DeletePortMapping', 'UPnP lifecycle');

  check(optionsFrom(['--port', '0', '--method', 'pcp', '--no-firewall']).method === 'pcp', 'CLI options');
  check(extractTunnelUrl('abc.app.lhr.life tunneled with tls termination, https://abc.app.lhr.life') ===
    'https://abc.app.lhr.life', 'temporary tunnel URL parsing');
  check(extractTunnelUrl('tunneled with tls termination, https://first.app.lhr.life\n' +
    'tunneled with tls termination, https://second.app.lhr.life') === 'https://second.app.lhr.life',
  'rotated tunnel URL parsing');
  assert.throws(() => optionsFrom(['--gateway', '8.8.8.8']), /Usage/); ++checks;
  const instance = await start({port: 0, method: 'none', firewall: false});
  try {
    const valid = await fetch(`http://127.0.0.1:${instance.port}/verify/${instance.token}`);
    check(valid.status === 200 && (await valid.text()).includes('Conexão recebida'), 'HTTP verification page');
    const invalid = await fetch(`http://127.0.0.1:${instance.port}/verify/wrong`);
    check(invalid.status === 404, 'secret URL required');
  } finally {await instance.stop();}
  console.log(`Direct link: ${checks} checks passed. No router mapping or game process used.`);
}

run().catch(error => {console.error(error.stack); process.exitCode = 1;});
