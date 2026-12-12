const https = require('node:https');
const { isIP } = require('node:net');
const { performance } = require('node:perf_hooks');

function request(url, { method = 'GET', body, limit = 16384, collect = false, timeoutMs = 12000 } = {}) {
  const started = performance.now();
  return new Promise((resolve, reject) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const req = https.request(url, {
      agent: false, family: 4, method, signal: controller.signal,
      headers: body ? { 'Content-Type': 'application/octet-stream', 'Content-Length': body.length } : {}
    }, response => {
      if (response.statusCode < 200 || response.statusCode >= 300) {
        response.destroy();
        reject(new Error('Unsuccessful HTTPS response'));
        return;
      }
      const headerElapsed = performance.now() - started;
      let size = 0;
      const chunks = [];
      response.on('data', chunk => {
        size += chunk.length;
        if (size > limit) response.destroy(new Error('Response exceeded test limit'));
        else if (collect) chunks.push(chunk);
      });
      response.on('error', reject);
      response.on('end', () => resolve({
        bytes: size, elapsed: performance.now() - started, headerElapsed, text: Buffer.concat(chunks).toString('utf8')
      }));
    });
    req.on('close', () => clearTimeout(timeout));
    req.on('error', reject);
    req.end(body);
  });
}

async function publicIP() {
  const result = await request('https://ipinfo.io/json', { collect: true });
  const value = JSON.parse(result.text);
  if (isIP(value.ip) !== 4) throw new Error('Public IPv4 unavailable');
  const label = key => typeof value[key] === 'string' ? value[key].slice(0, 100) : '';
  return { ip: value.ip, city: label('city'), region: label('region'), country: label('country'), isp: label('org') };
}

async function speed() {
  const url = 'https://speed.cloudflare.com';
  const samples = [];
  for (let i = 0; i < 3; i++) {
    try { samples.push((await request(url + '/__down?bytes=0')).headerElapsed); }
    catch { samples.push(null); }
  }
  const download = await request(url + '/__down?bytes=1000000', { limit: 1000000, timeoutMs: 26000 }).catch(() => null);
  const payload = Buffer.alloc(250000, 0x50);
  const upload = await request(url + '/__up', { method: 'POST', body: payload, timeoutMs: 26000 }).catch(() => null);
  return {
    samples: samples.map(value => value === null ? null : Math.round(value)),
    down: download?.bytes === 1000000 ? download.bytes * 8 / download.elapsed / 1000 : null,
    up: upload ? payload.length * 8 / upload.elapsed / 1000 : null
  };
}

module.exports = { publicIP, speed };
