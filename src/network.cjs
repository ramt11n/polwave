const { execFile } = require('node:child_process');
const os = require('node:os');
const { promisify } = require('node:util');
const exec = promisify(execFile);

const tunnelName = /^(utun|tun|tap|ppp)[0-9]{1,6}$/;
const probeDestinations = ['1.1.1.1', '9.9.9.9'];
const QUAD = /^(0|[1-9][0-9]{0,2})(\.(0|[1-9][0-9]{0,2})){3}$/;

function asciiDigits(text) {
  return String(text ?? '').trim().replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) & 15));
}

function numberOf(address) {
  if (!QUAD.test(address)) return null;
  const octets = address.split('.').map(Number);
  if (octets.some(octet => octet > 255)) return null;
  return octets.reduce((value, octet) => value * 256 + octet, 0);
}

function addressOf(value) {
  return [24, 16, 8, 0].map(shift => (value >>> shift) & 255).join('.');
}

function unicast(value) {
  if (value === null) return false;
  const first = value >>> 24;
  return first > 0 && first !== 127 && first < 224 && value >>> 16 !== 0xa9fe;
}

function subnetOf(address, mask) {
  const local = numberOf(address);
  const bits = numberOf(mask);
  if (!unicast(local) || bits === null) return null;
  const inverse = (~bits) >>> 0;
  if (inverse < 3 || inverse > 0x3fffffff || (inverse & (inverse + 1)) !== 0) return null;
  const low = (local & bits) >>> 0;
  const high = low + inverse;
  if (local === low || local === high) return null;
  return { low, high, prefix: 32 - Math.log2(inverse + 1), network: addressOf(low) };
}

function validateDevice(input, lan) {
  if (!input || typeof input !== 'object') return { error: 'invalidDevice' };
  const ip = asciiDigits(input.ip);
  const dns1 = asciiDigits(input.dns1);
  const dns2 = asciiDigits(input.dns2);
  const number = numberOf(ip);
  if (!unicast(number)) return { error: 'invalidDevice' };
  const subnet = lan && subnetOf(lan.ip, lan.mask);
  if (!subnet) return { error: 'noLan' };
  if (number <= subnet.low || number >= subnet.high) return { error: 'outsideSubnet' };
  if (ip === lan.ip || ip === lan.router) return { error: 'reservedAddress' };
  const dnsValues = [dns1, dns2].filter(Boolean).map(numberOf);
  if (!dns1 || dnsValues.some(value => !unicast(value) || (value >= subnet.low && value <= subnet.high))) {
    return { error: 'invalidDns' };
  }
  if (dns1 === dns2) return { error: 'duplicateDns' };
  return { ip, dns1, dns2, subnet };
}

function routeFields(output) {
  const fields = Object.fromEntries([...output.matchAll(/^\s*(interface|gateway|destination):\s+(\S+)/gm)]
    .map(match => [match[1], match[2]]));
  return { name: fields.interface, gateway: fields.gateway, destination: fields.destination };
}

function parseWiFiPort(output) {
  return output.match(/^Hardware Port: (?:Wi-Fi|AirPort)\s*\nDevice: (en[0-9]+)\s*$/m)?.[1];
}

async function command(path, args) {
  const { stdout } = await exec(path, args, {
    encoding: 'utf8', windowsHide: true, timeout: 7000, maxBuffer: 128 * 1024,
    env: { ...process.env, LANG: 'C', LC_ALL: 'C' }
  });
  return stdout.trim();
}

const route = (destination, scope) => command('/sbin/route',
  ['-n', 'get', ...(scope ? ['-ifscope', scope] : []), destination]).then(routeFields).catch(() => ({}));

async function inspectMac(run = command, interfaces = os.networkInterfaces()) {
  const lookup = (dest, scope) => run('/sbin/route', ['-n', 'get', ...(scope ? ['-ifscope', scope] : []), dest])
    .then(routeFields).catch(() => ({}));
  const [hardware, forwarding, ...routes] = await Promise.all([
    run('/usr/sbin/networksetup', ['-listallhardwareports']).catch(() => ''),
    run('/usr/sbin/sysctl', ['-n', 'net.inet.ip.forwarding']).catch(() => ''),
    ...probeDestinations.map(destination => lookup(destination))
  ]);
  const wifi = parseWiFiPort(hardware);
  const scoped = wifi ? await lookup('default', wifi) : {};
  const rootRoute = routes[0];
  const iface = wifi && interfaces[wifi]?.find(row => row.family === 'IPv4' && !row.internal && subnetOf(row.address, row.netmask));
  const lan = iface && scoped.name === wifi && unicast(numberOf(scoped.gateway))
    ? { name: wifi, ip: iface.address, mask: iface.netmask, router: scoped.gateway }
    : null;
  const tunnels = Object.entries(interfaces).filter(([name]) => tunnelName.test(name))
    .flatMap(([name, addresses]) => addresses.filter(row => row.family === 'IPv4'
      && unicast(numberOf(row.address))).map(row => ({ name, ip: row.address })));
  const selected = tunnels.find(item => routes.every(sample => sample.name === item.name));
  return {
    platform: 'mac', lan, tunnels, forwarding: forwarding === '1', route: rootRoute.name || null, tunnel: selected || null,
    split: !selected && routes.some(sample => tunnelName.test(sample.name || '')),
    ipv6: Boolean(wifi && interfaces[wifi]?.some(row => row.family === 'IPv6' && !/^fe[89ab]/i.test(row.address)))
  };
}

const winInspectScript = `
$ErrorActionPreference = 'Stop'
$pick = Find-NetRoute -RemoteIPAddress '1.1.1.1' |
  Where-Object { $_.CimClass.CimClassName -eq 'MSFT_NetRoute' } | Select-Object -First 1
$gw = Get-NetRoute -AddressFamily IPv4 -DestinationPrefix '0.0.0.0/0' |
  Sort-Object @{E={ $_.RouteMetric + (Get-NetIPInterface -InterfaceIndex $_.InterfaceIndex -AddressFamily IPv4).InterfaceMetric }}
$adapters = @(Get-NetAdapter -IncludeHidden | Where-Object Status -eq 'Up')
$items = @(Get-NetIPAddress -AddressFamily IPv4 | Where-Object AddressState -eq 'Preferred' | ForEach-Object {
  $ip = $_
  $a = $adapters | Where-Object ifIndex -eq $ip.InterfaceIndex | Select-Object -First 1
  if ($a -and $ip.IPAddress -notmatch '^(169\\.254|127\\.)') {
    $g = $gw | Where-Object { $_.InterfaceIndex -eq $ip.InterfaceIndex -and $_.NextHop -ne '0.0.0.0' } | Select-Object -First 1
    [PSCustomObject]@{ name = $a.Name; ip = $ip.IPAddress; prefix = $ip.PrefixLength; index = $ip.InterfaceIndex;
      router = $g.NextHop; hardware = [bool]$a.HardwareInterface; wifi = $a.NdisPhysicalMedium -in 1,9 }
  }
})
[PSCustomObject]@{ routeIndex = $pick.InterfaceIndex; adapters = $items } | ConvertTo-Json -Compress -Depth 4
`;

function parseWindows(text) {
  const { routeIndex, adapters = [] } = JSON.parse(text);
  const viable = adapters.filter(item => unicast(numberOf(item.ip)));
  const lan = viable.find(item => item.hardware && item.wifi && unicast(numberOf(item.router)));
  const tunnels = viable.filter(item => !item.hardware).map(({ name, ip, index }) => ({ name, ip, index }));
  return {
    platform: 'win', lan: lan ? { ...lan, mask: addressOf(0xffffffff << (32 - lan.prefix)) } : null,
    tunnels, route: viable.find(item => item.index === routeIndex)?.name ?? null,
    tunnel: tunnels.find(item => item.index === routeIndex) ?? null, split: false, ipv6: null
  };
}

async function inspect() {
  if (process.platform === 'darwin') return inspectMac();
  if (process.platform === 'win32') {
    const path = require('node:path').win32.join(process.env.SystemRoot || 'C:\\Windows',
      'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const encoded = Buffer.from('[Console]::OutputEncoding = [Text.Encoding]::UTF8\n' + winInspectScript, 'utf16le').toString('base64');
    return parseWindows(await command(path, ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', encoded]));
  }
  return { platform: 'other', lan: null, route: null, tunnels: [], tunnel: null, split: false, ipv6: null };
}

module.exports = { numberOf, asciiDigits, subnetOf, validateDevice, routeFields, parseWiFiPort, inspectMac, parseWindows,
  inspect, command, route, tunnelName };
