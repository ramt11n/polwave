const fs = require('node:fs');
const { createHash, createPrivateKey, createPublicKey, sign } = require('node:crypto');
const { pipeline } = require('node:stream/promises');
const { Writable } = require('node:stream');
const path = require('node:path');
const { assetName } = require('../src/release-feed.cjs');
const { version } = require('../package.json');

async function main() {
  const keyPath = process.env.POLWAVE_UPDATE_KEY_FILE;
  if (!keyPath) throw new Error('Set POLWAVE_UPDATE_KEY_FILE to the private release signing key path.');
  const key = createPrivateKey(fs.readFileSync(keyPath));
  const shipped = fs.readFileSync(path.join(__dirname, '../src/update-public.pem'), 'utf8');
  if (createPublicKey(key).export({ type: 'spki', format: 'pem' }) !== shipped) {
    throw new Error('Private key does not match the key trusted by the app.');
  }

  const dir = path.resolve(process.argv[2] ?? 'release');
  const assets = {};
  for (const platform of ['mac', 'win-x64']) {
    const name = assetName(platform, version);
    const file = path.join(dir, name);
    const hash = createHash('sha256');
    await pipeline(fs.createReadStream(file), new Writable({
      write(chunk, _, next) { hash.update(chunk); next(); }
    }));
    assets[platform] = { name, size: fs.statSync(file).size, sha256: hash.digest('hex') };
  }
  const bytes = Buffer.from(JSON.stringify({ schema: 1, repository: 'ramt11n/polwave', version, assets }));
  const envelope = { payload: bytes.toString('base64'), signature: sign(null, bytes, key).toString('base64') };
  fs.writeFileSync(path.join(dir, 'polwave-update.json'), JSON.stringify(envelope, null, 2) + '\n');
  console.log('Signed update manifest for v' + version);
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
