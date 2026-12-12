const fs = require('node:fs/promises');
const { createHash } = require('node:crypto');
const { createReadStream } = require('node:fs');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const os = require('node:os');
const path = require('node:path');
const { version } = require('../package.json');
const { assetName } = require('../src/release-feed.cjs');
const exec = promisify(execFile);

async function checkMacRelease(directory, files) {
  if (process.platform !== 'darwin') throw new Error('Public release staging requires macOS to validate the apps.');
  const adHoc = process.env.POLWAVE_MAC_SIGNING === 'adhoc';
  for (const [source] of files) {
    const file = path.join(directory, source);
    if (source.endsWith('.dmg')) {
      if (adHoc) await exec('/usr/bin/hdiutil', ['verify', file]);
      else await exec('/usr/bin/xcrun', ['stapler', 'validate', file]);
    }
    if (!source.endsWith('.zip')) continue;
    const staging = await fs.mkdtemp(path.join(os.tmpdir(), 'polwave-release-check-'));
    try {
      await exec('/usr/bin/ditto', ['-x', '-k', file, staging]);
      const app = path.join(staging, 'Polwave.app');
      await exec('/usr/bin/codesign', ['--verify', '--deep', '--strict', app]);
      const { stdout } = await exec('/usr/bin/plutil', ['-extract', 'CFBundleShortVersionString', 'raw', '-o', '-',
        path.join(app, 'Contents', 'Info.plist')]);
      if (stdout.trim() !== version) throw new Error('Unexpected packaged version: ' + source);
      if (!adHoc) {
        await exec('/usr/bin/xcrun', ['stapler', 'validate', app]);
        await exec('/usr/sbin/spctl', ['--assess', '--type', 'execute', app]);
      }
    } finally { await fs.rm(staging, { recursive: true, force: true }); }
  }
}

async function stage() {
  const root = path.join(__dirname, '..');
  const output = path.join(root, 'build', 'publish-v' + version);
  const release = path.join(root, 'release');
  const files = [
    ...['AppleSilicon', 'Intel', 'Universal'].map(label => [
      `Polwave-${version}-macOS-${label}.dmg`, `Polwave-macOS-${label}.dmg`
    ]),
    ...['mac-arm64', 'mac-x64', 'mac'].map(platform => {
      const file = assetName(platform, version);
      return [file, file];
    }),
    [`Polwave-${version}-Windows-x64-Setup.exe`, assetName('win-x64', version)]
  ];
  await Promise.all(files.map(([source]) => fs.access(path.join(release, source))));
  await checkMacRelease(release, files);
  await fs.mkdir(output, { recursive: true });
  const checksums = [];
  for (const [source, name] of files) {
    const file = path.join(release, source);
    const target = path.join(output, name);
    try { await fs.link(file, target); }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const [old, current] = await Promise.all([fs.stat(target), fs.stat(file)]);
      if (old.ino !== current.ino) throw new Error('Staging directory already contains a different ' + name);
    }
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(target)) hash.update(chunk);
    checksums.push(hash.digest('hex') + '  ' + name);
  }
  await fs.writeFile(path.join(output, 'SHA256SUMS.txt'), checksums.join('\n') + '\n');
  console.log(output);
}
stage().catch(error => { console.error(error.message); process.exitCode = 1; });
