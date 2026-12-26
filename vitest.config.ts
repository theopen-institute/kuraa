import { globSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';

const ROOT = dirname(fileURLToPath(import.meta.url));
const TESTS = ['core/*/test/**/*.test.ts', 'contracts/*/test/**/*.test.ts', 'components/*/test/**/*.test.ts', 'dev/tools/*/test/**/*.test.ts', 'dev/tests/fixtures/*/test/**/*.test.ts', 'apps/*/test/**/*.test.ts'];

// Two projects (0193), and a third for builds (below): integration, the tests that start a host or a server or open real network
// connections (the slow ones: most of the suite's time), and unit, the rest. Told apart by what a
// file does, so a new test lands in the right one by itself. `pnpm test` runs both.
// A file that takes its devices from the peers' shared setup (peers-setup.ts, which starts them) is one of them too.
const NETWORKED = /\b(startHost|startServer|startHub|startRelay|createServer|listenTcp)\s*\(|\.listen\s*\(|hyperdht\/testnet|from 'node:net'|from '\.\/peers-setup\.js'/;
// A third (0.32.1's candidate): the files that build and pack the kits (withKitsBuilt), run once the others are done,
// alone. Their builds take every core of a runner for minutes, and a test beside them that counts the time a network
// exchange takes (pairing's 20 s, a sync's rounds) ran out of it: three of pairing.test's, every try, on Linux.
const BUILDS = /\bwithKitsBuilt\s*\(/;
const files = globSync(TESTS, { cwd: ROOT }).map((f) => ({ f, text: readFileSync(join(ROOT, f), 'utf8') }));
const builds = files.filter(({ text }) => BUILDS.test(text)).map(({ f }) => f);
// A fourth (1040): the trials (dev/tests/trials), whose devices are processes of their own with homes of their own, on
// Node and on the phone's runtime, some killed after each step they write: minutes each, a few at a time.
const TRIALS = ['dev/tests/trials/*.test.ts'];
const integration = files.filter(({ f, text }) => NETWORKED.test(text) && !builds.includes(f)).map(({ f }) => f);

export default defineConfig({
  // Components' client halves draw with Vue (0087): the tests that load them (apps/web/test) read their .vue files.
  plugins: [vue()],
  test: {
    // No include here: projects extending this config would add it to their own.
    testTimeout: 60_000,
    hookTimeout: 60_000,
    // On CI a test that fails is tried twice more (0341, as Playwright's once, 0188): one that passes then is said to
    // be flaky (dev/scripts/flaky-tests.mjs: a warning on the run and a line of the job's summary), to be fixed, not left.
    // Here, a failure is a failure.
    ...(process.env.CI ? { retry: 2, reporters: ['default', 'github-actions', './dev/scripts/flaky-tests.mjs'] } : {}),
    // Never the keys of whoever runs the tests (core/host/src/peers/person.ts): a folder of their own.
    // Nor their Keychain: git asked by a test to reach a host with its token in the address (`git clone
    // http://kuraa:<token>@127.0.0.1:<port>/git`) would keep the token in the credential helper the system's git names
    // (Homebrew's and Apple's: osxkeychain), one item per test host, thousands of them. An empty helper empties the
    // list, for every git the tests start; a test naming its own git settings replaces this, and names no helper.
    env: { KURAA_PERSON: join(mkdtempSync(join(tmpdir(), 'kuraa-test-keys-')), 'person.json'), GIT_CONFIG_PARAMETERS: "'credential.helper='", KURAA_CATALOGUE_URL: 'off' },
    projects: [
      { extends: true, test: { name: 'unit', include: TESTS, exclude: [...configDefaults.exclude, ...integration, ...builds] } },
      { extends: true, test: { name: 'integration', include: integration } },
      { extends: true, test: { name: 'builds', include: builds, sequence: { groupOrder: 1 } } },
      { extends: true, test: { name: 'trials', include: TRIALS, maxConcurrency: Number(process.env.KURAA_TRIALS_AT_ONCE ?? 3), sequence: { groupOrder: 2 } } },
    ],
  },
});
