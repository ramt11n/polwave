const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: './test',
  testMatch: '**/*.spec.cjs',
  fullyParallel: true,
  use: { browserName: 'chromium', viewport: { width: 1400, height: 900 } },
  reporter: 'list'
});
