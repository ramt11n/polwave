const { execFile, spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const { command, inspect, route, validateDevice } = require('./network.cjs');

const helper = '/Library/PrivilegedHelperTools/app.polwave.gateway';
const statusFile = '/private/var/run/polwave/status.json';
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
  'ruleRejected', 'tokenUnavailable', 'recoveryRequired', 'sessionBusy'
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
let starting = false;

async function isInstalled() {
  if (process.platform !== 'darwin') return false;
  try {
    const found = await fs.lstat(helper);
    if (!found.isFile() || found.uid !== 0 || (found.mode & 0o022) !== 0) return false;
    return (await command(helper, ['version'])) === '1';
  } catch {
    return false;
  }
}

async function status() {
  const available = await isInstalled();
  if (!available) return { phase: 'idle', available };
  try {
    const found = JSON.parse(await fs.readFile(statusFile, 'utf8'));
    if (found.phase === 'running') {
      try { process.kill(found.worker, 0); }
      catch (error) {
        if (error.code !== 'EPERM') return { available, phase: 'recovery', reason: 'recoveryRequired' };
      }
    }
    return { available, phase: found.phase, reason: found.reason, revision: found.revision,
      owned: found.lease === lease?.pid };
  } catch {
    return { available, phase: 'idle' };
  }
}

function endLease() {
  lease?.stdin.destroy();
  lease = null;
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
    const config = validateDevice(input, network.lan);
    if (config.error) return config;
    const dns = [config.dns1, config.dns2].filter(Boolean);
    const routes = await Promise.all(dns.map(address => route(address)));
    if (routes.some(sample => sample.name !== network.tunnel.name)) return { error: 'dnsOutsideTunnel' };

    const child = spawn('/bin/cat', [], { stdio: ['pipe', 'ignore', 'ignore'] });
    child.stdin.on('error', () => {});
    child.on('error', () => {});
    child.once('exit', () => { if (lease === child) lease = null; });
    if (!child.pid) { child.stdin.destroy(); return { error: 'systemError' }; }
    lease = child;
    let finished;
    elevated(['serve', String(child.pid), network.lan.name, network.lan.ip, config.ip,
      network.tunnel.name, ...dns]).then(result => {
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
  if (!await isInstalled()) return { error: 'helperMissing' };
  const current = await status();
  if (current.phase === 'running' || starting) return { error: 'sessionBusy' };
  return elevated(['recover']);
}

module.exports = { status, start, stop, recover, endLease, busy: () => starting || Boolean(lease) };
