const dgram = require('node:dgram');
const net = require('node:net');
const { once } = require('node:events');
const { spawn } = require('node:child_process');

const queryLimit = 4096;
const pendingLimit = 32;

function questionEnd(packet) {
  if (packet.length < 17 || packet.readUInt16BE(4) !== 1) return 0;
  for (let offset = 12; offset < Math.min(packet.length, 268);) {
    const length = packet[offset++];
    if (length === 0) return offset + 4 <= packet.length ? offset + 4 : 0;
    if (length > 63) return 0;
    offset += length;
  }
  return 0;
}

function servfail(packet, end) {
  const answer = Buffer.from(packet.subarray(0, end));
  answer[2] |= 0x80;
  answer[3] = 0x82;
  answer.fill(0, 6, 12);
  return answer;
}

function queryResolver(helper, iface, server, transport, packet) {
  return new Promise(resolve => {
    const child = spawn(helper, ['dns-query', iface, server, transport], {
      stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true
    });
    const chunks = [];
    let length = 0;
    const timer = setTimeout(() => child.kill(), 1600);
    timer.unref();
    child.stdin.on('error', () => {});
    child.stdout.on('data', chunk => {
      length += chunk.length;
      if (length <= 65535) chunks.push(chunk);
      else child.kill();
    });
    child.on('error', () => { clearTimeout(timer); resolve(null); });
    child.once('close', code => {
      clearTimeout(timer);
      resolve(code === 0 && length <= 65535 ? Buffer.concat(chunks) : null);
    });
    child.stdin.end(packet);
  });
}

async function openDnsRelay(address, query, onFault) {
  let clients = new Map();
  let pending = 0;
  let replies = 0;
  let closed = false;
  const sockets = new Set();
  const udp = dgram.createSocket('udp4');

  async function answer(packet, ip, transport) {
    const entry = clients.get(ip);
    if (closed || !entry || packet.length > queryLimit || (packet[2] & 0xf8) || pending >= pendingLimit) return null;
    const end = questionEnd(packet);
    if (!end) return null;
    const question = packet.subarray(12, end).toString('latin1').toLowerCase();
    pending++;
    try {
      for (const resolver of entry) {
        const reply = await query(resolver, transport, packet).catch(() => null);
        if (closed || clients.get(ip) !== entry) return null;
        if (!reply || questionEnd(reply) !== end || !(reply[2] & 0x80)
            || reply.readUInt16BE(0) !== packet.readUInt16BE(0)
            || reply.subarray(12, end).toString('latin1').toLowerCase() !== question
            || [2, 5].includes(reply[3] & 15)) continue;
        replies++;
        if (transport === 'tcp' || reply.length <= queryLimit) return reply;
        const truncated = servfail(packet, end);
        truncated[2] |= 2;
        truncated[3] = reply[3];
        return truncated;
      }
      return servfail(packet, end);
    } finally { pending--; }
  }

  udp.on('message', async (packet, sender) => {
    const reply = await answer(packet, sender.address, 'udp');
    if (reply && !closed) udp.send(reply, sender.port, sender.address, () => {});
  });
  const tcp = net.createServer({ pauseOnConnect: true, allowHalfOpen: true }, socket => {
    socket.on('error', () => {});
    if (!clients.has(socket.remoteAddress) || sockets.size >= pendingLimit) {
      socket.destroy();
      return;
    }
    sockets.add(socket);
    socket.once('close', () => sockets.delete(socket));
    socket.setTimeout(4500, () => socket.destroy());
    let received = Buffer.alloc(0);
    let processing = false;
    socket.on('data', async chunk => {
      if (received.length + chunk.length > 4 * (queryLimit + 2)) return socket.destroy();
      received = Buffer.concat([received, chunk]);
      processing = true;
      socket.pause();
      while (received.length >= 2 && !socket.destroyed) {
        const length = received.readUInt16BE(0);
        if (length < 12 || length > queryLimit) return socket.destroy();
        if (received.length < length + 2) break;
        const packet = received.subarray(2, length + 2);
        received = received.subarray(length + 2);
        const reply = await answer(packet, socket.remoteAddress, 'tcp');
        if (!reply || socket.destroyed || socket.writableLength > 262144) return socket.destroy();
        socket.write(Buffer.concat([Buffer.from([reply.length >> 8, reply.length & 255]), reply]));
      }
      processing = false;
      if (socket.readableEnded) socket.end();
      else socket.resume();
    });
    socket.on('end', () => { if (!processing) socket.end(); });
    socket.resume();
  });

  function close() {
    if (closed) return;
    closed = true;
    clients.clear();
    for (const socket of sockets) socket.destroy();
    if (tcp.listening) tcp.close();
    try { udp.close(); } catch { /* The socket may not have bound. */ }
  }
  try {
    tcp.listen({ host: address, port: 0, exclusive: true });
    await once(tcp, 'listening');
    const { port } = tcp.address();
    udp.bind({ address, port, exclusive: true });
    await once(udp, 'listening');
    const fault = () => { close(); onFault(); };
    tcp.on('error', fault);
    udp.on('error', fault);
    return {
      port, close, count: () => replies,
      configure(input) {
        clients = new Map(input.filter(client => client.enabled && client.dnsForward).map(client => {
          const servers = [client.dnsForward.dns1, client.dnsForward.dns2].filter(Boolean);
          const previous = clients.get(client.ip);
          return [client.ip, previous?.join(',') === servers.join(',') ? previous : servers];
        }));
      }
    };
  } catch (error) {
    close();
    throw error;
  }
}

module.exports = { openDnsRelay, queryResolver };
