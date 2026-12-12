const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const exec = promisify(execFile);
const { repository, compareVersion, fetchManifest, downloadAsset } = require('./release-feed.cjs');

const manualDownload = repository + '/releases/latest';
const interval = 6 * 60 * 60 * 1000;

async function launch(command, args) {
  const process = spawn(command, args, { stdio: 'ignore', detached: true, windowsHide: true });
  await new Promise((resolve, reject) => {
    process.once('spawn', resolve);
    process.once('error', reject);
  });
  process.unref();
}

function createUpdater({ app, safeToInstall, publish }) {
  const runningVersion = app.getVersion();
  const supportedArchitecture = process.arch === 'arm64' || process.arch === 'x64';
  const mac = process.platform === 'darwin';
  const platform = mac && supportedArchitecture ? `mac-${process.arch}`
    : process.platform === 'win32' && process.arch === 'x64' ? 'win-x64' : null;
  let state = { phase: 'idle', version: runningVersion, enabled: true };
  let busy = false;
  let scheduler;
  let retry;
  let pending;
  let preferenceFile;
  let previousInstall;

  const snapshot = () => ({ ...state });
  function reflect(phase, detail = {}) {
    state = { enabled: state.enabled, phase, version: runningVersion, ...detail };
    publish(snapshot());
  }

  async function clearPending() {
    if (!pending) return;
    const directory = pending.directory;
    pending = null;
    await fs.rm(directory, { recursive: true, force: true }).catch(() => {});
  }

  async function installationLocation() {
    const executable = await fs.realpath(process.execPath);
    if (mac) {
      const match = /^(.*\.app)\/Contents\/MacOS\/Polwave$/.exec(executable);
      if (!match || match[1].startsWith('/Volumes/')) return null;
      const bundle = match[1];
      if ((await fs.stat(bundle)).uid !== process.getuid()) return null;
      await fs.access(path.dirname(bundle), constants.W_OK);
      return bundle;
    }
    const root = path.dirname(executable);
    if (path.basename(executable).toLowerCase() !== 'polwave.exe') return null;
    await fs.access(path.join(root, 'Uninstall Polwave.exe'));
    return root;
  }

  async function install() {
    if (!pending || busy) return;
    clearTimeout(retry);
    if (!state.enabled && !pending.manual) {
      await clearPending();
      reflect('idle');
      return;
    }
    if (!await safeToInstall()) {
      reflect('waiting', { available: pending.version });
      retry = setTimeout(() => { void install(); }, 6000);
      retry.unref();
      return;
    }
    busy = true;
    const { directory, location, assetPath, version } = pending;
    reflect('installing', { available: version });
    try {
      if (mac) {
        const candidate = path.join(directory, 'Polwave.app');
        const worker = path.join(directory, 'update-swap');
        const original = path.join(process.resourcesPath, 'update-swap');
        await exec('/usr/bin/ditto', ['-x', '-k', assetPath, directory], { timeout: 180000 });
        await exec('/usr/bin/codesign', ['--verify', '--deep', '--strict', candidate], { timeout: 30000 });
        const { stdout } = await exec('/usr/bin/plutil', ['-extract', 'CFBundleShortVersionString', 'raw', '-o', '-',
          path.join(candidate, 'Contents', 'Info.plist')]);
        if (stdout.trim() !== version) throw new Error('Unexpected packaged version');
        const team = async bundle => {
          const info = await exec('/usr/bin/codesign', ['-d', '--verbose=4', bundle]);
          return /^TeamIdentifier=(.+)$/m.exec(info.stderr)?.[1];
        };
        const oldTeam = await team(location);
        if (!oldTeam || (oldTeam !== 'not set' && oldTeam !== await team(candidate))) {
          throw new Error('Update signature does not match the installed app');
        }
        await fs.copyFile(original, worker, constants.COPYFILE_EXCL);
        await fs.chmod(worker, 0o700);
        if (!await safeToInstall()) {
          await fs.rm(candidate, { recursive: true, force: true });
          await fs.unlink(worker);
          busy = false;
          return install();
        }
        await launch(worker, [String(process.pid), location, candidate, version]);
      } else {
        const integrity = crypto.createHash('sha256');
        const file = await fs.open(assetPath, 'r');
        for await (const chunk of file.createReadStream()) integrity.update(chunk);
        if (integrity.digest('hex') !== pending.asset.sha256) throw new Error('Staged installer was changed');
        await fs.writeFile(previousInstall, path.basename(directory), { mode: 0o600 });
        await launch(assetPath, ['/S', '--updated', '--force-run', '/D=' + location]);
      }
      pending = null;
      app.quit();
    } catch {
      await clearPending();
      reflect('error');
    } finally { busy = false; }
  }

  async function check(manual = false) {
    if (!app.isPackaged || !platform) {
      if (manual) reflect('development');
      return snapshot();
    }
    if (busy || pending || (!manual && !state.enabled)) return snapshot();
    busy = true;
    let directory;
    try {
      reflect('checking');
      const key = await fs.readFile(path.join(__dirname, 'update-public.pem'), 'utf8');
      const feed = await fetchManifest(key, undefined, platform);
      if (compareVersion(feed.version, runningVersion) <= 0) {
        reflect('current');
        return snapshot();
      }
      const asset = feed.assets[platform];
      let location;
      try { location = await installationLocation(); } catch { /* A manual install remains available. */ }
      if (!asset || !location) {
        reflect('manual', { available: feed.version });
        return snapshot();
      }
      const base = mac ? path.dirname(location) : app.getPath('temp');
      directory = await fs.mkdtemp(path.join(base, '.polwave-update-'));
      if (process.platform !== 'win32') await fs.chmod(directory, 0o700);
      const assetPath = path.join(directory, asset.name);
      await downloadAsset(feed.version, asset, assetPath, percent =>
        reflect('downloading', { available: feed.version, percent }));
      pending = { directory, location, assetPath, asset, version: feed.version, manual };
      directory = null;
    } catch {
      reflect('error');
    } finally {
      if (directory) await fs.rm(directory, { recursive: true, force: true }).catch(() => {});
      busy = false;
    }
    if (pending) await install();
    return snapshot();
  }

  async function setEnabled(value) {
    if (typeof value !== 'boolean') return snapshot();
    await fs.writeFile(preferenceFile, JSON.stringify({ enabled: value }), { mode: 0o600 });
    state.enabled = value;
    publish(snapshot());
    if (value) void check();
    return snapshot();
  }

  async function start() {
    preferenceFile = path.join(app.getPath('userData'), 'updates.json');
    previousInstall = path.join(app.getPath('userData'), 'previous-installer');
    await fs.mkdir(app.getPath('userData'), { recursive: true });
    if (platform === 'win-x64') {
      const cleanup = setTimeout(async () => {
        try {
          const name = (await fs.readFile(previousInstall, 'utf8')).trim();
          if (!/^\.polwave-update-[A-Za-z0-9]{6}$/.test(name)) return;
          const directory = path.join(app.getPath('temp'), name);
          await fs.unlink(path.join(directory, 'Polwave-Windows-x64-Setup.exe')).catch(error => {
            if (error.code !== 'ENOENT') throw error;
          });
          await fs.rmdir(directory).catch(error => { if (error.code !== 'ENOENT') throw error; });
          await fs.unlink(previousInstall);
        } catch { /* Retry cleanup the next time the app opens. */ }
      }, 60000);
      cleanup.unref();
    }
    try {
      const preferences = JSON.parse(await fs.readFile(preferenceFile, 'utf8'));
      if (typeof preferences.enabled === 'boolean') state.enabled = preferences.enabled;
    } catch { /* Default to checking for updates. */ }
    if (!app.isPackaged || !platform) return;
    const startup = setTimeout(() => { void check(); }, 8500);
    startup.unref();
    scheduler = setInterval(() => { void check(); }, interval);
    scheduler.unref();
  }

  return { start, check, setEnabled, snapshot, manualDownload, dispose: () => { clearInterval(scheduler); clearTimeout(retry); } };
}

module.exports = { createUpdater };
