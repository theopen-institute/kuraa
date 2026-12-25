// The browser tests of one component inside a released Kuraa (1034): `pnpm component-tests <id> --in <version>` gathers
// their specs in dev/tests/e2e-released-<version>/ and runs them with this. In the engines the desktop app's window is:
// WebKit (macOS, Linux) and Chromium (Windows' WebView2).
import { defineConfig } from '@playwright/test';
import base from '../../../playwright.config.js';
import { E2E, RELEASED } from './env.js';

export default defineConfig({
  ...base,
  testDir: `../e2e-released-${RELEASED}`,
  outputDir: `../../../test-results/released-${RELEASED}`,
  projects: [
    { name: 'web', use: { browserName: 'chromium' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  webServer: {
    command: 'pnpm exec tsx dev/tests/e2e/serve-released.ts',
    cwd: '../../..',
    url: E2E.url,
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: 'pipe',
  },
});
