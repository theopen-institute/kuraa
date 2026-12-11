// Starts a shared host on a fresh workspace for the browser tests.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHost } from '../../packages/host/src/index.js';
import { nodeFeatures, nodeManifests } from '../../packages/run-components/src/index.js';
import { markLengthsFeature, marksFeature } from '../../packages/feature-example/src/index.js';
import { standardFeatures, standardManifests } from '../../packages/features/src/index.js';
import { standardTypes } from '../../packages/formats/src/index.js';
import { standardFormatManifests, standardFormatServices } from '../../packages/formats/src/host.js';
import { standardLanguages } from '../../packages/language-en/src/index.js';
import { createPerson, readPerson } from '../../packages/host/src/peers/person.js';
import { E2E, NOTES } from './env.js';

const git = (...args: string[]) => execFileSync('git', args, { cwd: E2E.dir, encoding: 'utf8' });
rmSync(E2E.dir, { recursive: true, force: true });
// Package installs start from nothing too.
rmSync(join(E2E.dir, '..', 'kuraa-e2e-rdata'), { recursive: true, force: true });
mkdirSync(E2E.dir, { recursive: true });
git('init', '-q', '-b', 'main');
git('config', 'user.name', 'Shared Host');
git('config', 'user.email', 'host@example.org');
writeFileSync(join(E2E.dir, 'notes.md'), NOTES);
writeFileSync(join(E2E.dir, 'other.md'), '# Other\n');
git('add', '-A');
git('commit', '-q', '-m', 'Initial');

// The host's person has an identity, as the app makes one where it may (0038): what you annotate is your own (0082).
if (!(await readPerson())) await createPerson('E2E');

const running = await startHost({
  dir: E2E.dir,
  port: E2E.port,
  host: '127.0.0.1',
  token: E2E.token,
  run: { engines: ['r'], allowInstalls: true, dataDir: join(E2E.dir, '..', 'kuraa-e2e-rdata') },
  // Kuraa's formats (0634: the host has none of its own), as the programs that start a host give them.
  types: standardTypes,
  formatServices: standardFormatServices,
  // The standard features (annotations) and the example ones (0082; mark lengths builds on marks, 0146), off until a test turns them on: marks for the
  // workspace, mark lengths (keeping nothing, a person's: 0592) for you.
  features: [...standardFeatures, ...nodeFeatures, marksFeature, markLengthsFeature],
  // Their manifests (0403), the example's as its author would write them: their names, its point, and the other's
  // contribution to it.
  manifests: [
    ...standardManifests,
    ...nodeManifests,
    ...standardFormatManifests,
    { id: 'marks', label: 'Marks (example)', description: 'Mark passages in a document, kept beside it in a file of their own.', host: './host.js', page: './page.js', brings: { features: ['marks'], formats: ['marks'] }, requires: { 'kuraa.host': '6.0', 'kuraa.page': '6.0', 'kuraa.page.window': '1.0', 'kuraa.prosemirror': '1.2', 'shell.menus': '2.0', 'shell.settings': '1.0', 'shell.surfaces': '2.0', 'shell.views': '1.0' }, uses: { 'kuraa.commit-line': '1.0', 'editor.plugins': '1.0' }, provides: { 'marks.notes': '1.0' }, may: ['workspace.delete', 'notify'] },
    { id: 'mark-lengths', label: 'Mark lengths (example)', description: 'Adds how long each mark is to the marks example.', host: './host.js', brings: { features: ['mark-lengths'] }, requires: { 'kuraa.host': '6.0' }, uses: { 'marks.notes': '1.0' } },
  ],
  // Kuraa's own English (0269), as the programs that start a host give it.
  languages: standardLanguages,
  staticDir: fileURLToPath(new URL('../../apps/web/dist', import.meta.url)),
  timings: { flushMs: 300, idleCommitMs: 1500, maxCommitMs: 10_000, dropMs: 1000 },
  log: (m) => console.log(`[host] ${m}`),
});
console.log(`[host] ${running.url} serving ${E2E.dir}`);
const stop = () => void running.close().then(() => process.exit(0));
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
