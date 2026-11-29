const dgram = require('node:dgram');
const net = require('node:net');
const {publicIPv4} = require('./nat');

function localGatewayAddress(address) {
  if (net.isIP(address) !== 4 || publicIPv4(address)) return false;
  const parts = address.split('.').map(Number);
  return parts[0] === 10 || parts[0] === 192 && parts[1] === 168 ||
    parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31 ||
    parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127;
}

async function discover({timeout = 1800} = {}) {
  const socket = dgram.createSocket('udp4');
  const locations = new Set();
  try {
    await new Promise((resolve, reject) => {
      socket.once('error', reject);
      socket.bind(0, () => {socket.off('error', reject); resolve();});
    });
    socket.on('message', bytes => {
      const match = /^location:\s*(\S+)/im.exec(bytes.toString('utf8'));
      if (!match) return;
      try {
        const url = new URL(match[1]);
        if (url.protocol === 'http:' && localGatewayAddress(url.hostname)) locations.add(url.href);
      } catch { /* Ignore malformed advertisements. */ }
    });
    for (const target of ['urn:schemas-upnp-org:device:InternetGatewayDevice:1',
      'urn:schemas-upnp-org:device:InternetGatewayDevice:2', 'ssdp:all']) {
      const query = Buffer.from(`M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 1\r\nST: ${target}\r\n\r\n`);
      await new Promise((resolve, reject) => socket.send(query, 1900, '239.255.255.250', error => error ? reject(error) : resolve()));
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    await new Promise(resolve => setTimeout(resolve, timeout));
    return [...locations];
  } finally {socket.close();}
}

async function boundedText(response, maximum = 131072) {
  let total = 0; const chunks = [];
  for await (const chunk of response.body) {
    total += chunk.length;
    if (total > maximum) throw Error('Gateway response too large.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function serviceFromXml(xml, location) {
  const blocks = [...xml.matchAll(/<(?:\w+:)?service>\s*([\s\S]*?)<\/(?:\w+:)?service>/gi)];
  for (const [, block] of blocks) {
    const type = /<(?:\w+:)?serviceType>\s*([^<]+)\s*<\/(?:\w+:)?serviceType>/i.exec(block)?.[1]?.trim();
    const control = /<(?:\w+:)?controlURL>\s*([^<]+)\s*<\/(?:\w+:)?controlURL>/i.exec(block)?.[1]?.trim();
    if (!type || !control || !/^urn:schemas-upnp-org:service:WAN(?:IP|PPP)Connection:[12]$/.test(type)) continue;
    const controlUrl = new URL(control, location);
    if (controlUrl.origin !== new URL(location).origin) continue;
    return {type, controlUrl: controlUrl.href};
  }
  throw Error('Gateway has no WAN port-mapping service.');
}

async function loadService(location, {request = fetch} = {}) {
  const response = await request(location, {signal: AbortSignal.timeout(2500)});
  if (!response.ok) throw Error(`Gateway description HTTP ${response.status}.`);
  return serviceFromXml(await boundedText(response), location);
}

async function soap(service, action, fields = {}, {request = fetch} = {}) {
  const elements = Object.entries(fields).map(([key, value]) => `<${key}>${value}</${key}>`).join('');
  const body = `<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:${action} xmlns:u="${service.type}">${elements}</u:${action}></s:Body></s:Envelope>`;
  const response = await request(service.controlUrl, {method: 'POST', headers: {
    'Content-Type': 'text/xml; charset="utf-8"', SOAPAction: `"${service.type}#${action}"`,
  }, body, signal: AbortSignal.timeout(2500)});
  const xml = await boundedText(response);
  if (!response.ok) {
    const code = /<errorCode>\s*(\d+)\s*<\/errorCode>/i.exec(xml)?.[1];
    throw Error(`UPnP ${action} failed: ${code || response.status}.`);
  }
  return xml;
}

async function mapUpnp(service, localAddress, internalPort, {externalPort = internalPort, lifetime = 1200, request = fetch} = {}) {
  if (net.isIP(localAddress) !== 4) throw Error('UPnP requires a local IPv4 address.');
  const fields = {
    NewRemoteHost: '', NewExternalPort: externalPort, NewProtocol: 'TCP',
    NewInternalPort: internalPort, NewInternalClient: localAddress,
    NewEnabled: 1, NewPortMappingDescription: 'TheSims3Online direct link test',
    NewLeaseDuration: lifetime,
  };
  await soap(service, 'AddPortMapping', fields, {request});
  let address;
  try {
    const response = await soap(service, 'GetExternalIPAddress', {}, {request});
    address = /<NewExternalIPAddress>\s*([^<]+)\s*<\/NewExternalIPAddress>/i.exec(response)?.[1]?.trim();
  } catch (error) {
    await soap(service, 'DeletePortMapping', {NewRemoteHost: '', NewExternalPort: externalPort, NewProtocol: 'TCP'}, {request}).catch(() => {});
    throw error;
  }
  const close = () => soap(service, 'DeletePortMapping', {
    NewRemoteHost: '', NewExternalPort: externalPort, NewProtocol: 'TCP',
  }, {request}).catch(() => {});
  return {address, port: externalPort, lifetime, method: 'UPnP',
    renew: () => soap(service, 'AddPortMapping', fields, {request}), close};
}

module.exports = {localGatewayAddress, discover, serviceFromXml, loadService, soap, mapUpnp};
