const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs/promises');

async function capturePreviews() {
  const root = path.join(__dirname, '..');
  const output = path.join(root, 'docs', 'images');
  await fs.mkdir(output, { recursive: true });
  const url = pathToFileURL(path.join(root, 'src', 'ui', 'index.html')).href;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    await page.addInitScript(() => {
      const tunnel = { name: 'utun4', ip: '198.18.0.1' };
      window.bridge = {
        platform: 'darwin',
        inspect: async () => ({
          platform: 'mac', lan: { name: 'en0', ip: '192.168.10.8', mask: '255.255.255.0', router: '192.168.10.1' },
          tunnel, route: tunnel.name, tunnels: [tunnel], split: false, ipv6: true, forwarding: false
        }),
        status: async () => ({ phase: 'idle', available: true })
      };
    });
    await page.goto(url);
    await page.getByText('Ready to set up', { exact: true }).waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(output, 'connection.png'), animations: 'disabled' });
    await page.getByRole('button', { name: 'Change language to Persian' }).click();
    await page.getByRole('button', { name: 'راه‌اندازی دستگاه', exact: true }).first().click();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(output, 'setup-fa.png'), animations: 'disabled' });
  } finally {
    await browser.close();
  }
}

capturePreviews().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
