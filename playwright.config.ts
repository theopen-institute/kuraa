import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { E2E } from './dev/tests/e2e/env.js';

// Never the keys of whoever runs the tests (core/host/src/peers/person.ts): a folder of their own.
process.env.KURAA_PERSON = join(mkdtempSync(join(tmpdir(), 'kuraa-test-keys-')), 'person.json');
// Nor their Keychain: git asked by a test to reach a host with its token in the address would keep the token in the
// credential helper the system's git names (Homebrew's and Apple's: osxkeychain), one item per test host. Turned off for
// every git the tests start (an empty helper empties the list); the app's own git names none (git.ts, gitProgram.ts).
process.env.GIT_CONFIG_PARAMETERS = "'credential.helper='";
// Nor Kuraa's catalogue (0944): no test's host fetches it, nor components by it, from GitHub Pages.
process.env.KURAA_CATALOGUE_URL = 'off';

// The web client's tests, run in each engine people browse with: Chromium (Chrome, Edge, and Windows' WebView2),
// WebKit (Safari, and the webview a Tauri app gets on macOS and Linux) and Firefox.
const WEB = /(app|opens-as|collab|cues|format-bar|text|run|click|newfile|notes|notes-workspace|components|source|header|conflicts|devices|lost-identity|rules|only-read|spaces|hub|citations|references|images|tables|find|render|render-builtin|export|export-styles|search|quick-open|versions|polish|tools|preferences|features|comments|coding|khaani|navigation|compile|composition|import|feature-contexts|feature-hooks|words|corkboard|sets|sections|subdocuments|onetext|panes|peeks|browser-back|motion|image-layout|links|themes|languages|pdf|component-client|component-format|components-folder|pdf-annotations|image-files|epub-files|epub-annotations|files-added|templates|search-pdf|pdf-reading|pdf-quote|block-renderers|office|read-aloud|cloud-voices|typography|render-page|sign-out|someone-new|doc-icons|scope|backup|inspector|shortcuts|deletions|server-update|widths|workspace-copies|copy-backup|not-kept|notifications|text-media|sites|web-pages)\.spec\.ts/;

// The page on a phone's touch screen: its specs run in the `phone` project alone.
const PHONE = /touch\.spec\.ts/;

export default defineConfig({
  testDir: 'dev/tests/e2e',
  // Its own folder there: emptied as a run begins, and the sims' results (netsim, people), one perhaps running, are beside it.
  outputDir: 'test-results/e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  // On CI a test that fails is run once more (0188): one that passes then is reported flaky, not passed,
  // each attempt's failure an annotation on the run (the github reporter) and its trace kept.
  // Here it is not: a test that fails on a laptop is looked at there.
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : [['list']],
  // No motion (0117): nothing waits on an animation; motion.spec.ts turns it back on to see it.
  use: { baseURL: E2E.url, trace: 'retain-on-failure', reducedMotion: 'reduce' },
  projects: [
    { name: 'web', testMatch: WEB, use: { browserName: 'chromium' } },
    { name: 'webkit', testMatch: WEB, use: { browserName: 'webkit' } },
    { name: 'firefox', testMatch: WEB, use: { browserName: 'firefox' } },
    // A phone (0221's step 6, 0309): WebKit as an iPhone has it, its size, touch, no hover.
    { name: 'phone', testMatch: PHONE, use: { ...devices['iPhone 15'] } },
    // The Tauri app (0127): driven through its own control (tauri-app.ts), no browser launched.
    { name: 'tauri', testMatch: /tauri\.spec\.ts/ },
    { name: 'dev', testMatch: /dev\.spec\.ts/, use: { browserName: 'chromium' } },
    // Signing in to a server with a passkey (0170): Chromium's virtual authenticator (DevTools' WebAuthn) makes them.
    { name: 'signin', testMatch: /signin\.spec\.ts/, use: { browserName: 'chromium' } },
  ],
  webServer: {
    // A shared host on a fresh workspace, serving the built web client (built for the tests: with the example feature, 0082).
    command: 'pnpm --filter @kuraa-writer/web build --mode e2e && tsx dev/tests/e2e/serve.ts',
    url: E2E.url,
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: 'pipe',
  },
});
