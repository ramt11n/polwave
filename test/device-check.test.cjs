const test = require('node:test');
const assert = require('node:assert/strict');
const { createDeviceCheck } = require('../src/device-check.cjs');

test('local device check requires the selected address, path and method', async () => {
  const checker = createDeviceCheck();
  try {
    let check = await checker.start('127.0.0.1', '127.0.0.2');
    assert.equal((await fetch(check.url)).status, 404);
    assert.equal(checker.status().passed, false);
    check = await checker.start('127.0.0.1', '127.0.0.1');
    assert.equal((await fetch(check.url, { method: 'PUT' })).status, 404);
    assert.equal((await fetch(new URL('/unrelated', check.url))).status, 404);
    assert.equal(checker.status().passed, false);
    assert.equal((await fetch(check.url)).status, 200);
    assert.equal(checker.status().passed, true);
  } finally { checker.close(); }
  assert.equal(checker.status(), null);
});
