const http = require('node:http');
const { randomBytes } = require('node:crypto');

function createDeviceCheck() {
  let current;
  let timeout;
  let opening = false;

  function close() {
    clearTimeout(timeout);
    if (!current) return;
    current.server.closeAllConnections();
    current.server.close();
    current = null;
  }

  function status() {
    if (!current) return null;
    return { url: current.url, device: current.clientIP, passed: current.passed, expires: current.expires };
  }

  async function start(localIP, clientIP) {
    if (opening) return { error: 'testBusy' };
    opening = true;
    close();
    const endpoint = '/polwave-' + randomBytes(7).toString('hex');
    const record = { clientIP, passed: false, expires: Date.now() + 180000 };
    record.server = http.createServer({ requestTimeout: 5000, keepAliveTimeout: 1000 }, (request, response) => {
      if (request.method !== 'GET' || request.url !== endpoint || request.socket.remoteAddress !== clientIP) {
        response.writeHead(404, { Connection: 'close' }).end();
        return;
      }
      record.passed = true;
      response.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'close',
        'Content-Security-Policy': "default-src 'none'", 'X-Content-Type-Options': 'nosniff'
      }).end('<!doctype html><meta charset="utf-8"><title>Polwave</title>' +
        '<h1>Local connection works</h1><p>This device can reach Polwave on your Wi-Fi.</p>' +
        '<p lang="fa" dir="rtl">ارتباط محلی برقرار است. این دستگاه روی وای‌فای به پُل‌وِیو دسترسی دارد.</p>');
    });
    try {
      const port = await new Promise((resolve, reject) => {
        record.server.once('error', reject);
        record.server.listen(0, localIP, () => resolve(record.server.address().port));
      });
      record.url = `http://${localIP}:${port}${endpoint}`;
      current = record;
      record.server.unref();
      record.server.on('error', close);
      timeout = setTimeout(close, 180000);
      timeout.unref();
      return status();
    } catch {
      return { error: 'localCheckUnavailable' };
    } finally { opening = false; }
  }

  return { start, status, close };
}

module.exports = { createDeviceCheck };
