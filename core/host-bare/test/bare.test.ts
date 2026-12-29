// The host under Bare, as a phone runs it (0221's step 7, 0265): packed as an app packs it (build.mjs), started in a
// process of its own with libgit2 alone, and asked from here, as a phone's page and its other devices ask it. What the
// host's own tests ask of it under Node, these ask of it under Bare, where a difference of the runtime's would show.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync, spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { connect, createServer, type AddressInfo, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { Transform } from 'prosemirror-transform';
import { libgit, libgitPath } from '@kuraa-writer/git-native';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { connectHeadless, type HeadlessClient } from '@kuraa-writer/session-prosemirror/testing';
import { initWorkspace, personKeys, startHost, type RunningHost } from '../../host/test/kuraa-host.js';
import { kokoroDir, languagesDir } from '../../../components/voice-kokoro/src/download.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const BUNDLE = join(HERE, '..', 'dist', 'host.bundle');
/** The phone app's host: the hub (src/phone.ts). */
const PHONE = join(HERE, '..', 'dist', 'phone.bundle');
/** Bare's runtime for this computer (bare-runtime), started as it is, not through its launcher. */
const BARE = (createRequire(import.meta.url)('bare-runtime') as () => string)();
/** How much longer to wait on a slow computer (KURAA_TEST_SLOW=2: twice as long). */
const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1) || 1;
/** Quick to write and commit, as the host's tests have it. */
const FAST = { flushMs: 100, idleCommitMs: 300, maxCommitMs: 2000 };

const dirs: string[] = [];
const running: ChildProcess[] = [];
const hosts: RunningHost[] = [];
const clients: HeadlessClient[] = [];

function temp(prefix: string): string {
  const d = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(d);
  return d;
}

async function until<T>(get: () => T | Promise<T>, ok: (v: T) => boolean, ms: number, what: string): Promise<T> {
  const end = Date.now() + ms * SLOW;
  for (;;) {
    const v = await get();
    if (ok(v)) return v;
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

const git = (dir: string, ...args: string[]) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }).trim();

interface BareHost {
  url: string;
  token: string;
  dir: string;
  output: () => string;
  /** Ended, as an app's worklet is when iOS ends the app. */
  stop: () => Promise<void>;
}

/** A process ended: asked, then made to if it does not within 3 s. */
async function end(p: ChildProcess): Promise<void> {
  if (p.exitCode !== null || p.signalCode !== null) return;
  p.kill('SIGTERM');
  await new Promise<void>((r) => {
    const t = setTimeout(() => {
      p.kill('SIGKILL');
      r();
    }, 3000);
    p.once('exit', () => {
      clearTimeout(t);
      r();
    });
  });
}

/** The host under Bare (or another of its bundles), its settings as an app passes them (NAME=value); once it says where it serves. */
function startBare(settings: Record<string, string>, ms = 30_000, bundle = BUNDLE): Promise<BareHost> {
  const home = temp('kuraa-bare-');
  const dir = settings.KURAA_HOST_DIR ?? join(home, 'workspace');
  const all = { ...(bundle === BUNDLE ? { KURAA_HOST_DIR: dir } : {}), KURAA_PERSON: join(home, 'person.json'), KURAA_GIT: 'libgit2-alone', KURAA_HOST_TIMINGS: JSON.stringify(FAST), ...settings };
  const child = spawn(BARE, [bundle, ...Object.entries(all).map(([k, v]) => `${k}=${v}`)], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, HOME: home } });
  running.push(child);
  let out = '';
  child.stdout!.on('data', (b: Buffer) => (out += b.toString()));
  child.stderr!.on('data', (b: Buffer) => (out += b.toString()));
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`The host under Bare did not start in ${ms * SLOW} ms:\n${out}`)), ms * SLOW);
    const look = () => {
      const ready = /^KURAA_READY (\S+) (\S+)$/m.exec(out);
      if (ready) {
        clearTimeout(timer);
        return resolve({ url: ready[1]!, token: ready[2]!, dir, output: () => out, stop: () => end(child) });
      }
      if (/KURAA_FAILED/.test(out)) {
        clearTimeout(timer);
        reject(new Error(`The host under Bare failed:\n${out}`));
      }
    };
    child.stdout!.on('data', look);
    child.stderr!.on('data', look);
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`The host under Bare ended (${code}):\n${out}`));
    });
  });
}

const api = (h: { url: string; token: string }, path: string, init: RequestInit = {}) =>
  fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
const make = (h: { url: string; token: string }, path: string, content: string) => api(h, '/api/files', { method: 'POST', body: JSON.stringify({ path, content }) });

describe.skipIf(!libgit() || !existsSync(BARE))('the host under Bare (0265)', () => {
  beforeAll(() => {
    // Packed afresh, as the app packs it: what is tried is what this checkout makes.
    execFileSync(process.execPath, [join(HERE, '..', 'build.mjs')], { stdio: 'ignore' });
  }, 120_000);
  afterEach(async () => {
    for (const c of clients.splice(0)) c.destroy();
    for (const p of running.splice(0)) await end(p);
    for (const h of hosts.splice(0)) await h.close().catch(() => undefined);
  });
  afterAll(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });

  it('makes a workspace, takes a file, commits it by libgit2 alone, and answers it and its history', async () => {
    const h = await startBare({});
    expect((await make(h, 'notes.md', '# Notes\n\nWritten under Bare.\n')).status).toBe(201);
    expect(await (await api(h, '/api/files?path=notes.md')).text()).toBe('# Notes\n\nWritten under Bare.\n');
    const history = (await (await api(h, '/api/history?path=notes.md')).json()) as { commits: { subject: string }[] };
    expect(history.commits.map((c) => c.subject)).toEqual(['Create notes.md']);
    // What libgit2 wrote, as the git program finds it.
    expect(git(h.dir, 'log', '--format=%s')).toBe('Create notes.md\nInitialise workspace');
    expect(git(h.dir, 'status', '--porcelain')).toBe('');
    git(h.dir, 'fsck', '--strict');
  });

  it('loads a component’s host half from its folder, given the host’s own contracts and ProseMirror by Bare’s loader (0364)', async () => {
    // The example feature, built as a third party builds it (the contracts and ProseMirror left out), with nothing
    // installed beside it: what it imports by name it can have only from the host (host-halves.ts).
    const work = temp('kuraa-bare-component-');
    const entry = join(work, 'host.ts');
    writeFileSync(entry, `import { markLengthsFeature, marksFeature } from ${JSON.stringify(join(HERE, '../../../dev/tests/fixtures/feature-example/src/index.ts'))};\nexport default [marksFeature, markLengthsFeature];\n`);
    const pkg = join(work, 'pkg');
    await build({ entryPoints: { host: entry }, outdir: join(pkg, 'dist'), bundle: true, format: 'esm', platform: 'neutral', external: ['@kuraa-writer/*', 'prosemirror-*'], logLevel: 'silent' });
    writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: '@kuraa-writer/feature-example', version: '1.0.0', type: 'module', kuraa: { id: 'marks', host: './dist/host.js', runtimes: ['node', 'bare'], brings: { features: ['marks', 'mark-lengths'], formats: ['marks'] }, requires: { 'kuraa.host': '6.0' }, uses: { 'kuraa.commit-line': '1.0' }, provides: { 'marks.notes': '1.0' }, may: ['workspace.delete', 'notify'] } }));
    const h = await startBare({ KURAA_COMPONENTS: pkg });
    const features = ((await (await api(h, '/api/features')).json()) as { features: { id: string }[] }).features.map((f) => f.id);
    expect(features).toEqual(expect.arrayContaining(['marks', 'mark-lengths']));
    const by = { name: 'T', email: 't@example.org', color: '#000' };
    expect((await api(h, '/api/features/marks', { method: 'PATCH', body: JSON.stringify({ on: true, by }) })).status).toBe(200);
    const all = await api(h, '/api/features/marks/all');
    expect(all.status).toBe(200);
    expect(await all.json()).toEqual([]);
  });

  it('starts programs on a computer as Node does: run, waited for, talked to, missing, and ended with their group (0366)', () => {
    // The same probe under each runtime: what Node's child_process does, Bare's filled one does.
    const probe = (cmd: string, args: string[]) => {
      const out = execFileSync(cmd, args, { encoding: 'utf8', timeout: 60_000 * SLOW, env: { ...process.env, KURAA_PROBE_NODE: process.execPath } });
      return JSON.parse(/^PROBE (.*)$/m.exec(out)![1]!) as Record<string, unknown>;
    };
    const underNode = probe(process.execPath, [join(HERE, '../src/programs-probe.ts')]);
    const underBare = probe(BARE, [join(HERE, '../dist/programs-probe.bundle'), `KURAA_PROBE_NODE=${process.execPath}`]);
    expect(underNode).toMatchObject({ ran: { stdout: 'out', stderr: 'err' }, failed: { code: 3 }, missing: { code: 'ENOENT' }, timedOut: { killed: true }, sync: 'said', alive: 'there' });
    expect(underBare).toEqual(underNode);
  });

  it('carries a space’s pack log sealed by epoch through a device with no key, as Node does (0073’s spike)', () => {
    const probe = (cmd: string, file: string) => {
      const dir = temp('kuraa-sealed-');
      const out = execFileSync(cmd, [join(HERE, '../dist', file), ...(cmd === BARE ? [`KURAA_PROBE_DIR=${dir}`] : [])], { encoding: 'utf8', timeout: 60_000 * SLOW, env: { ...process.env, KURAA_PROBE_DIR: dir } });
      return JSON.parse(/^PROBE (.*)$/m.exec(out)![1]!) as Record<string, unknown>;
    };
    const underNode = probe(process.execPath, 'sealed-carrier-probe.cjs');
    const underBare = probe(BARE, 'sealed-carrier-probe.bundle');
    const packs = [1, 2, 3, 4].map((n) => `PLAIN-MARKER-${n} pack bytes`);
    expect(underNode).toEqual({
      // The carrier checks whose the log is, keeps each block as sealed (25 bytes and 44 of epoch, nonce and tag), reads none.
      carrierChecks: true, carrierBlockBytes: 69, carrierReadsPlain: false,
      // A reader through the carrier alone, with only the current key: the earlier epoch's by the chain.
      boReads: packs,
      // One who stopped reading before epoch 2: what came after does not open.
      cyReadsEpoch1: packs[0], cyReadsEpoch2: 'no key for epoch 2',
      // A newcomer fetching only the latest.
      diReadsLatest: packs[3], diHas: [false, false, false, true],
      // Sealed at rest on every disk, those of the devices that wrote and read it too; a control kept plain is found.
      controlFoundOnDisk: true, packWordsOnDisk: { ada: false, carrier: false, bo: false },
    });
    expect(underBare).toEqual(underNode);
  });

  it('reads a large file out of a pack, by its entry alone, as Node does: bare-zlib inflating it, its id checked (0756, step 8)', () => {
    // A pack and its index as git makes them: a file of 1.5 MiB that does not pack smaller, and a small one.
    const repo = temp('kuraa-pack-');
    const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim();
    git('init', '-q');
    const photo = Buffer.from(Array.from({ length: 1536 * 1024 }, (_, i) => ((i * 2654435761) >>> 24) ^ (i & 0xff)));
    writeFileSync(join(repo, 'photo.bin'), photo);
    writeFileSync(join(repo, 'notes.md'), '# Notes\n');
    git('add', '-A');
    git('-c', 'user.name=Ada', '-c', 'user.email=ada@example.org', 'commit', '-q', '-m', 'Photo');
    git('repack', '-a', '-d', '-q');
    const packs = join(repo, '.git', 'objects', 'pack');
    const name = readdirSync(packs).find((f) => f.endsWith('.pack'))!.slice(0, -5);
    const dir = temp('kuraa-pack-probe-');
    writeFileSync(join(dir, 'pack.pack'), readFileSync(join(packs, `${name}.pack`)));
    writeFileSync(join(dir, 'pack.idx'), readFileSync(join(packs, `${name}.idx`)));
    const probe = (cmd: string, file: string) => {
      const out = execFileSync(cmd, [join(HERE, '../dist', file), ...(cmd === BARE ? [`KURAA_PROBE_DIR=${dir}`] : [])], { encoding: 'utf8', timeout: 60_000 * SLOW, env: { ...process.env, KURAA_PROBE_DIR: dir } });
      return JSON.parse(/^PROBE (.*)$/m.exec(out)![1]!) as { files: { oid: string; bytes: number | null; sha256: string | null }[]; wrong: string };
    };
    const underNode = probe(process.execPath, 'pack-entries-probe.cjs');
    const underBare = probe(BARE, 'pack-entries-probe.bundle');
    expect(underNode.files).toEqual([expect.objectContaining({ oid: git('rev-parse', 'HEAD:photo.bin'), bytes: photo.length, sha256: createHash('sha256').update(photo).digest('hex') })]);
    expect(underNode.wrong).toBe('refused');
    expect(underBare).toEqual(underNode);
  });

  it('answers for each ref a push by libgit2 is given, a space’s as a branch’s, as Node does (1000 A9)', () => {
    const probe = (cmd: string, file: string) => {
      // A repository with a branch and another sharing no commit with it, and an empty copy to push to: one for each run.
      const dir = temp('kuraa-push-probe-');
      const work = join(dir, 'work');
      const at = { GIT_AUTHOR_DATE: '@1700000000 +0000', GIT_COMMITTER_DATE: '@1700000000 +0000' };
      const g = (...args: string[]) => execFileSync('git', ['-C', work, '-c', 'user.name=Ada', '-c', 'user.email=ada@example.org', ...args], { encoding: 'utf8', env: { ...process.env, ...at } });
      mkdirSync(work);
      g('init', '-q', '-b', 'main');
      writeFileSync(join(work, 'notes.md'), '# Notes\n');
      g('add', '-A');
      g('commit', '-q', '-m', 'Notes');
      g('checkout', '-q', '--orphan', 'orphan');
      writeFileSync(join(work, 'notes.md'), '# Other notes\n');
      g('add', '-A');
      g('commit', '-q', '-m', 'Other');
      execFileSync('git', ['init', '-q', '--bare', '-b', 'main', join(dir, 'copy.git')]);
      // Under Node, libgit2's module named (the bundle is not beside it); under Bare, its own addon, as the app's.
      const native = cmd === BARE ? {} : { KURAA_GIT_NATIVE: libgitPath()! };
      const ran = spawnSync(cmd, [join(HERE, '../dist', file), ...(cmd === BARE ? [`KURAA_PROBE_DIR=${dir}`] : [])], { encoding: 'utf8', timeout: 60_000 * SLOW, env: { ...process.env, KURAA_PROBE_DIR: dir, ...native } });
      // How it ended, and what it had said: a crash says nothing of itself (Bare on Windows, in CI alone).
      if (ran.status !== 0) throw new Error(`${file} ended with ${ran.status ?? ran.signal ?? ran.error?.message} (0x${((ran.status ?? 0) >>> 0).toString(16)}), having said: ${ran.stdout || 'nothing'}${ran.stderr ? `; ${ran.stderr}` : ''}`);
      const out = ran.stdout;
      return { saw: JSON.parse(/^PROBE (.*)$/m.exec(out)![1]!) as Record<string, unknown>, there: git(join(dir, 'copy.git'), 'for-each-ref', '--format=%(refname)') };
    };
    const underNode = probe(process.execPath, 'git-push-probe.cjs');
    const underBare = probe(BARE, 'git-push-probe.bundle');
    expect(underNode.saw).toEqual({
      // Both taken, the space's too (it was said not pushed under Bare, and a backup with spaces failed at every sync).
      both: { ok: true, refs: ['ok refs/heads/main pushed', 'ok refs/spaces/s1/heads/main pushed'] },
      // A space's moved where the copy's does not follow: refused before anything is sent.
      back: { ok: false, refs: ['! refs/spaces/s1/heads/main [rejected] (non-fast-forward)'] },
    });
    expect(underNode.there).toBe('refs/heads/main\nrefs/spaces/s1/heads/main');
    expect(underBare).toEqual(underNode);
  });

  // Where Kokoro's model is on this computer (as kokoro.test.ts asks it); in French too where its other languages are.
  it.runIf(kokoroDir())('says a passage with Kokoro as Node does, ONNX Runtime loaded and espeak run under Bare (0367)', () => {
    const languages = languagesDir();
    const env = { ...process.env, ...(languages ? { KURAA_KOKORO_LANGUAGES: languages } : {}) };
    const probe = (cmd: string, file: string) => {
      const out = execFileSync(cmd, [join(HERE, '../dist', file)], { encoding: 'utf8', timeout: 120_000 * SLOW, env });
      const saw = JSON.parse(/^PROBE (.*)$/m.exec(out)![1]!) as Record<string, { words: string[]; seconds: number; ms?: number }>;
      for (const said of Object.values(saw)) delete said.ms;
      return saw;
    };
    const underNode = probe(process.execPath, 'kokoro-probe.cjs');
    const underBare = probe(BARE, 'kokoro-probe.bundle');
    expect(underNode.english!.words).toEqual(['Dr.', 'Okafor', 'wound', 'the', 'clock', 'at', '3', '30', 'We', 'had', 'to', 'wind', 'the', 'rope']);
    if (languages) expect(underNode.french!.words).toEqual(['Les', 'archives', 'enfin', 'ouvertes', 'étaient', 'là']);
    expect(underBare).toEqual(underNode);
  }, 300_000);

  it('takes live editing over its WebSocket, writes the file and commits it', async () => {
    const h = await startBare({});
    await make(h, 'notes.md', '# Notes\n\nWritten under Bare.\n');
    const { room } = (await (await api(h, '/api/rooms?path=notes.md')).json()) as { room: string };
    const c = connectHeadless({ url: `${h.url.replace(/^http/, 'ws')}/collab`, room, token: h.token, user: { name: 'Ada', email: 'ada@example.org', color: '#d33' }, schema: pandocMarkdown.schema });
    clients.push(c);
    await c.ready;
    let at = -1;
    c.read().descendants((n, p) => {
      if (at < 0 && n.isTextblock && n.textContent.startsWith('Written')) at = p + 1;
      return at < 0;
    });
    c.write(new Transform(c.read()).insert(at, pandocMarkdown.schema.text('Typed live. ')).doc);
    await until(() => readFileSync(join(h.dir, 'notes.md'), 'utf8'), (t) => t.includes('Typed live. Written'), 15_000, 'the edit in the file');
    await until(() => git(h.dir, 'log', '-1', '--format=%s'), (s) => s.startsWith('Edit notes.md'), 15_000, 'the edit committed');
  });

  it('lets go of a page whose connection died without a word, as one does while an app is suspended: gone to the others at once, and nothing thrown (0934, 1085)', async () => {
    const h = await startBare({});
    await make(h, 'notes.md', '# Notes\n\nWritten under Bare.\n');
    const { room } = (await (await api(h, '/api/rooms?path=notes.md')).json()) as { room: string };
    // Ada's page reaches the host through a line that can be cut.
    const ends = new Set<Socket>();
    const line = createServer((from) => {
      const to = connect(Number(new URL(h.url).port), '127.0.0.1');
      for (const s of [from, to]) {
        ends.add(s);
        s.on('error', () => undefined);
      }
      from.pipe(to).pipe(from);
    });
    await new Promise<void>((r) => line.listen(0, '127.0.0.1', r));
    const page = (url: string, name: string) => {
      const c = connectHeadless({ url: `${url.replace(/^http/, 'ws')}/collab`, room, token: h.token, user: { name, email: `${name.toLowerCase()}@example.org`, color: '#d33' }, schema: pandocMarkdown.schema });
      clients.push(c);
      return c;
    };
    const ada = page(`http://127.0.0.1:${(line.address() as AddressInfo).port}`, 'Ada');
    const bo = page(h.url, 'Bo');
    await Promise.all([ada.ready, bo.ready]);
    const seen = () => bo.peers().map((p) => p.name);
    await until(seen, (names) => names.includes('Ada'), 10_000, 'Bo to see Ada');
    // And her page's feed of changes, by the host's own copy of ws (the rooms' is crossws's).
    const feed = new WebSocket(`ws://127.0.0.1:${(line.address() as AddressInfo).port}/changes`);
    feed.onerror = () => undefined;
    await new Promise<void>((r) => (feed.onopen = () => r()));
    feed.send(JSON.stringify({ token: h.token }));
    line.close();
    for (const s of ends) s.resetAndDestroy();
    // Well before what no one hears from is given up on (30 s).
    await until(seen, (names) => !names.includes('Ada'), 8_000, 'Ada gone to Bo');
    // Not as the host is gone: it said nothing went wrong, answers, and has Bo still.
    expect(h.output()).not.toMatch(/uncaught|unexpected error/i);
    expect((await api(h, '/api/files?path=notes.md')).status).toBe(200);
    expect(seen()).toEqual(['Bo']);
  });

  it('serves as the phone app’s hub: a workspace made, edited live through the hub, found again once the app’s folders move (0275)', async () => {
    // An app's container, as iOS gives it: its own folder (Application Support) and its Documents.
    const container = (at: string) => ({ KURAA_APP_DIR: join(at, 'Library', 'Kuraa'), KURAA_WORKSPACES_DIR: join(at, 'Documents') });
    const home = temp('kuraa-phone-');
    const first = join(home, 'container-1');
    const h = await startBare({ ...container(first), KURAA_HOST_TOKEN: 'phone-test' }, 30_000, PHONE);
    expect((await api(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Field notes' }) })).status).toBe(201);
    const listed = async (x: BareHost) => ((await (await api(x, '/hub/api/workspaces')).json()) as { workspaces: { id: string; path: string; error?: string }[] }).workspaces;
    const [ws] = await listed(h);
    expect(ws!.path.startsWith(join(first, 'Documents'))).toBe(true);

    // Through the hub, as the app's page asks: its API, and its WebSocket tunnelled to the workspace's host.
    const w = { url: `${h.url}/w/${ws!.id}`, token: h.token };
    expect((await make(w, 'notes.md', '# Notes\n\nWritten on the phone.\n')).status).toBe(201);
    const { room } = (await (await api(w, '/api/rooms?path=notes.md')).json()) as { room: string };
    const c = connectHeadless({ url: `${w.url.replace(/^http/, 'ws')}/collab`, room, token: h.token, user: { name: 'Ada', email: 'ada@example.org', color: '#d33' }, schema: pandocMarkdown.schema });
    clients.push(c);
    await c.ready;
    let at = -1;
    c.read().descendants((n, p) => {
      if (at < 0 && n.isTextblock && n.textContent.startsWith('Written')) at = p + 1;
      return at < 0;
    });
    c.write(new Transform(c.read()).insert(at, pandocMarkdown.schema.text('Typed live. ')).doc);
    await until(() => git(ws!.path, 'log', '-1', '--format=%s'), (s) => s.startsWith('Edit notes.md'), 15_000, 'the edit committed');
    c.destroy();
    await h.stop();

    // The app updated: a new container, its files carried over.
    const second = join(home, 'container-2');
    renameSync(first, second);
    const again = await startBare({ ...container(second), KURAA_HOST_TOKEN: 'phone-test' }, 30_000, PHONE);
    const [found] = await listed(again);
    expect(found).toMatchObject({ id: ws!.id, path: join(second, 'Documents', ws!.path.slice(join(first, 'Documents').length + 1)) });
    expect(found!.error).toBeUndefined();
    // Asked while the workspace is still opening, as the app's page does as it starts: held, then handed to its host
    // (in the hub's process, on no port of its own: 0497), what is sent whole.
    const w2 = { url: `${again.url}/w/${ws!.id}`, token: again.token };
    const [made, read] = await Promise.all([make(w2, 'later.md', '# Later\n'), api(w2, '/api/files?path=notes.md').then((r) => r.text())]);
    expect(read).toContain('Typed live. Written on the phone.');
    expect(made.status).toBe(201);
    expect(readFileSync(join(found!.path, 'later.md'), 'utf8')).toBe('# Later\n');

    // Taken off the list with a WebSocket open to it: its host closes, under Bare, with no port, and ends the socket.
    const socket = new WebSocket(`${w2.url.replace(/^http/, 'ws')}/collab`);
    const ended = new Promise<void>((r) => socket.addEventListener('close', () => r()));
    await new Promise<void>((r, reject) => {
      socket.addEventListener('open', () => r());
      socket.addEventListener('error', () => reject(new Error('no WebSocket to the workspace')));
    });
    const removed = await Promise.race([api(again, `/hub/api/workspaces/${ws!.id}`, { method: 'DELETE' }).then((r) => r.status), new Promise((r) => setTimeout(() => r('still closing'), 20_000 * SLOW))]);
    expect(removed).toBe(200);
    expect(await Promise.race([ended.then(() => 'ended'), new Promise((r) => setTimeout(() => r('still open'), 5000 * SLOW))])).toBe('ended');
    expect(await listed(again)).toEqual([]);
  });

  it('says in the phone app’s own folder what it wrote there, and opens nothing a newer Kuraa did (0644, 1066)', async () => {
    const home = temp('kuraa-phone-format-');
    const app = join(home, 'Library', 'Kuraa');
    // Its people in the app's folder, as on a phone: no one person given (KURAA_PERSON).
    const phone = { KURAA_PERSON: '', KURAA_APP_DIR: app, KURAA_WORKSPACES_DIR: join(home, 'Documents') };
    const h = await startBare(phone, 30_000, PHONE);
    const said = JSON.parse(readFileSync(join(app, 'format.json'), 'utf8')) as { requires: string[] };
    expect(said.requires).toContain('state-sorted');
    expect(h.output()).not.toMatch(/not made private|writes there not said/);
    expect((await api(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Field notes' }) })).status).toBe(201);
    await h.stop();

    // A newer one ran since: this one, put back, opens nothing of it.
    writeFileSync(join(app, 'format.json'), JSON.stringify({ requires: [...said.requires, 'kept-elsewhere'] }));
    const older = await startBare(phone, 30_000, PHONE);
    expect(older.output()).toMatch(/last used by a newer Kuraa \(it needs kept-elsewhere\)/);
    expect(older.output()).not.toMatch(/\] open: /);
    expect(JSON.parse(readFileSync(join(app, 'format.json'), 'utf8'))).toMatchObject({ requires: expect.arrayContaining(['kept-elsewhere']) });
  });

  it('offers the cloud voices from the phone’s hub, as a computer does: each service listed, none ready without its key (0811)', async () => {
    const home = temp('kuraa-phone-voices-');
    const h = await startBare({ KURAA_APP_DIR: join(home, 'Library', 'Kuraa'), KURAA_WORKSPACES_DIR: join(home, 'Documents'), KURAA_WORKSPACES_SHOWN: 'On My iPhone › Kuraa', KURAA_APP_VERSION: '0.99.1', KURAA_HOST_TOKEN: 'phone-test' }, 30_000, PHONE);
    // The app's release, as the app gives it, for Settings; and no folder to choose for new workspaces (1006).
    expect(await (await api(h, '/hub/api/device')).json()).toMatchObject({ release: '0.99.1' });
    expect(await (await api(h, '/hub/api/settings')).json()).toMatchObject({ canAdd: true, workspacesFixed: true });
    expect((await api(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Voices' }) })).status).toBe(201);
    const [ws] = ((await (await api(h, '/hub/api/workspaces')).json()) as { workspaces: { id: string }[] }).workspaces;
    const w = { url: `${h.url}/w/${ws!.id}`, token: h.token };
    const voices = (await (await api(w, '/api/features/read-aloud/voices')).json()) as { sources: { id: string; ready: boolean; sendsTo?: string }[]; voices: unknown[] };
    expect(voices.sources).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'elevenlabs', ready: false, sendsTo: 'ElevenLabs' }), expect.objectContaining({ id: 'speechify', ready: false })]));
    expect(voices.voices).toEqual([]);
  });

  it('keeps a personal backup from the phone’s hub, by libgit2 alone: pushed to after a save, and fetched from (0383)', async () => {
    const home = temp('kuraa-phone-backup-');
    const h = await startBare({ KURAA_APP_DIR: join(home, 'Library', 'Kuraa'), KURAA_WORKSPACES_DIR: join(home, 'Documents'), KURAA_HOST_TOKEN: 'phone-test' }, 30_000, PHONE);
    expect((await api(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Field notes' }) })).status).toBe(201);
    const [ws] = ((await (await api(h, '/hub/api/workspaces')).json()) as { workspaces: { id: string; path: string }[] }).workspaces;
    const w = { url: `${h.url}/w/${ws!.id}`, token: h.token };
    // The backup a folder here (an https site with a token is the same to it, but for the sign-in).
    const backup = join(temp('kuraa-phone-copy-'), 'notes.git');
    // What the phone's host said, where it fails: a crash under Bare says nothing else.
    try {
      // The workspace's branch is the one git's settings start with (init.defaultBranch, else main: initWorkspace), master
      // on GitHub's Windows runners: the backup is made, and looked in, on that.
      const branch = git(ws!.path, 'symbolic-ref', '--short', 'HEAD');
      execFileSync('git', ['init', '-q', '--bare', '-b', branch, backup]);
      // Kept in your settings (0422), whose store opens once the workspace's peers have made the phone an identity.
      const backups = await until(async () => (await (await api(w, '/api/backups')).json()) as { canManage: boolean; kinds: { key: string }[] }, (b) => b.canManage, 30_000, 'backups to be kept in your settings');
      expect(backups).toMatchObject({ canManage: true, kinds: [{ key: 'sync-git.git' }] });
      expect((await api(w, '/api/backups', { method: 'POST', body: JSON.stringify({ target: backup }) })).status).toBe(201);
      expect((await make(w, 'notes.md', '# Notes\n\nWritten on the phone.\n')).status).toBe(201);
      await until(() => git(ws!.path, 'log', '-1', '--format=%s'), (s) => s.startsWith('Create notes.md'), 15_000, 'the file committed');
      await until(() => { try { return git(backup, 'log', '-1', '--format=%s', branch); } catch { return ''; } }, (s) => s.startsWith('Create notes.md'), 30_000, 'the commit in the backup');

      // Another computer of theirs pushes there; the phone's Sync brings it in.
      const other = temp('kuraa-phone-other-');
      execFileSync('git', ['clone', '-q', backup, other]);
      writeFileSync(join(other, 'other.md'), '# From the laptop\n');
      git(other, 'add', '-A');
      git(other, '-c', 'user.name=Ada', '-c', 'user.email=ada@example.org', 'commit', '-q', '-m', 'From the laptop');
      git(other, 'push', '-q', 'origin', branch);
      expect((await api(w, '/api/sync', { method: 'POST', body: '{}' })).status).toBeLessThan(300);
      await until(async () => (await api(w, '/api/files?path=other.md')).status, (s) => s === 200, 30_000, 'the laptop’s file on the phone');
    } catch (e) {
      // And where the backup stands, as the host says (never synced, still busy, or why not) and as git has it.
      const said = (f: () => string | Promise<string>) => Promise.resolve().then(f).catch((x: Error) => `(${x.message.split('\n')[0]})`);
      const standing = await said(async () => JSON.stringify(await (await api(w, '/api/backups')).json()));
      const remotes = await said(() => git(ws!.path, 'config', '--get-regexp', '^remote\\.'));
      const tracking = await said(() => git(ws!.path, 'for-each-ref', 'refs/remotes', 'refs/heads'));
      const there = await said(() => `refs: ${git(backup, 'for-each-ref')} | files: ${readdirSync(join(backup, 'refs', 'heads'), { recursive: true }).join(', ')} | packed-refs: ${existsSync(join(backup, 'packed-refs')) ? readFileSync(join(backup, 'packed-refs'), 'utf8') : 'none'} | ${git(backup, 'count-objects', '-v').replace(/\n/g, ' ')}`);
      throw new Error(`${(e as Error).message}\nbackups: ${standing}\nremotes: ${remotes}\nhere: ${tracking}\nthe backup: ${there}\n${h.output()}`, { cause: e });
    }
    await h.stop();
    // Longer than any one of its waits (30 s each, twice that with KURAA_TEST_SLOW=2) with time for the rest, so a wait
    // that fails says so with the host's output above, not cut short by the test's limit (on Windows, where the
    // backup's push never came, the limit came first and said only that time was up).
  }, 90_000 * SLOW);

  describe('with a host under Node', () => {
    let testnet: Testnet;
    beforeAll(async () => {
      testnet = await createTestnet(3);
    });
    afterAll(async () => {
      await testnet.destroy();
    });

    it('joins its workspace by an invite link, as a phone joins a computer’s, and the two sync both ways', async () => {
      const dir = join(temp('kuraa-node-'), 'notes');
      mkdirSync(dir);
      await initWorkspace(dir, 'Field notes');
      const keys = await personKeys();
      const person = await keys.createPerson('Ada', join(temp('kuraa-node-person-'), 'person.json'));
      const node = await startHost({ dir, timings: FAST, peers: { bootstrap: testnet.bootstrap as never, person, signing: crypto.keyPair() } });
      hosts.push(node);
      const invitation = await node.host.peers!.inviteLink({ hours: 1, once: true });
      const phone = await startBare({ KURAA_INVITE: invitation, KURAA_BOOTSTRAP: (testnet.bootstrap as { host: string; port: number }[]).map((b) => `${b.host}:${b.port}`).join(',') }, 60_000);

      await make(node, 'from-computer.md', '# From the computer\n');
      await until(async () => (await api(phone, '/api/files?path=from-computer.md')).status, (s) => s === 200, 30_000, 'the computer’s file on the phone');
      await make(phone, 'from-phone.md', '# From the phone\n');
      await until(() => existsSync(join(dir, 'from-phone.md')), Boolean, 30_000, 'the phone’s file on the computer');
      await until(() => git(dir, 'rev-parse', 'HEAD') === git(phone.dir, 'rev-parse', 'HEAD'), Boolean, 30_000, 'the same commit on both');
    });

    // Not on GitHub's macOS runners: their VMs do not deliver multicast between processes (macOS asks the person
    // before a program reaches the local network, and no one is there to say yes). On Linux in CI, and on a Mac by hand.
    it.skipIf(process.platform === 'darwin' && !!process.env.GITHUB_ACTIONS)('finds it on the local network with no DHT to reach, joins, and syncs (0324: what a phone does once Apple grants multicast)', async () => {
      // A DHT node no one runs: devices meet only by saying where they are on the local network (lan.ts).
      const nowhere = [{ host: '127.0.0.1', port: 9 }];
      const dir = join(temp('kuraa-node-lan-'), 'notes');
      mkdirSync(dir);
      await initWorkspace(dir, 'Field notes');
      const keys = await personKeys();
      const person = await keys.createPerson('Ada', join(temp('kuraa-node-person-'), 'person.json'));
      const node = await startHost({ dir, timings: FAST, peers: { bootstrap: nowhere as never, person, signing: crypto.keyPair() } });
      hosts.push(node);
      const invitation = await node.host.peers!.inviteLink({ hours: 1, once: true });
      const phone = await startBare({ KURAA_INVITE: invitation, KURAA_BOOTSTRAP: '127.0.0.1:9' }, 60_000);

      await make(node, 'from-computer.md', '# From the computer\n');
      await until(async () => (await api(phone, '/api/files?path=from-computer.md')).status, (s) => s === 200, 30_000, 'the computer’s file on the phone');
      await make(phone, 'from-phone.md', '# From the phone\n');
      await until(() => existsSync(join(dir, 'from-phone.md')), Boolean, 30_000, 'the phone’s file on the computer');
    });
  });
});
