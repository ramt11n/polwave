const test = require('node:test');
const assert = require('node:assert/strict');
const { catalog, check, externalTarget, lookup } = require('../src/gaming.cjs');

const tunnel = { name: 'utun4', ip: '198.18.0.1' };
const snapshot = { platform: 'mac', tunnel, route: tunnel.name, dns: ['10.8.0.1', '10.8.0.2'] };

function fixture() {
  const queried = [];
  return {
    queried, inspect: async () => snapshot, route: async () => ({ name: tunnel.name }),
    resolve: async (server, source, hosts) => {
      queried.push({ server, source, hosts });
      return hosts.map(() => ({ state: 'answered', ms: 14 }));
    }
  };
}

test('only allowlisted game profiles and official link types can be used', async () => {
  assert.deepEqual(catalog.map(game => game.id), ['fc', 'fortnite', 'rocket', 'apex', 'cod']);
  const options = fixture();
  for (const game of catalog) {
    for (const link of game.links) assert.equal(new URL(externalTarget({ game: game.id, link })).protocol, 'https:');
    assert.equal((await check({ game: game.id, compare: false }, options)).groups[0].rows.length, 2);
  }
  assert.equal(externalTarget({ game: 'fc', link: 'https://untrusted.example' }), undefined);
  assert.equal(externalTarget({ game: '__proto__', link: 'status' }), undefined);
  assert.deepEqual(await check({ game: 'example.com', compare: true }, options), { error: 'systemError' });
  assert.deepEqual(await check({ game: 'fc', compare: 'true' }, options), { error: 'systemError' });
  assert.deepEqual(options.queried.map(item => item.hosts), catalog.flatMap(game => [game.hosts, game.hosts]));
});

test('public DNS is opt-in and resolvers outside the tunnel are skipped', async () => {
  const options = fixture();
  options.route = async server => ({ name: ['10.8.0.2', '1.1.1.1'].includes(server) ? 'en0' : tunnel.name });
  const request = { game: 'fc', compare: false };
  const baseline = await check(request, options);
  assert.deepEqual(options.queried.map(item => item.server), ['10.8.0.1']);
  assert.deepEqual(baseline.groups[0].rows[1], { server: '10.8.0.2', state: 'outside' });
  options.queried.length = 0;
  const result = await check({ ...request, compare: true }, options);
  assert.deepEqual(result.groups.map(item => item.provider), ['vpn', 'cloudflare', 'quad9']);
  assert.equal(result.groups[1].rows[0].state, 'outside');
  assert.deepEqual(options.queried.map(item => item.server), ['10.8.0.1', '1.0.0.1', '9.9.9.9', '149.112.112.112']);
  for (const item of options.queried) {
    assert.equal(item.source, tunnel.ip);
    assert.deepEqual(item.hosts, ['myaccount.ea.com', 'help.ea.com']);
  }
});

test('checks fail closed without a routed VPN and discard results on VPN or resolver changes', async () => {
  const options = fixture();
  const input = { game: 'fc', compare: false };
  for (const [view, error] of [
    [{ ...snapshot, platform: 'win' }, 'gameWindows'],
    [{ ...snapshot, tunnel: null }, 'gameNeedsVPN'],
    [{ ...snapshot, route: 'en0' }, 'gameNeedsVPN']
  ]) {
    assert.deepEqual(await check(input, { ...options, inspect: async () => view }), { error });
  }
  assert.equal(options.queried.length, 0);

  for (const view of [{ ...snapshot, tunnel: null }, { ...snapshot, dns: [] },
    { ...snapshot, tunnel: { ...tunnel, ip: '198.18.0.2' } }]) {
    let inspect = 0;
    assert.deepEqual(await check(input, { ...options, inspect: async () => inspect++ ? view : snapshot }),
      { error: 'gameRouteChanged' });
  }
  let routes = 0;
  assert.deepEqual(await check(input, { ...options,
    route: async () => ({ name: routes++ < 2 ? tunnel.name : 'en0' })
  }), { error: 'gameRouteChanged' });
});

test('a DNS lookup binds its source and keeps DNS success, empty answers and timeouts distinct', async () => {
  class FakeResolver {
    constructor(options) { assert.deepEqual(options, { timeout: 1800, tries: 1 }); }
    setServers(servers) { assert.deepEqual(servers, ['1.1.1.1']); }
    setLocalAddress(ip) { assert.equal(ip, tunnel.ip); }
    async resolve4(host) {
      if (host === 'answer') return ['192.0.2.1'];
      if (host === 'empty') return [];
      throw Object.assign(new Error('lookup'), { code: host });
    }
  }
  const results = await lookup('1.1.1.1', tunnel.ip, ['answer', 'empty', 'ENOTFOUND', 'ETIMEOUT', 'ECONNREFUSED'], FakeResolver);
  assert.deepEqual(results.map(item => item.state), ['answered', 'noAnswer', 'noAnswer', 'timeout', 'failed']);
  assert.ok(Number.isInteger(results[0].ms));
  assert.ok(results.slice(1).every(item => !Object.hasOwn(item, 'ms')));
});
