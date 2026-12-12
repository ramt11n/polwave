const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
(async () => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'polwave-test-'));
  const binary = path.resolve(process.argv[2] ||
    (process.arch === 'arm64' ? 'release/mac-arm64' : 'release/mac') + '/Polwave.app/Contents/MacOS/Polwave');
  const started = performance.now();
  const child = spawn(binary, ['--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0',
    '--user-data-dir=' + temp], { stdio: ['ignore', 'ignore', 'pipe'] });
  const exited = new Promise(resolve => { child.once('exit', resolve); child.once('error', resolve); });
  let browser;
  try {
    const endpoint = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Desktop startup timeout')), 55000);
      child.on('error', error => { clearTimeout(timeout); reject(error); });
      child.on('exit', (code, signal) => { clearTimeout(timeout); reject(new Error('Desktop exited: ' + (signal || code))); });
      child.stderr.on('data', data => {
        const match = /DevTools listening on (ws:\/\/[^\s]+)/.exec(String(data));
        if (match) { clearTimeout(timeout); resolve(match[1]); }
        else console.error(String(data).trim().slice(0, 250));
      });
    });
    browser = await chromium.connectOverCDP(endpoint);
    const context = browser.contexts()[0];
    const page = context.pages().find(tab => tab.url().startsWith('polwave:')) || await context.waitForEvent('page', { timeout: 15000 });
    page.on('console', message => console.error('renderer:', message.type(), message.text().slice(0, 300)));
    page.on('pageerror', error => console.error('page error:', error.message));
    await page.waitForLoadState('domcontentloaded', { timeout: 15000 });
    try {
      await page.getByRole('heading', { name: 'Connection bridge' }).waitFor({ timeout: 9000 });
    } catch (error) {
      console.error(JSON.stringify(await Promise.all(context.pages().map(tab => tab.evaluate(() => ({
        scheme: location.protocol, path: location.pathname.slice(-50), title: document.title,
        main: document.querySelector('main')?.textContent?.trim().slice(0, 75),
        scripts: [...document.scripts].map(script => new URL(script.src).pathname.split('/').at(-1)),
        bridgeType: typeof window.bridge
      }))))));
      throw error;
    }
    const windowMs = Math.round(performance.now() - started);
    await page.getByText('Checking network…', { exact: true }).waitFor({ state: 'hidden', timeout: 15000 });
    const networkReadyMs = Math.round(performance.now() - started);
    const inspected = await page.evaluate(() => window.bridge.inspect());
    if (inspected.error || inspected.platform !== 'mac') throw new Error('Native network IPC failed');
    if (inspected.lan) await page.getByText('Wi-Fi detected', { exact: true }).waitFor();
    if (inspected.forwarding) await page.getByText('macOS IPv4 forwarding is already on.', { exact: false }).waitFor();
    await page.getByRole('button', { name: 'Diagnostics', exact: true }).click();
    await page.getByRole('heading', { name: 'Network details' }).waitFor();
    await page.getByRole('button', { name: 'Change language to Persian' }).click();
    if (await page.getAttribute('html', 'dir') !== 'rtl') throw Error('Expected Persian direction');
    console.log(JSON.stringify({ launched: true, windowMs, networkReadyMs, networkIPC: true, wifiDetected: Boolean(inspected.lan),
      tunnelDetected: Boolean(inspected.tunnel), existingForwardingDetected: inspected.forwarding, persianRTL: true }));
  } finally {
    await browser?.close();
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await exited;
    await fs.rm(temp, { recursive: true, force: true, maxRetries: 4 });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
