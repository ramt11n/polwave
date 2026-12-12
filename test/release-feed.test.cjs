const assert = require('node:assert/strict');
const test = require('node:test');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {
  assetName, compareVersion, verifiedManifest, githubResponse, downloadAsset
} = require('../src/release-feed.cjs');

const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
const content = Buffer.from('A replacement release asset.');
const hash = crypto.createHash('sha256').update(content).digest('hex');
const version = '0.2.1';
const asset = { name: assetName('mac', version), size: content.length, sha256: hash };
const manifest = { schema: 1, repository: 'ramt11n/polwave', version, assets: { mac: asset } };
function signed(payload) {
  const bytes = Buffer.from(JSON.stringify(payload));
  return JSON.stringify({ payload: bytes.toString('base64'), signature: crypto.sign(null, bytes, privateKey).toString('base64') });
}

test('compares release versions numerically and rejects prerelease or invalid versions', () => {
  assert(compareVersion('0.10.0', '0.2.9') > 0);
  assert(compareVersion('0.2.0', '0.10.0') < 0);
  assert.equal(compareVersion('0.2.0', '0.2.0'), 0);
  assert.throws(() => compareVersion('0.3.0-rc.1', '0.2.0'));
  assert.throws(() => compareVersion('00.3.0', '0.2.0'));
});

test('accepts the pinned signature only and validates signed destination, filename and byte count', () => {
  assert.deepEqual(verifiedManifest(signed(manifest), publicKey), manifest);
  assert.throws(() => verifiedManifest(signed(manifest), crypto.generateKeyPairSync('ed25519').publicKey));
  assert.throws(() => verifiedManifest(signed({ ...manifest, repository: 'other/polwave' }), publicKey));
  assert.throws(() => verifiedManifest(signed({ ...manifest, assets: { mac: { ...asset, name: '../other.zip' } } }), publicKey));
  assert.throws(() => verifiedManifest(signed({ ...manifest, assets: { mac: { ...asset, size: 2 ** 32 } } }), publicKey));
});

test('allows GitHub CDN redirects while rejecting untrusted and insecure redirect targets', async () => {
  const createRedirect = location => new Response(null, { status: 302, headers: { location } });
  let calls = 0;
  const body = await githubResponse('https://github.com/download', { request: async () => {
    return ++calls === 1 ? createRedirect('https://release-assets.githubusercontent.com/update') : new Response(content);
  } });
  assert.equal(Buffer.from(await new Response(body).arrayBuffer()).toString(), content.toString());
  for (const location of ['https://unrelated.example/file', 'http://github.com/download', 'https://x@github.com/download']) {
    await assert.rejects(githubResponse('https://github.com/download', { request: async () => createRedirect(location) }));
  }
});

test('stages an exact asset and rejects mismatched hashes, oversized responses and occupied destinations', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'polwave-test-'));
  const good = path.join(dir, 'good.zip');
  const progress = [];
  const response = async () => new Response(content);
  try {
    await downloadAsset(version, asset, good, value => progress.push(value), response);
    assert.deepEqual(await fs.readFile(good), content);
    assert.equal(progress.at(-1), 100);
    await assert.rejects(downloadAsset(version, asset, good, () => {}, response));
    await assert.rejects(downloadAsset(version, { ...asset, sha256: '0'.repeat(64) }, path.join(dir, 'bad.zip'), () => {}, response));
    await assert.rejects(downloadAsset(version, { ...asset, size: 1 }, path.join(dir, 'large.zip'), () => {}, response));
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});
