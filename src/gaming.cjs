const { promises: dns } = require('node:dns');
const { isIPv4 } = require('node:net');
const { performance } = require('node:perf_hooks');
const network = require('./network.cjs');
const dnsPresets = require('./dns-presets.cjs');

const eaStatus = 'https://help.ea.com/en/server-status/';
const epicStatus = 'https://status.epicgames.com/';
const profiles = {
  fc: {
    name: 'EA SPORTS FC 27',
    hosts: ['myaccount.ea.com', 'help.ea.com'],
    status: eaStatus,
    guide: 'https://help.ea.com/en/articles/ea-sports-fc/troubleshoot-connection-issues/',
    account: 'https://help.ea.com/en/articles/ea-account/ea-account-linking/'
  },
  fortnite: {
    name: 'Fortnite',
    hosts: ['status.epicgames.com', 'ping-bah.ds.on.epicgames.com'],
    status: epicStatus,
    guide: 'https://www.epicgames.com/help/c-36624475/c-5719341627163/a22355516?lang=en-US'
  },
  rocket: {
    name: 'Rocket League',
    hosts: ['status.epicgames.com', 'www.rocketleague.com'],
    status: epicStatus,
    guide: 'https://www.epicgames.com/help/c-37599050/c-32343914/a15871185?lang=en-US'
  },
  apex: {
    name: 'Apex Legends',
    hosts: ['myaccount.ea.com', 'help.ea.com'],
    status: eaStatus,
    guide: 'https://help.ea.com/en/articles/apex-legends/troubleshoot-ping-packet-loss-lag/',
    account: 'https://help.ea.com/en/articles/ea-account/ea-account-linking/'
  },
  cod: {
    name: 'Call of Duty / Warzone',
    hosts: ['support.activision.com', 'www.callofduty.com'],
    status: 'https://support.activision.com/onlineservices',
    guide: 'https://support.activision.com/warzone-2/articles/improving-lag-and-in-game-performance-in-warzone-2'
  }
};
const publicResolvers = dnsPresets.filter(preset => ['cloudflare', 'quad9'].includes(preset.id))
  .map(({ id, dns1, dns2 }) => ({ provider: id, servers: [dns1, dns2] }));

const catalog = Object.entries(profiles).map(([id, profile]) => ({
  id, name: profile.name, hosts: profile.hosts, links: ['status', 'guide', 'account'].filter(key => profile[key])
}));

function externalTarget(input) {
  if (input?.link === 'xbox') return 'https://support.xbox.com/xbox-live-status';
  return Object.hasOwn(profiles, input?.game) && ['status', 'guide', 'account'].includes(input.link)
    ? profiles[input.game][input.link] : undefined;
}

async function lookup(server, source, hosts, Resolver = dns.Resolver) {
  const resolver = new Resolver({ timeout: 1800, tries: 1 });
  resolver.setServers([server]);
  resolver.setLocalAddress(source, '::');
  return Promise.all(hosts.map(async host => {
    const start = performance.now();
    try {
      const addresses = await resolver.resolve4(host);
      return addresses.some(isIPv4) ? { state: 'answered', ms: Math.round(performance.now() - start) }
        : { state: 'noAnswer' };
    } catch (error) {
      if (['ENODATA', 'ENOTFOUND'].includes(error?.code)) return { state: 'noAnswer' };
      return { state: error?.code === 'ETIMEOUT' ? 'timeout' : 'failed' };
    }
  }));
}

function vpnMatches(before, after) {
  return after.tunnel?.name === before.tunnel.name && after.tunnel.ip === before.tunnel.ip
    && after.route === before.route;
}

async function check(input, { inspect = network.inspect, route = network.route, resolve = lookup } = {}) {
  if (!Object.hasOwn(profiles, input?.game) || typeof input.compare !== 'boolean') return { error: 'systemError' };
  const snapshot = await inspect();
  const { tunnel } = snapshot;
  if (snapshot.platform !== 'mac') return { error: 'gameWindows' };
  if (!tunnel || snapshot.route !== tunnel.name || !isIPv4(tunnel.ip)) return { error: 'gameNeedsVPN' };

  const baseline = [...new Set(snapshot.dns?.filter(isIPv4))].slice(0, 2);
  const candidates = [
    { provider: 'vpn', servers: baseline },
    ...(input.compare ? publicResolvers : [])
  ];
  const hosts = profiles[input.game].hosts;
  const results = await Promise.all(candidates.map(async ({ provider, servers }) => ({
    provider,
    rows: await Promise.all(servers.map(async server => {
      if ((await route(server)).name !== tunnel.name) return { server, state: 'outside' };
      const answers = await resolve(server, tunnel.ip, hosts);
      return { server, answers };
    }))
  })));

  const after = await inspect();
  if (!vpnMatches(snapshot, after) || baseline.some(ip => !after.dns?.includes(ip))) {
    return { error: 'gameRouteChanged' };
  }
  const queried = results.flatMap(group => group.rows.filter(row => row.answers));
  if ((await Promise.all(queried.map(row => route(row.server)))).some(item => item.name !== tunnel.name)) {
    return { error: 'gameRouteChanged' };
  }
  return { tunnel, groups: results };
}

module.exports = { catalog, check, externalTarget, lookup };
