const { app, BrowserWindow, ipcMain, clipboard, powerMonitor, shell, Menu, protocol } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const network = require('./network.cjs');
const diagnostics = require('./diagnostics.cjs');
const gaming = require('./gaming.cjs');
const dnsPresets = require('./dns-presets.cjs');
const gateway = require('./gateway.cjs');
const { createDeviceCheck } = require('./device-check.cjs');
const { createUpdater } = require('./updater.cjs');
const community = require('./community.cjs');

const uiScheme = 'polwave';
const uiPage = 'polwave://desktop/index.html';
const uiRoot = path.join(__dirname, 'ui');
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.woff2': 'font/woff2'
};
protocol.registerSchemesAsPrivileged([{ scheme: uiScheme, privileges: { standard: true, secure: true } }]);

async function uiResource(request) {
  const url = new URL(request.url);
  const localAsset = /^\/(?:index\.html|styles\.css|i18n\.js|app\.js|assets\/[a-z0-9-]+\.(?:png|woff2))$/;
  if (request.method !== 'GET' || url.host !== 'desktop' || !localAsset.test(url.pathname)) {
    return new Response(null, { status: 404 });
  }
  try {
    const file = await fs.readFile(path.join(uiRoot, url.pathname.slice(1)));
    return new Response(file, {
      headers: { 'Content-Type': contentTypes[path.extname(url.pathname)], 'X-Content-Type-Options': 'nosniff' }
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}

let window;
let exitProbe = false;
let speedProbe = false;
let connectionProbe = false;
let gameProbe = false;
const deviceCheck = createDeviceCheck();
const updates = createUpdater({
  app,
  safeToInstall: async () => {
    if (gateway.busy() || exitProbe || speedProbe || connectionProbe || gameProbe) return false;
    return (await gateway.status()).phase !== 'running' && !gateway.busy();
  },
  publish: state => { if (window && !window.isDestroyed()) window.webContents.send('polwave:updates', state); }
});

function createWindow() {
  window = new BrowserWindow({
    title: 'Polwave', width: 1400, height: 900, minWidth: 720, minHeight: 620,
    backgroundColor: '#0d0e18', show: false,
    ...(process.platform === 'darwin' ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 22, y: 22 } } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'), sandbox: true,
      contextIsolation: true, nodeIntegration: false, spellcheck: false, devTools: !app.isPackaged
    }
  });
  const contents = window.webContents;
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-navigate', event => event.preventDefault());
  contents.on('will-attach-webview', event => event.preventDefault());
  contents.on('render-process-gone', gateway.endLease);
  contents.session.setPermissionRequestHandler((_contents, _permission, done) => done(false));
  contents.session.setPermissionCheckHandler(() => false);
  window.once('ready-to-show', () => window.show());
  window.on('closed', () => { gateway.endLease(); window = null; });
  void window.loadURL(uiPage);
}

function register(name, action) {
  ipcMain.handle('polwave:' + name, async (event, arg) => {
    if (!window || event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame
      || event.senderFrame.url.split('#', 1)[0] !== uiPage) {
      return { error: 'permissionDenied' };
    }
    try { return await action(arg); }
    catch { return { error: 'systemError' }; }
  });
}

register('inspect', network.inspect);
register('status', gateway.status);
register('start', input => updates.snapshot().phase === 'installing'
  ? { error: 'updateInProgress' } : gateway.start(input));
register('supportRoutes', () => community.routes);
register('openCommunity', async choice => {
  const url = community.externalTarget(choice);
  if (!url) return { error: 'systemError' };
  await shell.openExternal(url);
  return { ok: true };
});
register('gameProfiles', () => gaming.catalog);
register('dnsPresets', () => dnsPresets);
register('openGameLink', async input => {
  const url = gaming.externalTarget(input);
  if (!url) return { error: 'systemError' };
  await shell.openExternal(url);
  return { ok: true };
});
register('gameCheck', async input => {
  if (gameProbe) return { error: 'testBusy' };
  if (updates.snapshot().phase === 'installing') return { error: 'updateInProgress' };
  gameProbe = true;
  try { return await gaming.check(input); }
  finally { gameProbe = false; }
});
register('updateStatus', updates.snapshot);
register('updateCheck', () => updates.check(true));
register('updatePreference', updates.setEnabled);
register('updatePreviews', updates.setIncludePreviews);
register('openReleases', async () => {
  await shell.openExternal(updates.manualDownload());
  return { ok: true };
});
register('stop', gateway.stop);
register('reconfigure', gateway.reconfigure);
register('prepareMac', gateway.prepare);
register('openMacSharing', async () => {
  if (process.platform !== 'darwin') return { error: 'unsupported' };
  await shell.openExternal('x-apple.systempreferences:com.apple.Sharing-Settings.extension');
  return { ok: true };
});
register('connectivity', async () => {
  if (connectionProbe) return { error: 'testBusy' };
  connectionProbe = true;
  try {
    const snapshot = await network.inspect();
    return await diagnostics.connectivity(snapshot.dns?.slice(0, 2) ?? []);
  } finally { connectionProbe = false; }
});
register('deviceTestStart', async input => {
  const snapshot = await network.inspect();
  const candidate = network.validateDevice(input, snapshot.lan);
  if (candidate.error) return candidate;
  return deviceCheck.start(snapshot.lan.ip, candidate.ip);
});
register('deviceTestStatus', deviceCheck.status);
register('recover', gateway.recover);
register('copy', value => {
  if (typeof value !== 'string' || value.length > 20000) return { error: 'systemError' };
  clipboard.writeText(value);
  return { ok: true };
});
register('install', async () => {
  if (process.platform !== 'darwin') return { error: 'unsupported' };
  const file = app.isPackaged ? path.join(process.resourcesPath, 'Polwave Network Helper.pkg')
    : path.join(__dirname, '..', 'build', 'Polwave Network Helper.pkg');
  await fs.access(file);
  const error = await shell.openPath(file);
  return error ? { error: 'helperMissing' } : { ok: true };
});

register('hotspot', async () => {
  if (process.platform !== 'win32') return { error: 'unsupported' };
  await shell.openExternal('ms-settings:network-mobilehotspot');
  return { ok: true };
});

register('egress', async options => {
  if (exitProbe) return { error: 'testBusy' };
  exitProbe = true;
  try {
    const start = await network.inspect();
    const result = await diagnostics.publicIP();
    const endpoint = options?.serverRegion === true && start.provider?.serverIP
      ? await diagnostics.publicIP(start.provider.serverIP).catch(() => null) : null;
    const end = await network.inspect();
    if (start.route !== end.route || start.tunnel?.ip !== end.tunnel?.ip || start.lan?.ip !== end.lan?.ip
      || (options?.serverRegion === true && start.provider?.serverIP !== end.provider?.serverIP)) {
      return { error: 'routeChanged' };
    }
    return { ...result, endpoint: endpoint ? { city: endpoint.city, region: endpoint.region, country: endpoint.country } : null,
      route: end.route, tunnelIP: end.tunnel?.ip ?? null, localIP: end.lan?.ip ?? null };
  } catch {
    return { error: 'testUnavailable' };
  } finally {
    exitProbe = false;
  }
});

register('speed', async () => {
  if (speedProbe) return { error: 'testBusy' };
  speedProbe = true;
  try {
    const result = await diagnostics.speed();
    return result.samples.every(value => value === null) && result.down === null && result.up === null
      ? { error: 'testUnavailable' } : result;
  } finally {
    speedProbe = false;
  }
});

register('validate', async input => {
  if (input?.mode === 'dns') {
    const result = network.validateDNS(input);
    return result.error === 'invalidDns' ? { error: 'directInvalidDns' } : result;
  }
  const { lan } = await network.inspect();
  return network.validateDevice(input, lan);
});

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { window?.show(); window?.focus(); });
  app.whenReady().then(() => {
    protocol.handle(uiScheme, uiResource);
    if (process.platform === 'darwin') {
      Menu.setApplicationMenu(Menu.buildFromTemplate([
        { role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }
      ]));
    } else {
      Menu.setApplicationMenu(null);
    }
    createWindow();
    void updates.start().catch(() => {});
    powerMonitor.on('suspend', gateway.endLease);
    powerMonitor.on('lock-screen', gateway.endLease);
    app.on('activate', () => { if (!window) createWindow(); });
  });
  app.on('before-quit', () => { updates.dispose(); deviceCheck.close(); gateway.endLease(); });
  app.on('window-all-closed', () => app.quit());
}
