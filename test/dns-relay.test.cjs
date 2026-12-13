const test = require('node:test');
const assert = require('node:assert/strict');
const dgram = require('node:dgram');
const net = require('node:net');
const { once } = require('node:events');
const { openDnsRelay } = require('../src/dns-relay.cjs');

const request = Buffer.from('beef01000001000000000000076578616d706c6503636f6d0000010001', 'hex');
const response = Buffer.from(request);
response[2] |= 0x80;
const client = { ip: '127.0.0.1', enabled: true, dnsForward: { dns1: '192.0.2.1', dns2: '192.0.2.2' } };
const frame = packet => Buffer.concat([Buffer.from([packet.length >> 8, packet.length & 255]), packet]);

test('UDP forwarding is scoped to enabled devices and falls back on upstream failure', async () => {
  const queries = [];
  const relay = await openDnsRelay('127.0.0.1', async (server, transport, packet) => {
    queries.push({ server, transport, packet });
    if (server === client.dnsForward.dns1) return null;
    return response;
  }, assert.fail);
  const socket = dgram.createSocket('udp4');
  try {
    async function send(packet, delay = 400) {
      const receive = once(socket, 'message', { signal: AbortSignal.timeout(delay) }).catch(() => []);
      socket.send(packet, relay.port, '127.0.0.1');
      return (await receive)[0];
    }
    relay.configure([{ ...client, enabled: false }]);
    assert.equal(await send(request, 60), undefined);
    relay.configure([client]);
    assert.equal(await send(request.subarray(0, 15), 60), undefined);
    assert.equal(queries.length, 0);
    assert.deepEqual(await send(request), response);
    assert.deepEqual(queries, [client.dnsForward.dns1, client.dnsForward.dns2]
      .map(server => ({ server, transport: 'udp', packet: request })));
    assert.equal(relay.count(), 1);
    relay.configure([]);
    assert.equal(await send(request, 60), undefined);
    assert.equal(queries.length, 2);
  } finally { socket.close(); relay.close(); }
});

test('the TCP relay preserves DNS framing and query IDs across requests', async () => {
  const requests = [];
  const relay = await openDnsRelay('127.0.0.1', async (_server, transport, packet) => {
    assert.equal(transport, 'tcp');
    requests.push(packet);
    const reply = Buffer.from(packet);
    reply[2] |= 0x80;
    return reply;
  }, assert.fail);
  relay.configure([client]);
  const socket = net.createConnection({ host: '127.0.0.1', port: relay.port });
  try {
    const chunks = [];
    socket.on('data', data => chunks.push(data));
    const done = once(socket, 'end', { signal: AbortSignal.timeout(2500) });
    await once(socket, 'connect');
    const second = Buffer.from(request);
    second.writeUInt16BE(0x1234, 0);
    socket.write(frame(request).subarray(0, 1));
    socket.end(Buffer.concat([frame(request).subarray(1), frame(second)]));
    await done;
    const expectedSecond = Buffer.from(response);
    expectedSecond.writeUInt16BE(0x1234, 0);
    assert.deepEqual(Buffer.concat(chunks), Buffer.concat([frame(response), frame(expectedSecond)]));
    assert.deepEqual(requests, [request, second]);
  } finally { socket.destroy(); relay.close(); }
});

test('mismatched responses are discarded and the relay returns SERVFAIL', async () => {
  const relay = await openDnsRelay('127.0.0.1', async () => {
    const altered = Buffer.from(response);
    altered.writeUInt16BE(1, 0);
    return altered;
  }, assert.fail);
  relay.configure([client]);
  const socket = dgram.createSocket('udp4');
  try {
    const receive = once(socket, 'message', { signal: AbortSignal.timeout(1500) });
    socket.send(request, relay.port, '127.0.0.1');
    const [answer] = await receive;
    assert.equal(answer.readUInt16BE(0), request.readUInt16BE(0));
    assert.equal(answer[3] & 15, 2);
    assert.equal(relay.count(), 0);
  } finally { socket.close(); relay.close(); }
});
