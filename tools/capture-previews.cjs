const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs/promises');
const { routes } = require('../src/community.cjs');

async function capturePreviews() {
  const root = path.join(__dirname, '..');
  const output = path.join(root, 'docs', 'images');
  await fs.mkdir(output, { recursive: true });
  const url = pathToFileURL(path.join(root, 'src', 'ui', 'index.html')).href;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    await page.addInitScript(routes => {
      const tunnel = { name: 'utun4', ip: '198.18.0.1' };
      const demoSession = sessionStorage.getItem('polwave.preview-session') === 'active';
      window.bridge = {
        platform: 'darwin',
        inspect: async () => ({
          platform: 'mac', lan: { name: 'en0', ip: '192.168.10.8', mask: '255.255.255.0', router: '192.168.10.1' },
          tunnel, route: tunnel.name, tunnels: [tunnel], split: false, ipv6: true, forwarding: demoSession,
          provider: { name: 'Shadowrocket', confirmed: true }
        }),
        status: async () => demoSession ? { phase: 'running', available: true, owned: true }
          : { phase: 'idle', available: true },
        supportRoutes: async () => routes
      };
    }, routes);
    await page.goto(url);
    await page.getByText('Ready to set up', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Change language to Persian' }).click();
    await page.getByRole('button', { name: 'راه‌اندازی دستگاه', exact: true }).first().click();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(output, 'setup-fa.png'), animations: 'disabled' });
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'تغییر زبان به انگلیسی' }).click();
    await page.getByRole('button', { name: 'Support', exact: true }).click();
    await page.getByRole('combobox').selectOption('usdt-tron');
    await page.getByRole('img', { name: /Trust Wallet receiving QR/ }).evaluate(image => image.decode());
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(output, 'support.png'), animations: 'disabled' });

    await page.evaluate(() => {
      localStorage.setItem('polwave.devices', JSON.stringify([
        { id: 'preview-tv', type: 'tv', name: 'Living room TV', ip: '192.168.10.26', dns1: '1.1.1.1', dns2: '1.0.0.1', enabled: true },
        { id: 'preview-xbox', type: 'xbox', name: 'Xbox', ip: '192.168.10.31', dns1: '1.1.1.1', dns2: '1.0.0.1', enabled: false }
      ]));
      sessionStorage.setItem('polwave.preview-session', 'active');
    });
    await page.setViewportSize({ width: 1400, height: 1000 });
    await page.reload();
    await page.getByRole('button', { name: 'Stop sharing', exact: true }).waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(output, 'connection.png'), animations: 'disabled' });
  } finally {
    await browser.close();
  }
}

capturePreviews().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
