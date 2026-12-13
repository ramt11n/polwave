const { test, expect } = require('@playwright/test');
const { AxeBuilder } = require('@axe-core/playwright');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { validateDevice, validateDNS } = require('../src/network.cjs');
const { routes } = require('../src/community.cjs');
const { catalog } = require('../src/gaming.cjs');
const dnsPresets = require('../src/dns-presets.cjs');

const appURL = pathToFileURL(path.resolve('src/ui/index.html')).href;
const network = { platform: 'mac', provider: { name: 'Shadowrocket', confirmed: true, serverIP: null }, lan: { name: 'en0', ip: '192.168.10.8', mask: '255.255.255.0',
  router: '192.168.10.1' }, tunnel: { name: 'utun4', ip: '198.18.0.1' }, route: 'utun4',
  tunnels: [{ name: 'utun4', ip: '198.18.0.1' }], split: false, ipv6: true };
const ipAnswer = { ip: '203.0.113.8', city: 'Amsterdam', region: '', country: 'NL',
  route: 'utun4', tunnelIP: '198.18.0.1', localIP: '192.168.10.8' };

async function open(page, options = {}) {
  const unexpected = [];
  page.on('pageerror', error => unexpected.push(error.message));
  await page.exposeFunction('validateFixture', input => {
    if (input.mode !== 'dns') return validateDevice(input, network.lan);
    const result = validateDNS(input);
    return result.error === 'invalidDns' ? { error: 'directInvalidDns' } : result;
  });
  await page.addInitScript(({ gatewayNetwork, platform, helper, relay, egress, routes, catalog, dnsPresets }) => {
    window.simulatedNetwork = gatewayNetwork;
    window.simulatedStatus = { phase: 'idle', available: helper, relayAvailable: relay };
    window.fixtureUpdate = { phase: 'idle', version: '0.2.0', enabled: true, includePreviews: localStorage.getItem('preview-fixture') === 'true' };
    Object.defineProperty(window, "bridge", { value: {
      platform,
      inspect: async () => structuredClone(window.simulatedNetwork),
      status: async () => structuredClone(window.simulatedStatus),
      validate: window.validateFixture,
      supportRoutes: async () => routes,
      openCommunity: async choice => { window.externalChoice = choice; return { ok: true }; },
      updateStatus: async () => window.fixtureUpdate,
      updateCheck: async () => ({ ...window.fixtureUpdate, phase: 'current' }),
      updatePreference: async enabled => { window.fixtureUpdate = { ...window.fixtureUpdate, enabled }; return window.fixtureUpdate; },
      updatePreviews: async includePreviews => {
        localStorage.setItem('preview-fixture', String(includePreviews));
        window.fixtureUpdate = { ...window.fixtureUpdate, includePreviews };
        return window.fixtureUpdate;
      },
      openReleases: async () => { window.releaseOpened = true; return { ok: true }; },
      onUpdate: callback => { window.publishUpdate = callback; },
      start: async input => {
        window.lastStart = input;
        if (window.simulatedStartError) return { error: window.simulatedStartError };
        window.simulatedStatus = { phase: 'running', available: true, relayAvailable: relay, owned: true, revision: 'fixture' };
        return { ok: true, revision: 'fixture' };
      },
      reconfigure: async clients => { window.lastConfiguration = clients; return { ok: true }; },
      prepareMac: async () => {
        window.simulatedNetwork.forwarding = false;
        return { ok: true };
      },
      connectivity: async () => ({ dns: true, https: ['passed', 'certificate'] }),
      gameProfiles: async () => catalog,
      dnsPresets: async () => dnsPresets,
      openGameLink: async choice => { window.gameLink = choice; return { ok: true }; },
      gameCheck: async input => {
        window.gameInput = input;
        if (window.gameCheckError) return { error: window.gameCheckError };
        const answer = { state: 'answered', ms: 14 };
        const groups = [{ provider: 'vpn', rows: [
          { server: '10.8.0.1', answers: [{ state: 'timeout' }, answer] }
        ] }];
        if (input.compare) groups.push(
          { provider: 'cloudflare', rows: ['1.1.1.1', '1.0.0.1'].map(server => ({ server, answers: [answer, answer] })) },
          { provider: 'quad9', rows: [{ server: '9.9.9.9', state: 'outside' }] }
        );
        return { tunnel: window.simulatedNetwork.tunnel, groups };
      },
      deviceTestStart: async input => {
        window.deviceTest = { device: input.ip, url: 'http://192.168.10.8:4545/polwave-fixture', passed: false };
        return window.deviceTest;
      },
      deviceTestStatus: async () => window.deviceTest,
      stop: async () => { window.simulatedStatus = { phase: 'idle', available: true }; return { ok: true }; },
      recover: async () => { window.simulatedStatus = { phase: 'idle', available: true }; return { ok: true }; },
      install: async () => { window.simulatedStatus.available = true; return { ok: true }; },
      egress: async () => window.simulatedEgressError ? { error: 'testUnavailable' } : egress,
      speed: async () => ({ samples: [71, 84, null], down: 12.35, up: 7.01 }),
      copy: async value => { window.copiedValue = value; return { ok: true }; }
    } });
  }, { gatewayNetwork: options.network ?? network, platform: options.platform ?? 'darwin',
    helper: options.helper ?? true, relay: options.relay ?? true, egress: ipAnswer, routes, catalog, dnsPresets });
  await page.goto(appURL);
  await expect(page.getByText('Wi-Fi detected', { exact: true })).toBeVisible();
  return unexpected;
}

const setup = page => page.getByRole('button', { name: 'Set up a device', exact: true }).first();
async function reachInstructions(page, ip = '192.168.10.26') {
  await setup(page).click();
  await page.getByRole('dialog').getByLabel('Device IPv4', { exact: true }).fill(ip);
  await page.getByRole('dialog').getByRole('button', { name: 'Continue', exact: true }).click();
}

test('device wizard validates, starts, compares both outcomes and stops', async ({ page }) => {
  const unexpected = await open(page);
  await reachInstructions(page, '192.168.10.8');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('alert')).toContainText('computer and router');
  await dialog.getByLabel('Device IPv4', { exact: true }).fill('۱۹۲.۱۶۸.۱۰.۲۶');
  await dialog.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: 'Update your device' })).toBeFocused();
  await expect(dialog.getByText('192.168.10.26')).toBeVisible();
  await dialog.getByRole('button', { name: 'Copy Gateway' }).click();
  expect(await page.evaluate(() => window.copiedValue)).toBe('192.168.10.8');

  await dialog.getByRole('button', { name: 'Start sharing' }).click();
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click();
  await dialog.getByRole('button', { name: 'Compare IPv4 addresses', exact: true }).last().click();
  await expect(dialog.getByRole('alert')).toContainText('Enter a valid IPv4');
  await dialog.getByRole('button', { name: 'Check public IPv4' }).click();
  await expect(dialog.getByText('203.0.113.8')).toBeVisible();
  await dialog.getByLabel('Device public IPv4', { exact: true }).fill('203.0.113.9');
  await dialog.getByRole('button', { name: 'Compare IPv4 addresses', exact: true }).last().click();
  await expect(dialog.getByRole('status').first()).toContainText('addresses differ');

  await dialog.getByLabel('Device public IPv4', { exact: true }).fill('203.0.113.8');
  await dialog.getByRole('button', { name: 'Compare IPv4 addresses', exact: true }).last().click();
  await expect(dialog.getByRole('status').first()).toContainText('addresses matched');
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('Sharing · IPv4 exits match', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Stop sharing' }).click();
  await expect(page.getByRole('button', { name: 'Start sharing', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Stop sharing' })).toHaveCount(0);
  expect(unexpected).toEqual([]);
});

test('missing helper, cancelled approval, route change and recovery remain visible and actionable', async ({ page }) => {
  await open(page, { helper: false });
  await reachInstructions(page);
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Start sharing' })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Install helper' }).click();
  await dialog.getByRole('button', { name: 'Refresh' }).click();
  await expect(dialog.getByRole('button', { name: 'Start sharing' })).toBeEnabled();
  await page.evaluate(() => { window.simulatedStartError = 'permissionDenied'; });
  await dialog.getByRole('button', { name: 'Start sharing' }).click();
  await expect(dialog.getByRole('alert')).toContainText('administrator approval');
  await page.evaluate(() => { window.simulatedStartError = null; });
  await dialog.getByRole('button', { name: 'Start sharing' }).click();
  await expect(dialog.getByRole('button', { name: 'Verify' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await page.evaluate(() => { window.simulatedStatus = { phase: 'paused', available: true, reason: 'routeChanged' }; });
  await page.getByRole('button', { name: 'Refresh' }).click();
  await expect(page.getByText('Sharing paused', { exact: true })).toBeVisible();
  await page.evaluate(() => { window.simulatedStatus = { phase: 'recovery', available: true }; });
  await page.getByRole('button', { name: 'Refresh' }).click();
  await page.getByRole('button', { name: 'Restore network settings' }).click();
  await expect(page.getByText('Ready to set up', { exact: true })).toBeVisible();
});

test('diagnostics label the computer route, handle endpoint failures and redact the copied summary', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Diagnostics', exact: true }).click();
  await page.evaluate(() => { window.simulatedEgressError = true; });
  await page.getByRole('button', { name: 'Check public IPv4' }).click();
  await expect(page.getByRole('status')).toContainText('test service did not respond');
  await page.evaluate(() => { window.simulatedEgressError = false; });
  await page.getByRole('button', { name: 'Check public IPv4' }).click();
  await expect(page.getByText('Amsterdam, NL')).toBeVisible();
  await page.getByRole('button', { name: 'Run speed test' }).click();
  await expect(page.getByText('12.35', { exact: true })).toBeVisible();
  await expect(page.getByText('HTTPS attempts without a response · 1/3')).toBeVisible();
  await page.getByRole('button', { name: 'Copy redacted summary' }).click();
  expect(await page.evaluate(() => window.copiedValue)).not.toMatch(/192\.168|203\.0|utun4/);
});

test('Persian direction, keyboard focus, locale persistence and numeric left-to-right isolation', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Change language to Persian' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fa');
  await expect(page.locator('bdi').getByText('192.168.10.8')).toHaveAttribute('dir', 'ltr');
  await page.getByRole('button', { name: 'راه‌اندازی دستگاه', exact: true }).first().click();
  await expect(page.getByRole('dialog').getByLabel('IPv4 دستگاه')).toHaveAttribute('dir', 'ltr');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'پل اتصال' })).toBeVisible();
});

test('Windows shell labels diagnostic-only status without offering gateway start', async ({ page }) => {
  await open(page, { platform: 'win32' });
  await expect(page.getByText(/This build can inspect your Windows connection/)).toBeVisible();
  await expect(setup(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Open diagnostics' }).first().click();
  await expect(page.getByRole('heading', { name: 'Network details' })).toBeVisible();
  await page.getByRole('button', { name: 'Gaming', exact: true }).click();
  await expect(page.getByText('Game guides work on Windows.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Check game DNS' })).toHaveCount(0);
});

test('a direct DNS profile stays out of an active macOS VPN sharing session', async ({ page }) => {
  const unexpected = await open(page);
  await reachInstructions(page);
  const dialog = page.getByRole('dialog');
  const start = () => dialog.getByRole('button', { name: 'Start sharing', exact: true }).click();
  await start();
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Stop sharing', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Set up device DNS', exact: true }).click();
  const mode = dialog.getByLabel('Connection mode');
  await expect(mode).toHaveValue('dns');
  await mode.selectOption('vpn');
  await dialog.getByLabel('Device IPv4', { exact: true }).fill('192.168.10.60');
  await mode.selectOption('dns');
  await dialog.getByLabel('Device name (optional)').fill('Direct Xbox');
  await dialog.getByLabel('DNS provider').selectOption({ label: 'Radar Game' });
  await expect(dialog.getByLabel('Primary DNS', { exact: true })).toHaveValue('10.202.10.10');
  await expect(dialog.getByText('Availability depends on your ISP.', { exact: false })).toBeVisible();
  await mode.selectOption('vpn');
  await expect(dialog.getByLabel('Device IPv4', { exact: true })).toHaveValue('192.168.10.60');
  await mode.selectOption('dns');
  await expect(dialog.getByLabel('DNS provider')).toHaveValue('radar');
  await dialog.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: 'Apply DNS on your device' })).toBeVisible();
  await expect(dialog.getByText('10.202.10.11', { exact: true })).toBeVisible();
  await expect(dialog.getByText('192.168.10.8', { exact: true })).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Start sharing', exact: true })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Done', exact: true }).click();
  expect(await page.evaluate(() => window.lastConfiguration ?? null)).toBeNull();
  await page.getByRole('button', { name: 'Stop sharing', exact: true }).click();
  await page.getByRole('button', { name: 'Start sharing', exact: true }).click();
  expect(await page.evaluate(() => window.lastStart.devices.map(device => device.ip))).toEqual(['192.168.10.26']);
  const dns = page.getByRole('listitem').filter({ hasText: 'Direct Xbox' });
  await expect(dns.getByText('DNS only')).toBeVisible();
  await expect(dns.getByRole('button', { pressed: true })).toHaveCount(0);
  expect(unexpected).toEqual([]);
});

test('Windows can save and reopen a Persian custom DNS-only setup without a VPN or helper', async ({ page }) => {
  await open(page, { platform: 'win32', helper: false, network: { ...network, tunnel: null } });
  await page.getByRole('button', { name: 'Change language to Persian' }).click();
  await page.getByRole('button', { name: 'تنظیم DNS دستگاه' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('سرویس DNS').selectOption('xodns');
  await expect(dialog.getByText(/در پنل سرویس ثبت کنید/)).toBeVisible();
  await dialog.getByLabel('DNS اصلی', { exact: true }).fill('invalid');
  await expect(dialog.getByLabel('سرویس DNS')).toHaveValue('');
  await dialog.locator('button[type="submit"]').click();
  await expect(dialog.getByRole('alert')).toContainText('یک نشانی IPv4 معتبر');
  await dialog.getByLabel('DNS اصلی', { exact: true }).fill('۱۹۲.۱۶۸.۱۰.۲');
  await dialog.getByLabel('DNS دوم (اختیاری)', { exact: true }).fill('');
  await dialog.locator('button[type="submit"]').click();
  await expect(dialog.getByRole('heading', { name: 'وارد کردن DNS روی دستگاه' })).toBeVisible();
  await expect(dialog.locator('bdi').getByText('192.168.10.2')).toHaveAttribute('dir', 'ltr');
  await dialog.getByRole('button', { name: 'کپی DNS اصلی' }).click();
  expect(await page.evaluate(() => window.copiedValue)).toBe('192.168.10.2');
  await page.reload();
  const card = page.getByRole('listitem').filter({ hasText: 'فقط DNS' });
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: /مقادیر/ }).click();
  await expect(dialog.getByText('192.168.10.2', { exact: true })).toBeVisible();
});

test('DNS forwarding can change the upstream resolver without changing the saved console DNS', async ({ page }) => {
  const unexpected = await open(page);
  await reachInstructions(page);
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Start sharing', exact: true }).click();
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Stop sharing', exact: true })).toBeVisible();
  const before = await page.evaluate(() => window.lastStart.devices[0]);
  await page.getByRole('button', { name: 'Forward DNS through this Mac' }).click();
  await expect(dialog.getByRole('checkbox', { name: 'Forward DNS through this Mac' })).toBeChecked();
  await dialog.getByLabel('DNS provider').selectOption('403');
  await expect(dialog.getByLabel('Upstream primary DNS')).toHaveValue('10.202.10.202');
  await dialog.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(dialog.getByText('Keep your console’s current network settings', { exact: false })).toBeVisible();
  const [after] = await page.evaluate(() => window.lastConfiguration);
  expect(after).toEqual({ ...before, dnsForward: { dns1: '10.202.10.202', dns2: '10.202.10.102' } });
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByText('DNS via this Mac', { exact: true })).toBeVisible();
  await expect(page.getByText('Forwarded DNS replies', { exact: false })).toBeVisible();
  expect(unexpected).toEqual([]);
});

test('Gaming opens official links, compares DNS only on opt-in, and leaves sharing running', async ({ page }) => {
  const unexpected = await open(page);
  await page.evaluate(() => { window.simulatedStatus = { phase: 'running', available: true, revision: 'active' }; });
  await page.getByRole('button', { name: 'Gaming', exact: true }).click();
  const main = page.getByRole('main');
  await expect(main.getByRole('button', { name: 'EA SPORTS FC 27' })).toHaveAttribute('aria-pressed', 'true');
  await expect(main.getByRole('group', { name: 'Choose a game' }).getByRole('button')).toHaveCount(5);
  await main.getByRole('button', { name: 'Verify EA account link' }).click();
  expect(await page.evaluate(() => window.gameLink)).toEqual({ game: 'fc', link: 'account' });
  await main.getByRole('button', { name: 'Check game DNS' }).click();
  await expect(main.getByText('Timed out')).toBeVisible();
  expect(await page.evaluate(() => window.gameInput)).toEqual({ game: 'fc', compare: false });
  await expect(main.getByRole('button', { name: 'Copy DNS pair' })).toHaveCount(0);
  await main.getByRole('checkbox', { name: 'Compare with Cloudflare and Quad9' }).check();
  await main.getByRole('button', { name: 'Check game DNS' }).click();
  await expect(main.getByText('Skipped. The resolver is outside the VPN route.')).toBeVisible();
  await main.getByRole('button', { name: 'Copy DNS pair' }).click();
  expect(await page.evaluate(() => window.copiedValue)).toBe('1.1.1.1\n1.0.0.1');
  expect(await page.evaluate(() => window.simulatedStatus.revision)).toBe('active');
  await main.getByRole('button', { name: 'Fortnite' }).click();
  await expect(main.getByText('Timed out')).toHaveCount(0);
  await expect(main.getByText(/compare your displayed ping/)).toBeVisible();
  await page.evaluate(() => { window.gameCheckError = 'gameRouteChanged'; });
  await main.getByRole('button', { name: 'Check game DNS' }).click();
  await expect(main.getByText(/The VPN route or DNS changed/)).toBeVisible();
  expect(unexpected).toEqual([]);
});

test('WCAG automated checks for dashboard, setup, and Persian diagnostics', async ({ page }) => {
  await open(page);
  const audit = async () => {
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(violations.map(item => ({ id: item.id, nodes: item.nodes.map(node => node.target) }))).toEqual([]);
  };
  await audit();
  await setup(page).click();
  await audit();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Set up device DNS', exact: true }).click();
  await page.getByRole('dialog').getByLabel('DNS provider').selectOption('403');
  await audit();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Change language to Persian' }).click();
  await page.getByRole('button', { name: 'عیب‌یابی', exact: true }).click();
  await audit();
  await page.getByRole('button', { name: 'بازی آنلاین', exact: true }).click();
  await page.getByRole('checkbox', { name: /Cloudflare/ }).check();
  await page.getByRole('button', { name: 'بررسی DNS بازی' }).click();
  await expect(page.getByRole('button', { name: 'کپی جفت DNS' })).toBeVisible();
  await audit();
});

test('no width overflow at compact and desktop viewports in both directions', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Gaming', exact: true }).click();
  await page.getByRole('checkbox', { name: /Cloudflare/ }).check();
  await page.getByRole('button', { name: 'Check game DNS' }).click();
  await expect(page.getByRole('button', { name: 'Copy DNS pair' })).toBeVisible();
  for (const width of [390, 720, 1400]) {
    await page.setViewportSize({ width, height: 840 });
    for (const locale of ['en', 'fa']) {
      if (locale === 'fa') await page.getByRole('button', { name: 'Change language to Persian' }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      if (locale === 'fa') await page.getByRole('button', { name: 'تغییر زبان به انگلیسی' }).click();
    }
  }
});

test('support requires selecting a network and keeps the address, QR and wallet action in sync', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Support', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Support Polwave' })).toBeVisible();
  await expect(page.getByRole('img', { name: /Trust Wallet receiving QR/ })).toHaveCount(0);
  const a = routes[0];
  const b = routes[1];
  const picker = page.getByRole('combobox', { name: 'Select an asset and its exact network' });
  await picker.selectOption(a.id);
  await expect(page.getByRole('img', { name: /Trust Wallet receiving QR/ })).toHaveAttribute('src', 'assets/wallet-' + a.id + '.png');
  await picker.selectOption(b.id);
  const qr = page.getByRole('img', { name: /Trust Wallet receiving QR/ });
  expect(await qr.evaluate(async image => { await image.decode(); return image.naturalWidth; })).toBeGreaterThan(0);
  await expect(page.getByRole('textbox', { name: 'Receiving address' })).toHaveValue(b.address);
  await page.getByRole('button', { name: 'Copy address' }).click();
  expect(await page.evaluate(() => window.copiedValue)).toBe(b.address);
  await page.getByRole('button', { name: 'Open Trust Wallet' }).click();
  expect(await page.evaluate(() => window.externalChoice)).toBe('wallet-' + b.id);
  await page.getByRole('button', { name: 'Report on GitHub' }).click();
  expect(await page.evaluate(() => window.externalChoice)).toBe('report');
});

test('settings expose the installed version, update preference, download progress and installation overlay', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(page.getByText('0.2.0', { exact: true })).toBeVisible();
  const automatic = page.getByRole('button', { name: 'Automatic updates' });
  await automatic.click();
  await expect(automatic).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Check and update' }).click();
  await expect(page.getByText('You’re up to date on the stable channel.')).toBeVisible();
  const previews = page.getByRole('button', { name: 'Include preview releases' });
  await expect(previews).toHaveAttribute('aria-pressed', 'false');
  await previews.click();
  await expect(previews).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(previews).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Check and update' }).click();
  await expect(page.getByText('You’re up to date, including previews.')).toBeVisible();
  await page.evaluate(() => window.publishUpdate({ ...window.fixtureUpdate, phase: 'manual', available: '0.2.1', preview: true }));
  await expect(page.getByText('· Preview', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Open this release' }).click();
  expect(await page.evaluate(() => window.releaseOpened)).toBe(true);
  await page.evaluate(() => window.publishUpdate({ ...window.fixtureUpdate, phase: 'downloading', available: '0.2.1', percent: 45 }));
  await expect(page.getByRole('progressbar')).toHaveAttribute('value', '45');
  await page.evaluate(() => window.publishUpdate({ ...window.fixtureUpdate, phase: 'installing', available: '0.2.1' }));
  await expect(page.getByRole('dialog', { name: 'Installing update…' })).toBeVisible();
  await page.evaluate(() => window.publishUpdate({ ...window.fixtureUpdate, phase: 'error' }));
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(page.getByText(/update could not be completed/)).toBeVisible();
});

test('the main power control starts all saved devices and applying one change leaves the other enabled', async ({ page }) => {
  await open(page);
  await reachInstructions(page);
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Add device', exact: true }).click();
  await dialog.getByRole('radio', { name: 'Smart TV' }).check();
  await dialog.getByLabel('Device name (optional)').fill('Living room TV');
  await dialog.getByLabel('Device IPv4', { exact: true }).fill('192.168.10.27');
  await dialog.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(dialog.getByText(/TV shows a certificate warning/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Test device on Wi-Fi' }).click();
  await expect(dialog.getByText('http://192.168.10.8:4545/polwave-fixture')).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();

  await page.getByRole('button', { name: 'Start sharing', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Stop sharing', exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.lastStart.devices.map(device => device.ip))).toEqual(['192.168.10.26', '192.168.10.27']);
  const xbox = page.getByRole('listitem').filter({ hasText: '192.168.10.26' });
  await xbox.getByRole('button', { name: 'Enabled', exact: true }).click();
  await expect(xbox.getByRole('button', { name: 'Paused' })).toBeVisible();
  expect(await page.evaluate(() => window.lastConfiguration.map(device => device.enabled))).toEqual([false, true]);

  page.once('dialog', confirm => confirm.accept());
  await xbox.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(xbox).toHaveCount(0);
  expect(await page.evaluate(() => window.lastConfiguration.map(device => device.ip))).toEqual(['192.168.10.27']);
  await page.getByRole('button', { name: 'Stop sharing' }).click();
  await page.reload();
  await expect(page.getByRole('listitem').filter({ hasText: 'Living room TV' })).toBeVisible();
});

test('diagnostics show the VPN identity, separate TLS from DNS, and clear the guarded forwarding conflict', async ({ page }) => {
  await open(page, { network: { ...network, forwarding: true } });
  await expect(page.getByText('Shadowrocket', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Diagnostics', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Laptop sharing status' })).toBeVisible();
  await page.getByRole('button', { name: 'Check DNS and HTTPS' }).click();
  await expect(page.getByText('The laptop could not validate a site certificate.', { exact: false })).toBeVisible();
  page.once('dialog', confirm => confirm.accept());
  await page.getByRole('button', { name: 'Turn off unused forwarding' }).click();
  await expect(page.getByRole('button', { name: 'Turn off unused forwarding' })).toHaveCount(0);
});
