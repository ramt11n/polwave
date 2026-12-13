const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const {
  numberOf, asciiDigits, subnetOf, validateDNS, validateDevice, validateDevices, routeFields, parseWiFiPort, inspectMac, parseWindows
} = require('../src/network.cjs');
const dnsPresets = require('../src/dns-presets.cjs');

const lan = { name: 'en7', ip: '192.168.10.1', router: '192.168.10.126', mask: '255.255.255.128' };
const valid = { ip: '192.168.10.50', dns1: '1.1.1.1', dns2: '1.0.0.1' };

test('strict IPv4 accepts canonical dotted quads and only explicitly normalizes Persian/Arabic digits', () => {
  assert.equal(numberOf('255.255.255.255'), 0xffffffff);
  assert.equal(numberOf('0.0.0.0'), 0);
  assert.equal(asciiDigits(' ۱۹۲.١٦٨.۱۰.٥۰  '), valid.ip);
  for (const address of ['1.2.3', '10.002.0.1', '1.2.3.256', '1.2.3.4\n;anything', '::1', '1.2.3.-1']) {
    assert.equal(numberOf(address), null);
  }
});

test('accepts /25 and /30 networks, rejects non-contiguous masks and network/broadcast host addresses', () => {
  assert.deepEqual(subnetOf(lan.ip, lan.mask), { low: numberOf('192.168.10.0'),
    high: numberOf('192.168.10.127'), prefix: 25, network: '192.168.10.0' });
  assert.equal(subnetOf('10.20.30.5', '255.255.255.252').prefix, 30);
  for (const mask of ['255.1.255.0', '255.255.255.255', '255.255.255.254', '0.0.0.0']) {
    assert.equal(subnetOf(lan.ip, mask), null);
  }
  assert.equal(subnetOf('192.168.10.127', lan.mask), null);
});

test('rejects router, host, non-unicast, out-of-subnet, duplicate and LAN DNS as appropriate', () => {
  assert.equal(validateDevice(valid, lan).ip, valid.ip);
  assert.equal(validateDevice({ ...valid, ip: '۱۹۲.۱۶۸.۱۰.۵۰', dns2: '' }, lan).ip, valid.ip);
  for (const ip of ['192.168.10.0', '192.168.10.127', '192.168.10.128', '192.168.11.11']) {
    assert.equal(validateDevice({ ...valid, ip }, lan).error, 'outsideSubnet');
  }
  for (const ip of [lan.ip, lan.router]) assert.equal(validateDevice({ ...valid, ip }, lan).error, 'reservedAddress');
  for (const ip of ['127.0.0.1', '224.1.1.1', '169.254.1.1', '0.1.2.3']) {
    assert.equal(validateDevice({ ...valid, ip }, lan).error, 'invalidDevice');
  }
  assert.equal(validateDevice({ ...valid, dns1: lan.router }, lan).error, 'invalidDns');
  assert.equal(validateDevice({ ...valid, dns2: valid.dns1 }, lan).error, 'duplicateDns');
  assert.equal(validateDevice(valid, null).error, 'noLan');
  assert.equal(validateDevice(null, lan).error, 'invalidDevice');
});

test('DNS-only validates locally without a LAN and never enters the VPN client validator', () => {
  const ids = new Set();
  for (const { id, dns1, dns2 } of dnsPresets) {
    assert.ok(!ids.has(id));
    ids.add(id);
    assert.deepEqual(validateDNS({ dns1, dns2 }), { dns1, dns2 });
  }
  assert.deepEqual(validateDNS({ dns1: ' ۱۰.۲۰۲.۱۰.۱۰ ', dns2: '' }), { dns1: '10.202.10.10', dns2: '' });
  assert.deepEqual(validateDNS({ dns1: lan.router }), { dns1: lan.router, dns2: '' });
  assert.equal(validateDNS({ dns1: '1.1.1.1', dns2: '۱.۱.۱.۱' }).error, 'duplicateDns');
  for (const dns1 of ['0.0.0.0', '127.0.0.1', '224.0.0.1', '::1', '', 'https://dns.google']) {
    assert.equal(validateDNS({ dns1 }).error, 'invalidDns');
  }
  assert.deepEqual(validateDevices([{ ...valid, mode: 'dns', enabled: false }], lan), { error: 'invalidDevice' });
  const forwarded = { ...valid, enabled: true, dnsForward: { dns1: '۱۰.۲۰۲.۱۰.۱۰' } };
  assert.deepEqual(validateDevices([forwarded], lan).clients[0].dnsForward, { dns1: '10.202.10.10', dns2: '' });
  assert.equal(validateDevices([{ ...forwarded, dnsForward: { dns1: lan.ip } }], lan).error, 'invalidDns');
});

test('parsers use route metrics inputs and hardware-port identity rather than fixed interface names', () => {
  assert.deepEqual(routeFields(' gateway: 192.0.2.1\n interface: en7\n destination: default'), {
    gateway: '192.0.2.1', name: 'en7', destination: 'default'
  });
  assert.equal(parseWiFiPort('Hardware Port: Wi-Fi\nDevice: en7\nEthernet Address: x'), 'en7');
  assert.equal(parseWiFiPort('Hardware Port: Thunderbolt Ethernet\nDevice: en7'), undefined);
});

const interfaces = {
  en7: [{ family: 'IPv4', address: lan.ip, netmask: lan.mask }, { family: 'IPv6', address: '2001:db8::1' }],
  utun1: [{ family: 'IPv6', address: 'fe80::100' }],
  utun88: [{ family: 'IPv4', address: '198.18.0.25', netmask: '255.255.255.0' }],
  utun89: [{ family: 'IPv4', address: '198.18.0.26', netmask: '255.255.255.0' }]
};
const response = (split = false, connect = true) => async (binary, args) => {
  if (binary.endsWith('networksetup')) return 'Hardware Port: Wi-Fi\nDevice: en7';
  if (args.includes('-ifscope')) {
    if (!connect) throw Error('unavailable');
    return 'interface: en7\ngateway: ' + lan.router;
  }
  return 'interface: ' + (split && args.at(-1) === '9.9.9.9' ? 'en7' : 'utun88');
};

test('detects an actual tunnel route, split indications, no Wi-Fi, and ignores link-local tunnel candidates', async () => {
  const full = await inspectMac(response(), interfaces);
  assert.deepEqual(full.lan, lan);
  assert.equal(full.tunnel.name, 'utun88');
  assert.deepEqual(full.tunnels.map(tunnel => tunnel.name), ['utun88', 'utun89']);
  assert.equal(full.ipv6, true);
  const split = await inspectMac(response(true), interfaces);
  assert.equal(split.split, true);
  assert.equal(split.tunnel, null);
  assert.equal((await inspectMac(response(false, false), interfaces)).lan, null);
});

test('Windows snapshot identifies a routed virtual adapter only when the winning route uses it', () => {
  const rows = [
    { ...lan, name: 'Wireless', prefix: 25, index: 4, hardware: true, wifi: true },
    { name: 'Windscribe Wintun', ip: '10.24.0.8', index: 21, hardware: false, wifi: false }
  ];
  const sample = parseWindows(JSON.stringify({ routeIndex: 21, adapters: rows }));
  assert.equal(sample.lan.mask, lan.mask);
  assert.equal(sample.tunnel.name, 'Windscribe Wintun');
  assert.equal(parseWindows(JSON.stringify({ routeIndex: 4, adapters: rows })).tunnel, null);
  assert.equal(parseWindows('{}').lan, null);
});

test('each shipped English/Persian translation has two non-empty entries', () => {
  const i18n = vm.runInNewContext(fs.readFileSync(require.resolve('../src/ui/i18n.js'), 'utf8') + '\nstrings');
  for (const [key, values] of Object.entries(i18n)) {
    assert.equal(values.length, 2, key);
    assert(values.every(value => typeof value === 'string' && value.trim()), key);
    assert.match(values[1], /[\u0600-\u06ff]/u, key);
  }
});

test('validates multiple distinct devices and ignores disabled devices when assigning NAT', () => {
  const { validateDevices } = require('../src/network.cjs');
  const second = { ...valid, ip: '192.168.10.51', enabled: false };
  assert.deepEqual(validateDevices([{ ...valid, enabled: true }, second], lan), { clients: [
    { ...valid, enabled: true }, second
  ] });
  assert.equal(validateDevices([{ ...valid, enabled: true }, { ...valid, enabled: false }], lan).error, 'duplicateDevice');
  assert.equal(validateDevices(Array(17).fill(second), lan).error, 'invalidDevice');
});

test('recognizes connected services and explicit tunnel mappings, excluding synthetic endpoints', () => {
  const { vpnServices, serviceDetails, publicIPv4 } = require('../src/network.cjs');
  const sample = '* (Connected) 7A388F55-016D-44A3-9CAF-1E76EE03EE99 VPN (com.liguangming.Shadowrocket) "Shadowrocket" [VPN:com.liguangming.Shadowrocket]\n' +
    '* (Disconnected) B72E8378-434B-479F-A7F6-DD524A99DB8A VPN (com.expressvpn.iosvpn) "ExpressVPN Lightway" [VPN:com.expressvpn.iosvpn]';
  assert.deepEqual(vpnServices(sample).map(item => item.name), ['Shadowrocket']);
  assert.deepEqual(serviceDetails('Connected\n InterfaceName : en0\n InterfaceName : utun4\n RemoteAddress : 254.1.1.1\n'),
    { interfaces: ['utun4'], serverIP: null });
  assert.equal(serviceDetails('RemoteAddress : 8.8.8.8').serverIP, '8.8.8.8');
  assert.equal(publicIPv4('198.18.0.1'), false);
  assert.equal(publicIPv4('100.64.10.3'), false);
});
