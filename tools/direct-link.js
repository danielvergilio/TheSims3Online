// Standalone HTTP reachability experiment. It never starts or exposes TS3.
const crypto = require('node:crypto');
const dgram = require('node:dgram');
const {execFileSync} = require('node:child_process');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const {mapPcp, mapPmp, publicIPv4} = require('./direct-link/nat');
const {discover, loadService, mapUpnp, localGatewayAddress} = require('./direct-link/upnp');
const {openHttpTunnel} = require('./direct-link/tunnel');

function optionsFrom(argv) {
  const options = {port: 0, method: 'auto', firewall: true, tunnel: true};
  for (let index = 0; index < argv.length; index++) {
    const key = argv[index];
    if (key === '--no-firewall') {options.firewall = false; continue;}
    if (key === '--no-tunnel') {options.tunnel = false; continue;}
    if (key === '--local-only') {options.method = 'none'; options.tunnel = false; continue;}
    if (key === '--port') {options.port = Number(argv[++index]); continue;}
    if (key === '--gateway') {options.gateway = argv[++index]; continue;}
    if (key === '--method') {options.method = argv[++index]; continue;}
    throw Error(`Unknown option: ${key}`);
  }
  if (!Number.isInteger(options.port) || options.port < 0 || options.port > 65535 ||
      !['auto', 'pcp', 'pmp', 'upnp', 'none'].includes(options.method) ||
      (options.gateway && !localGatewayAddress(options.gateway)))
    throw Error('Usage: node .\\tools\\direct-link.js [--port 0-65535] [--gateway local-IPv4] [--method auto|pcp|pmp|upnp] [--no-firewall] [--no-tunnel] [--local-only]');
  return options;
}

function gatewaysFromWindows() {
  if (process.platform !== 'win32') return [];
  try {
    const output = execFileSync('powershell.exe', ['-NoProfile', '-Command',
      "Get-NetRoute -AddressFamily IPv4 -DestinationPrefix '0.0.0.0/0' | Sort-Object RouteMetric | Select-Object -ExpandProperty NextHop"],
    {encoding: 'utf8', timeout: 4000, windowsHide: true});
    return [...new Set(output.split(/\r?\n/).map(value => value.trim()).filter(localGatewayAddress))];
  } catch {return [];}
}

async function localAddressFor(gateway) {
  const socket = dgram.createSocket('udp4');
  try {
    await new Promise((resolve, reject) => socket.connect(5351, gateway, error => error ? reject(error) : resolve()));
    return socket.address().address;
  } finally {socket.close();}
}

function lanAddresses() {
  const result = [];
  for (const entries of Object.values(os.networkInterfaces())) {
    for (const entry of entries || []) {
      if (entry.family === 'IPv4' && !entry.internal && net.isIP(entry.address) === 4)
        result.push(entry.address);
    }
  }
  return [...new Set(result)];
}

function firewallRule(port) {
  if (process.platform !== 'win32') return null;
  const name = `TheSims3Online-DirectLink-${process.pid}-${port}`;
  try {
    execFileSync('netsh.exe', ['advfirewall', 'firewall', 'add', 'rule', `name=${name}`, 'dir=in',
      'action=allow', 'protocol=TCP', `localport=${port}`, `program=${process.execPath}`, 'profile=any'],
    {encoding: 'utf8', timeout: 5000, windowsHide: true});
    return () => {
      try {execFileSync('netsh.exe', ['advfirewall', 'firewall', 'delete', 'rule', `name=${name}`],
        {encoding: 'utf8', timeout: 5000, windowsHide: true});} catch { /* Lease is scoped to this port. */ }
    };
  } catch {return null;}
}

async function openMapping(port, {method, gateways, onAttempt = () => {}}) {
  for (const gateway of gateways) {
    for (const kind of ['pcp', 'pmp']) {
      if (method !== 'auto' && method !== kind) continue;
      onAttempt(`${kind.toUpperCase()} em ${gateway}`);
      try {
        const result = kind === 'pcp' ? await mapPcp(gateway, port) : await mapPmp(gateway, port);
        if (publicIPv4(result.address)) return result;
        await result.close();
        onAttempt(`${kind.toUpperCase()} retornou endereço não público: ${result.address}`);
      } catch (error) {onAttempt(`${kind.toUpperCase()}: ${error.message}`);}
    }
  }
  if (method === 'auto' || method === 'upnp') {
    onAttempt('Procurando UPnP na rede local');
    let locations = [];
    try {locations = await discover();} catch (error) {onAttempt(`UPnP: ${error.message}`);}
    for (const location of locations) {
      try {
        const service = await loadService(location);
        const gateway = new URL(location).hostname;
        const localAddress = await localAddressFor(gateway);
        for (const externalPort of [port, 40000 + crypto.randomInt(20000)]) {
          try {
            const result = await mapUpnp(service, localAddress, port, {externalPort});
            if (publicIPv4(result.address)) return result;
            await result.close();
            onAttempt(`UPnP retornou endereço não público: ${result.address || 'desconhecido'}`);
          } catch (error) {onAttempt(`UPnP: ${error.message}`);}
        }
      } catch (error) {onAttempt(`UPnP ${location}: ${error.message}`);}
    }
  }
  return null;
}

async function start(options = optionsFrom(process.argv.slice(2))) {
  const token = crypto.randomBytes(16).toString('hex');
  let visits = 0;
  const server = http.createServer((request, response) => {
    if (request.method !== 'GET' || request.url !== `/verify/${token}`) {
      response.writeHead(404, {'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store'});
      response.end('Not found'); return;
    }
    ++visits;
    response.writeHead(200, {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'});
    response.end('<meta name="viewport" content="width=device-width, initial-scale=1"><body style="font:18px system-ui;background:#14212e;color:white;padding:2rem"><h1>Conexão recebida!</h1><p>Seu iPhone alcançou este PC pela internet.</p><p>Volte ao computador para ver o resultado.</p></body>');
    console.log(`Conexão externa recebida (${visits}) em ${new Date().toLocaleString()}.`);
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port, '0.0.0.0', () => {server.off('error', reject); resolve();});
  });
  const port = server.address().port;
  let removeFirewall = null, mapping = null, tunnel = null, renewal = null, stopping = false;
  const path = `/verify/${token}`;
  async function stop() {
    if (stopping) return;
    stopping = true;
    if (renewal) clearInterval(renewal);
    if (tunnel) await tunnel.close();
    await new Promise(resolve => server.close(resolve));
    if (mapping) await mapping.close();
    if (removeFirewall) removeFirewall();
    console.log('Teste encerrado; mapeamento e regra temporária removidos quando disponíveis.');
  }
  process.once('SIGINT', () => {stop().catch(console.error);});
  process.once('SIGTERM', () => {stop().catch(console.error);});
  try {
    console.log(`Página de teste aberta na porta ${port}. O jogo não foi iniciado.`);
    if (options.firewall) {
      removeFirewall = firewallRule(port);
      console.log(removeFirewall ? 'Regra temporária do Firewall do Windows criada.' :
        'Não foi possível criar regra de firewall automaticamente; o Windows pode pedir autorização.');
    }
    const addresses = lanAddresses();
    for (const address of addresses) console.log(`Rede local/virtual: http://${address}:${port}${path}`);
    const gateways = options.gateway ? [options.gateway] : gatewaysFromWindows();
    if (!gateways.length) console.log('Gateway não detectado. Use --gateway com o endereço local do roteador.');
    const directAddress = addresses.find(publicIPv4);
    mapping = options.method === 'none' ? null : directAddress ?
      {address: directAddress, port, lifetime: 3600, method: 'IPv4 direto', renew: async () => {}, close: async () => {}} :
      await openMapping(port, {method: options.method, gateways, onAttempt: value => console.log(value)});
    if (mapping) {
      const link = () => `http://${mapping.address}:${mapping.port}${path}`;
      console.log(`CANDIDATO PARA O IPHONE EM 5G: ${link()}`);
      console.log('Abra esse link no iPhone com o Wi-Fi desligado. O mapeamento só estará comprovado quando o acesso chegar aqui.');
      renewal = setInterval(async () => {
        try {
          const next = await mapping.renew();
          if (next?.address && next?.port && (next.address !== mapping.address || next.port !== mapping.port)) {
            mapping.address = next.address; mapping.port = next.port;
            console.log(`Endereço externo alterado: ${link()}`);
          }
        } catch (error) {console.log(`Renovação do mapeamento falhou: ${error.message}`);}
      }, Math.max(60, Math.floor(mapping.lifetime / 2)) * 1000);
      renewal.unref();
    } else {
      if (options.tunnel) {
        console.log('Nenhum mapeamento público direto encontrado. Tentando túnel HTTP temporário...');
        try {
          tunnel = await openHttpTunnel(port, {onUrl: url => {
            if (tunnel && tunnel.url !== url) {
              tunnel.url = url;
              console.log(`LINK ATUALIZADO PARA O IPHONE: ${url}${path}`);
            }
          }});
          console.log(`LINK PARA O IPHONE EM 5G: ${tunnel.url}${path}`);
          console.log('Este túnel é apenas para a página de teste; não transporta o multiplayer.');
          tunnel.child.once('exit', () => {if (!stopping) console.log('O túnel HTTP foi encerrado; o link deixou de funcionar.');});
        } catch (error) {console.log(`Túnel HTTP indisponível: ${error.message}`);}
      } else console.log('Nenhum mapeamento público automático encontrado.');
      if (!tunnel) console.log('Os links locais continuam disponíveis.');
    }
    console.log('Mantenha esta janela aberta durante o teste; pressione Ctrl+C para encerrar.');
    return {server, mapping, tunnel, stop, port, token};
  } catch (error) {await stop(); throw error;}
}

if (require.main === module) start().catch(error => {console.error(error.stack); process.exitCode = 1;});
module.exports = {optionsFrom, gatewaysFromWindows, localAddressFor, lanAddresses, firewallRule, openMapping, start};
