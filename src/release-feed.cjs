const crypto = require('node:crypto');
const { Transform, Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { createWriteStream } = require('node:fs');

const repository = 'https://github.com/ramt11n/polwave';
const releasesAPI = 'https://api.github.com/repos/ramt11n/polwave/releases';
const hosts = new Set(['github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com']);
const versionPattern = /^(0|[1-9][0-9]{0,7})\.(0|[1-9][0-9]{0,7})\.(0|[1-9][0-9]{0,7})$/;
const maxAsset = 512 * 1024 * 1024;

function compareVersion(left, right) {
  if (!versionPattern.test(left) || !versionPattern.test(right)) throw new Error('Invalid release version');
  const current = right.split('.').map(Number);
  return left.split('.').map(Number).map((part, index) => part - current[index]).find(Boolean) ?? 0;
}

function assetName(platform, version) {
  if (!versionPattern.test(version)) throw new Error('Invalid release version');
  return {
    mac: `Polwave-${version}-macOS-Universal.zip`,
    'mac-arm64': `Polwave-${version}-macOS-AppleSilicon.zip`,
    'mac-x64': `Polwave-${version}-macOS-Intel.zip`,
    'win-x64': 'Polwave-Windows-x64-Setup.exe'
  }[platform];
}

function manifestName(platform) {
  return platform === 'mac-arm64' || platform === 'mac-x64'
    ? `polwave-update-${platform}.json` : 'polwave-update.json';
}

function verifiedManifest(text, publicKey) {
  if (typeof text !== 'string' || Buffer.byteLength(text) > 65536) throw new Error('Invalid release feed');
  const envelope = JSON.parse(text);
  if (typeof envelope.payload !== 'string' || typeof envelope.signature !== 'string') throw new Error('Unsigned release feed');
  const bytes = Buffer.from(envelope.payload, 'base64');
  if (!crypto.verify(null, bytes, publicKey, Buffer.from(envelope.signature, 'base64'))) {
    throw new Error('Invalid release signature');
  }
  const manifest = JSON.parse(bytes.toString('utf8'));
  if (manifest.schema !== 1 || manifest.repository !== 'ramt11n/polwave'
      || !versionPattern.test(manifest.version) || !manifest.assets || typeof manifest.assets !== 'object') {
    throw new Error('Unsupported release feed');
  }
  for (const [platform, asset] of Object.entries(manifest.assets)) {
    if (!asset || !assetName(platform, manifest.version) || asset.name !== assetName(platform, manifest.version)
      || !/^[a-f0-9]{64}$/.test(asset.sha256) || !Number.isSafeInteger(asset.size)
      || asset.size <= 0 || asset.size > maxAsset) throw new Error('Invalid release asset');
  }
  return manifest;
}

async function githubResponse(url, { signal, request = fetch } = {}) {
  let target = new URL(url);
  for (let count = 0; count <= 5; count++) {
    if (target.protocol !== 'https:' || target.username || target.password || target.port
        || !hosts.has(target.hostname)) throw new Error('Unsupported update endpoint');
    const response = await request(target, { signal, redirect: 'manual', headers: { 'Accept-Encoding': 'identity' } });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      await response.body?.cancel();
      if (!location) throw new Error('Invalid update redirect');
      target = new URL(location, target);
    } else {
      if (!response.ok || !response.body) {
        await response.body?.cancel();
        const error = new Error('Update service unavailable');
        error.status = response.status;
        throw error;
      }
      return response.body;
    }
  }
  throw new Error('Update redirect limit exceeded');
}

async function boundedText(body, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of Readable.fromWeb(body)) {
    size += chunk.length;
    if (size > limit) throw new Error('Update feed exceeded size limit');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function findRelease(platform, includePreviews, request = fetch) {
  const response = await request(releasesAPI + (includePreviews ? '?per_page=30' : '/latest'), {
    signal: AbortSignal.timeout(15000), redirect: 'error',
    headers: { Accept: 'application/vnd.github+json' }
  });
  if (response.status === 404 && !includePreviews) return null;
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new Error('GitHub releases unavailable');
  }
  const listing = JSON.parse(await boundedText(response.body, 1024 * 1024));
  const candidates = includePreviews ? listing : [listing];
  if (!Array.isArray(candidates)) throw new Error('Unexpected GitHub release list');
  const compatible = [];
  for (const release of candidates) {
    const version = typeof release?.tag_name === 'string' && release.tag_name.startsWith('v') ? release.tag_name.slice(1) : '';
    if (!versionPattern.test(version) || release.draft !== false || typeof release.prerelease !== 'boolean'
        || (!includePreviews && release.prerelease) || !Array.isArray(release.assets)) continue;
    const names = new Set(release.assets.filter(asset => asset?.state === 'uploaded').map(asset => asset.name));
    const signed = names.has(manifestName(platform)) || names.has(manifestName());
    const label = { 'mac-arm64': 'AppleSilicon', 'mac-x64': 'Intel' }[platform];
    const installers = label ? [`Polwave-${version}-macOS-${label}-Preview.dmg`, `Polwave-${version}-macOS-${label}.dmg`,
      `Polwave-macOS-${label}.dmg`, 'Polwave-macOS-Universal.dmg']
      : [`Polwave-${version}-Windows-x64-Setup.exe`, assetName(platform, version)];
    if (signed || installers.some(name => names.has(name))) compatible.push({ version, signed, preview: release.prerelease });
  }
  return compatible.sort((a, b) => compareVersion(b.version, a.version))[0] ?? null;
}

async function fetchManifest(key, request, platform, version) {
  if (version !== undefined && !versionPattern.test(version)) throw new Error('Invalid release version');
  const root = repository + (version === undefined ? '/releases/latest/download/' : '/releases/download/v' + version + '/');
  const body = await githubResponse(root + manifestName(platform), {
    signal: AbortSignal.timeout(18000), request
  }).catch(error => {
    // Older releases only have the shared feed. Its version can still establish that this app is current.
    if (error.status !== 404 || manifestName(platform) === manifestName()) throw error;
    return githubResponse(root + manifestName(), {
      signal: AbortSignal.timeout(18000), request
    });
  });
  const manifest = verifiedManifest(await boundedText(body, 65536), key);
  if (version !== undefined && version !== manifest.version) throw new Error('Update version does not match the release');
  return manifest;
}

async function downloadAsset(version, asset, destination, onProgress, request) {
  const url = repository + '/releases/download/v' + version + '/' + asset.name;
  const signal = AbortSignal.timeout(30 * 60 * 1000);
  const body = await githubResponse(url, { signal, request });
  const hash = crypto.createHash('sha256');
  let done = 0;
  let previous = -1;
  const check = new Transform({
    transform(chunk, _encoding, callback) {
      done += chunk.length;
      if (done > asset.size) return callback(new Error('Update exceeded signed size'));
      hash.update(chunk);
      const percent = Math.floor(done * 100 / asset.size);
      if (percent !== previous) {
        previous = percent;
        onProgress(percent);
      }
      callback(null, chunk);
    }
  });
  await pipeline(Readable.fromWeb(body), check, createWriteStream(destination, { flags: 'wx', mode: 0o600 }), { signal });
  if (done !== asset.size || hash.digest('hex') !== asset.sha256) throw new Error('Update checksum mismatch');
}

module.exports = { repository, compareVersion, assetName, manifestName, verifiedManifest, githubResponse, findRelease, fetchManifest, downloadAsset };
