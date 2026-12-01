import { globSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';

const ROOT = dirname(fileURLToPath(import.meta.url));
const TESTS = ['packages/*/test/**/*.test.ts', 'apps/*/test/**/*.test.ts', 'templates/*/test/**/*.test.ts'];

// Two projects (0193): integration, the tests that start a host or a server or open real network
// connections (the slow ones: most of the suite's time), and unit, the rest. Told apart by what a
// file does, so a new test lands in the right one by itself. `pnpm test` runs both.
const NETWORKED = /\b(startHost|startServer|startHub|startRelay|createServer|listenTcp)\s*\(|\.listen\s*\(|hyperdht\/testnet|from 'node:net'/;
const integration = globSync(TESTS, { cwd: ROOT }).filter((f) => NETWORKED.test(readFileSync(join(ROOT, f), 'utf8')));

export default defineConfig({
  // Components' client halves draw with Vue (0087): the tests that load them (apps/web/test) read their .vue files.
  plugins: [vue()],
  test: {
    // No include here: projects extending this config would add it to their own.
    testTimeout: 60_000,
    hookTimeout: 60_000,
    // Never the keys of whoever runs the tests (packages/host/src/peers/person.ts): a folder of their own.
    env: { KURAA_PERSON: join(mkdtempSync(join(tmpdir(), 'kuraa-test-keys-')), 'person.json') },
    projects: [
      { extends: true, test: { name: 'unit', include: TESTS, exclude: [...configDefaults.exclude, ...integration] } },
      { extends: true, test: { name: 'integration', include: integration } },
    ],
  },
});
