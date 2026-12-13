const { execFile, spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const net = require('node:net');
const { command, inspect, route, validateDevices } = require('./network.cjs');
const { openDnsRelay, queryResolver } = require('./dns-relay.cjs');

const helper = '/Library/PrivilegedHelperTools/app.polwave.gateway';
const statusFile = '/private/var/run/polwave/status.json';
const controlPath = '/private/var/run/polwave/control.sock';
const script = `on run argv
    set cmd to quoted form of "/Library/PrivilegedHelperTools/app.polwave.gateway"
    repeat with itemValue in argv
      set cmd to cmd & " " & quoted form of (itemValue as text)
    end repeat
    do shell script cmd with administrator privileges
end run`;

const resultCodes = new Set([
  'invalidDevice', 'noLan', 'outsideSubnet', 'reservedAddress', 'permissionDenied', 'systemError',
  'leaseEnded', 'routeChanged', 'forwardingInUse', 'firewallUnavailable', 'firewallInUse',
  'ruleRejected', 'tokenUnavailable', 'recoveryRequired', 'sessionBusy', 'dnsOutsideTunnel',
  'noEnabledDevices', 'duplicateDevice', 'externalSharingActive', 'duplicateAddress'
]);

const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const errorResult = error => {
  const match = /POLWAVE:(\w+)/.exec(error?.stderr ?? '');
  const code = match?.[1];
  if (resultCodes.has(code)) return code;
  if (/\(-128\)|not authorized|user canceled/i.test(error?.stderr ?? '')) return 'permissionDenied';
  return 'systemError';
};

let lease;
let dnsRelay;
let starting = false;
let changing = false;

async function helperCapabilities() {
  if (process.platform !== 'darwin') return null;
  try {
    const found = await fs.lstat(helper);
    if (!found.isFile() || found.uid !== 0 || (found.mode & 0o022) !== 0) return null;
    if ((await command(helper, ['version'])) !== '2') return null;
    const reply = await command(helper, ['capabilities']).catch(() => '');
    return { relayAvailable: reply.split(/\s+/).includes('dns-forward') };
  } catch {
    return null;
  }
}

async function status() {
  const capabilities = await helperCapabilities();
  const available = Boolean(capabilities);
  const relayAvailable = capabilities?.relayAvailable ?? false;
  if (!available) return { phase: 'idle', available };
  try {
    const found = JSON.parse(await fs.readFile(statusFile, 'utf8'));
    if (found.phase === 'running') {
      try { process.kill(found.worker, 0); }
      catch (error) {
        if (error.code !== 'EPERM') return { available, relayAvailable, phase: 'recovery', reason: 'recoveryRequired' };
      }
    }
    return { available, relayAvailable, phase: found.phase, reason: found.reason, revision: found.revision,
      owned: found.lease === lease?.pid, forwardedDns: dnsRelay?.count() ?? 0 };
  } catch {
    return { available, relayAvailable, phase: 'idle' };
  }
}

function endLease() {
  lease?.stdin.destroy();
  lease = null;
  dnsRelay?.close();
  dnsRelay = null;
}

async function relayClients(config, network, current) {
  const forwards = config.filter(client => client.enabled && client.dnsForward);
  if (forwards.length) {
    if (!current.relayAvailable) return { error: 'relayHelperMissing' };
    const servers = new Set(forwards.flatMap(({ dnsForward }) => [dnsForward.dns1, dnsForward.dns2].filter(Boolean)));
    const paths = await Promise.all([...servers].map(address => route(address, network.lan.name)));
    if (paths.some(path => path.name !== network.lan.name)) return { error: 'dnsDirectUnavailable' };
    if (!dnsRelay) {
      try {
        dnsRelay = await openDnsRelay(network.lan.ip,
          (server, transport, packet) => queryResolver(helper, network.lan.name, server, transport, packet), endLease);
      } catch {
        return { error: 'dnsRelayUnavailable' };
      }
    }
  }
  return { clients: config.map(({ dnsForward, ...client }) =>
    client.enabled && dnsForward ? { ...client, relayPort: dnsRelay.port } : client) };
}

function elevated(args) {
  return new Promise(resolve => {
    execFile('/usr/bin/osascript', ['-e', script, ...args], { encoding: 'utf8', maxBuffer: 32768 },
      (error, _stdout, stderr) => resolve(error ? { error: errorResult({ stderr }) } : { ok: true }));
  });
}

async function start(input) {
  if (process.platform !== 'darwin') return { error: 'unsupported' };
  if (starting || lease) return { error: 'sessionBusy' };
  starting = true;
  try {
    const current = await status();
    if (!current.available) return { error: 'helperMissing' };
    if (current.phase === 'running') return { error: 'sessionBusy' };
    if (current.phase === 'recovery') return { error: 'recoveryRequired' };
    const network = await inspect();
    if (!network.tunnel || network.lan?.ip !== input?.local || network.tunnel.name !== input?.tunnel) {
      return { error: 'routeChanged' };
    }
    if (network.forwarding) return { error: 'forwardingInUse' };
    const config = await checkClients(input?.devices, network);
    if (config.error) return config;
    if (!config.clients.some(client => client.enabled)) return { error: 'noEnabledDevices' };

    const child = spawn('/bin/cat', [], { stdio: ['pipe', 'ignore', 'ignore'] });
    child.stdin.on('error', () => {});
    child.on('error', () => {});
    child.once('exit', () => { if (lease === child) endLease(); });
    if (!child.pid) { child.stdin.destroy(); return { error: 'systemError' }; }
    lease = child;
    const relayed = await relayClients(config.clients, network, current);
    if (relayed.error || lease !== child) {
      endLease();
      return relayed.error ? relayed : { error: 'leaseEnded' };
    }
    dnsRelay?.configure(config.clients);
    let finished;
    elevated(['serve', String(child.pid), network.lan.name, network.lan.ip,
      network.tunnel.name, JSON.stringify(relayed.clients)]).then(result => {
      finished = result;
      if (lease === child) endLease();
    });
    const deadline = Date.now() + 120000;
    while (Date.now() < deadline) {
      if (finished) return finished.error ? finished : { error: 'leaseEnded' };
      if (lease !== child) return { error: 'leaseEnded' };
      const update = await status();
      if (update.phase === 'running' && update.owned) return { ok: true, revision: update.revision };
      await wait(250);
    }
    endLease();
    return { error: 'permissionDenied' };
  } catch {
    endLease();
    return { error: 'systemError' };
  } finally {
    starting = false;
  }
}

async function checkClients(input, network) {
  const config = validateDevices(input, network.lan);
  if (config.error) return config;
  const dns = [...new Set(config.clients.filter(client => client.enabled && !client.dnsForward).flatMap(client =>
    [client.dns1, client.dns2].filter(Boolean)))];
  const routes = await Promise.all(dns.map(address => route(address)));
  if (routes.some(sample => sample.name !== network.tunnel.name)) return { error: 'dnsOutsideTunnel' };
  return config;
}

function control(clients) {
  return new Promise(resolve => {
    const socket = net.createConnection(controlPath);
    let response = '';
    socket.setEncoding('utf8');
    socket.setTimeout(18000);
    socket.on('connect', () => socket.write(JSON.stringify(clients) + '\n'));
    socket.on('data', chunk => {
      response += chunk;
      if (response.length > 1024) socket.destroy(new Error('Invalid response'));
    });
    socket.on('timeout', () => socket.destroy(new Error('Control timeout')));
    socket.on('error', () => resolve(null));
    socket.on('end', () => {
      try { resolve(JSON.parse(response)); }
      catch { resolve(null); }
    });
    socket.on('close', () => resolve(null));
  });
}

async function reconfigure(input) {
  if (starting || changing || !lease) return { error: 'sessionBusy' };
  changing = true;
  try {
    const current = await status();
    if (current.phase !== 'running' || !current.owned) return { error: 'sessionBusy' };
    const network = await inspect();
    if (!network.tunnel || !network.lan) return { error: 'routeChanged' };
    const config = await checkClients(input, network);
    if (config.error) return config;
    const relayed = await relayClients(config.clients, network, current);
    if (relayed.error) return relayed;
    if (!lease) {
      endLease();
      return { error: 'leaseEnded' };
    }
    const result = await control(relayed.clients);
    if (!result) {
      endLease();
      return { error: 'recoveryRequired' };
    }
    if (result.status === 'ok') {
      dnsRelay?.configure(config.clients);
      return { ok: true };
    }
    return {
      error: resultCodes.has(result.error) ? result.error : 'invalidDevice'
    };
  } catch {
    return { error: 'systemError' };
  } finally { changing = false; }
}

async function prepare() {
  if (!await helperCapabilities()) return { error: 'helperMissing' };
  if (starting || changing || lease) return { error: 'sessionBusy' };
  return elevated(['prepare']);
}

async function stop() {
  if (!lease) return { error: 'sessionBusy' };
  endLease();
  for (let attempt = 0; attempt < 30; attempt++) {
    await wait(200);
    const update = await status();
    if (update.phase !== 'running') return update.phase === 'recovery'
      ? { error: 'recoveryRequired' } : { ok: true };
  }
  return { error: 'recoveryRequired' };
}

async function recover() {
  if (!await helperCapabilities()) return { error: 'helperMissing' };
  const current = await status();
  if (current.phase === 'running' || starting) return { error: 'sessionBusy' };
  return elevated(['recover']);
}

module.exports = { status, start, stop, recover, reconfigure, prepare, endLease, busy: () => starting || changing || Boolean(lease) };
