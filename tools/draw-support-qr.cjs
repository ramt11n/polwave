const path = require('node:path');
const QRCode = require('qrcode');
const { routes, walletUrl } = require('../src/community.cjs');

Promise.all(routes.map(route => QRCode.toFile(
  path.join(__dirname, '../src/ui/assets', 'wallet-' + route.id + '.png'),
  walletUrl(route), { scale: 6, margin: 4, errorCorrectionLevel: 'M' }
))).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
