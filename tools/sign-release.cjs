const fs = require('node:fs');
const { createHash, createPrivateKey, createPublicKey, sign } = require('node:crypto');
const { pipeline } = require('node:stream/promises');
const { Writable } = require('node:stream');
const path = require('node:path');
const { assetName, manifestName } = require('../src/release-feed.cjs');
const { version } = require('../package.json');

async function main() {
  const keyPath = process.env.POLWAVE_UPDATE_KEY_FILE;
  if (!keyPath) throw new Error('Set POLWAVE_UPDATE_KEY_FILE to the private release signing key path.');
  const key = createPrivateKey(fs.readFileSync(keyPath));
  const shipped = fs.readFileSync(path.join(__dirname, '../src/update-public.pem'), 'utf8');
  if (createPublicKey(key).export({ type: 'spki', format: 'pem' }) !== shipped) {
    throw new Error('Private key does not match the key trusted by the app.');
  }

  const dir = path.resolve(process.argv[2] ?? ('build/publish-v' + version));
  const stagedHashes = new Map(fs.readFileSync(path.join(dir, 'SHA256SUMS.txt'), 'utf8').trim().split('\n')
    .map(line => line.split('  ')).map(([hash, name]) => [name, hash]));
  const assets = Object.create(null);
  for (const platform of ['mac', 'win-x64', 'mac-arm64', 'mac-x64']) {
    const name = assetName(platform, version);
    const file = path.join(dir, name);
    const hash = createHash('sha256');
    await pipeline(fs.createReadStream(file), new Writable({
      write(chunk, _, next) { hash.update(chunk); next(); }
    }));
    const sha256 = hash.digest('hex');
    if (sha256 !== stagedHashes.get(name)) throw new Error('Artifact does not match the staged checksum: ' + name);
    assets[platform] = { name, size: fs.statSync(file).size, sha256 };
  }
  for (const platforms of [['mac', 'win-x64'], ['mac-arm64'], ['mac-x64']]) {
    const selection = Object.fromEntries(platforms.map(platform => [platform, assets[platform]]));
    const bytes = Buffer.from(JSON.stringify({ schema: 1, repository: 'ramt11n/polwave', version, assets: selection }));
    const envelope = { payload: bytes.toString('base64'), signature: sign(null, bytes, key).toString('base64') };
    const name = manifestName(platforms[0]);
    fs.writeFileSync(path.join(dir, name), JSON.stringify(envelope, null, 2) + '\n');
    console.log('Signed ' + name + ' for v' + version);
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
