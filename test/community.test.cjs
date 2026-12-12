const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { routes, walletUrl, externalTarget } = require('../src/community.cjs');

test('each Plivvi receiving route has an offline QR and consistent asset/network destination', () => {
  assert.equal(routes.length, 14);
  assert.equal(routes.filter(route => route.asset === 'USDT').length, 5);
  for (const route of routes) {
    const url = new URL(walletUrl(route));
    assert.equal(url.origin, 'https://link.trustwallet.com');
    assert.equal(url.searchParams.get('asset'), route.assetId);
    assert.equal(url.searchParams.get('address'), route.address);
    assert.equal(url.searchParams.has('amount'), false);
    assert.equal(externalTarget('wallet-' + route.id), url.href);
    assert(fs.statSync(path.join(__dirname, '../src/ui/assets', 'wallet-' + route.id + '.png')).size > 200);
  }
  for (const bad of ['wallet-missing', 'https://anything.example', '__proto__', null]) assert.equal(externalTarget(bad), null);
  assert.equal(externalTarget('report'), 'https://github.com/ramt11n/polwave/issues/new/choose');
});
