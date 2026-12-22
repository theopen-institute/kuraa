// The R engine's session without R: a stand-in environment plays the driver's
// side of the protocol, so what the engine does with what a process says (which
// people's code can forge) is tested quickly, everywhere.
import { describe, expect, it, vi } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { DEFAULT_POLICY, type EngineContext, type Environment, type PackageContext, type SandboxProcess } from '@kuraa-writer/run-kit';
import { mappedView } from '@kuraa-writer/run-kit/node';
import { rEngine, readManifest } from '../src/index.js';
import { splitLines } from '../src/lines.js';

const PREFIX = '\u001fkuraa\u001f';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

interface Driver {
  /** Lines the engine wrote to the process. */
  requests: AsyncIterator<Record<string, unknown>>;
  say(message: object): void;
  exit(): void;
  scratch: string;
}

/** An environment whose one process is played by `play`, once `gate` opens. */
function standIn(play: (d: Driver) => void, gate: Promise<void> = Promise.resolve()): { environment: Environment; killed: () => boolean; asked: () => boolean; started: () => boolean } {
  let killed = false;
  let asked = false;
  let started = false;
  const environment: Environment = {
    id: 'stand-in', label: 'here', sandboxed: true,
    check: async () => ({ available: true, message: '' }),
    async start(req): Promise<SandboxProcess> {
      asked = true;
      await gate;
      started = true;
      const view = mappedView(req, { workspace: '/work', scratch: '/scratch', files: '/kuraa' }, req.mounts);
      req.command(view);
      const stdin = new PassThrough();
      const stdout = new PassThrough();
      let exit!: () => void;
      const exited = new Promise<{ code: number | null; signal: string | null }>((resolve) => (exit = () => {
        stdout.end();
        resolve({ code: 0, signal: null });
      }));
      // R ends when its input does.
      stdin.on('finish', () => exit());
      const lines = (async function* () {
        let buffer = '';
        for await (const chunk of stdin) {
          buffer += String(chunk);
          let nl: number;
          while ((nl = buffer.indexOf('\n')) >= 0) {
            yield JSON.parse(buffer.slice(0, nl)) as Record<string, unknown>;
            buffer = buffer.slice(nl + 1);
          }
        }
      })();
      play({ requests: lines, say: (m) => stdout.write(`${PREFIX}${JSON.stringify(m)}\n`), exit, scratch: req.scratch });
      return {
        stdin, stdout, stderr: new PassThrough(), view, exited,
        interrupt: () => undefined,
        kill: () => {
          killed = true;
          exit();
        },
      };
    },
  };
  return { environment, killed: () => killed, asked: () => asked, started: () => started };
}

function context(environment: Environment, more: Partial<EngineContext> = {}): EngineContext {
  const root = mkdtempSync(join(tmpdir(), 'kuraa-rsession-'));
  mkdirSync(join(root, 'ws'));
  return {
    environment, environmentOptions: undefined,
    workspace: join(root, 'ws'), scratch: join(root, 'scratch'), files: join(root, 'files'), dataDir: join(root, 'data'),
    workspaceKey: 'w', policy: DEFAULT_POLICY, requirements: undefined, options: undefined,
    install: async () => ({ ok: true, message: 'Installed.', log: '', restart: false }),
    remove: async () => ({ ok: true, message: 'Removed.', log: '', restart: false }),
    usedFromEnvironment: () => undefined,
    log: () => undefined, status: () => undefined,
    ...more,
  };
}

describe('the R session', () => {
  it('passes on plots it wrote to scratch, and nothing a process could point elsewhere', async () => {
    const secret = join(mkdtempSync(join(tmpdir(), 'kuraa-secret-')), 'secret.png');
    writeFileSync(secret, 'not for anyone');
    const { environment } = standIn((d) => void (async () => {
      d.say({ type: 'ready', r: 'R 4.5' });
      const req = (await d.requests.next()).value as { id: string; out: string };
      expect(req.out).toBe('/scratch');
      writeFileSync(join(d.scratch, `${req.id}-1.png`), PNG);
      symlinkSync(secret, join(d.scratch, `${req.id}-2.png`));
      d.say({
        type: 'result', id: req.id, outputs: [
          { type: 'image', file: `/scratch/${req.id}-1.png`, width: 672, height: 480 },
          { type: 'image', file: `/scratch/${req.id}-2.png`, width: 1, height: 1 },
          { type: 'image', file: '/scratch/../../secret.png', width: 1, height: 1 },
          { type: 'html', html: '<script>alert(1)</script>' },
          { type: 'text', text: 42 },
        ],
      });
    })());
    const ctx = context(environment);
    const session = rEngine.open(ctx);
    expect(await session.ready).toBe('R 4.5');
    const result = await session.run({ id: 'run-1', code: 'plot(1)', header: 'r', dir: ctx.workspace });
    expect(result.outputs).toEqual([
      { type: 'image', mime: 'image/png', data: PNG.toString('base64'), width: 672, height: 480 },
      { type: 'error', text: 'A plot could not be read.' },
      { type: 'error', text: 'A plot could not be read.' },
      { type: 'text', text: '42' },
    ]);
    expect(readFileSync(secret, 'utf8')).toBe('not for anyone');
  });

  it('starts no process once stopped, even while the environment was still starting it', async () => {
    let open!: () => void;
    const stand = standIn((d) => d.say({ type: 'ready', r: 'R' }), new Promise((r) => (open = r)));
    const session = rEngine.open(context(stand.environment));
    await vi.waitFor(() => expect(stand.asked()).toBe(true));
    await session.stop();
    open();
    expect(await session.ended).toBe('Stopped before R started.');
    expect(stand.killed()).toBe(true);
    await expect(session.ready).rejects.toThrow('Stopped before R started.');
  });

  it('asks no environment to start R once the host has closed', async () => {
    const stand = standIn((d) => d.say({ type: 'ready', r: 'R' }));
    const host = new AbortController();
    host.abort();
    const session = rEngine.open(context(stand.environment, { signal: host.signal }));
    expect(await session.ended).toBe('Stopped before R started.');
    expect(stand.asked()).toBe(false);
  });

  it('starts nothing for a workspace that asks for installs where they are off, saying why (0136)', async () => {
    const stand = standIn((d) => d.say({ type: 'ready', r: 'R' }));
    const session = rEngine.open(context(stand.environment, { requirements: { packages: ['dplyr'] } }));
    await expect(session.ready).rejects.toThrow('.kuraa/run.json asks for packages (r.packages) to be installed, but installing packages is off');
    expect(stand.started()).toBe(false);
    // Where they are on, it starts.
    const allowed = rEngine.open(context(stand.environment, { requirements: { packages: ['dplyr'] }, allowInstalls: true }));
    expect(await allowed.ready).toBe('R');
    await allowed.stop();
  });

  it('tells the environment still starting it that it is not wanted: stopped, or the host closing (0136)', async () => {
    const waiting = (): { environment: Environment; signal: () => AbortSignal | undefined } => {
      let signal: AbortSignal | undefined;
      const environment: Environment = {
        id: 'stand-in', label: 'here', sandboxed: true,
        check: async () => ({ available: true, message: '' }),
        // As one building an image: until told it is not wanted.
        start: (req) => new Promise<SandboxProcess>((_, reject) => {
          signal = req.signal;
          req.signal?.addEventListener('abort', () => reject(new Error('Building was stopped.')), { once: true });
        }),
      };
      return { environment, signal: () => signal };
    };
    const one = waiting();
    const stopped = rEngine.open(context(one.environment));
    // Told once the environment is starting R, not after a time a busy runner may not keep.
    await vi.waitFor(() => expect(one.signal()).toBeDefined());
    expect(one.signal()?.aborted).toBe(false);
    await stopped.stop();
    expect(await stopped.ended).toBe('Building was stopped.');
    const two = waiting();
    const host = new AbortController();
    const closed = rEngine.open(context(two.environment, { signal: host.signal }));
    await vi.waitFor(() => expect(two.signal()).toBeDefined());
    host.abort();
    expect(await closed.ended).toBe('Building was stopped.');
  });

  it('does not answer install.packages() once R has been stopped', async () => {
    let finish!: () => void;
    const installing = new Promise<void>((r) => (finish = r));
    const { environment } = standIn((d) => {
      d.say({ type: 'ready', r: 'R' });
      d.say({ type: 'install', refs: ['dplyr', 3] });
    });
    const refs: string[][] = [];
    const session = rEngine.open(context(environment, {
      install: async (r) => {
        refs.push(r);
        await installing;
        return { ok: true, message: 'Installed.', log: '', restart: false };
      },
    }));
    await session.ready;
    await vi.waitFor(() => expect(refs).toHaveLength(1));
    await session.stop();
    finish();
    await new Promise((r) => setTimeout(r, 20));
    expect(refs).toEqual([['dplyr']]);
  });

  it('answers install.packages() with the number of its asking (0136)', async () => {
    const answers: Record<string, unknown>[] = [];
    const { environment } = standIn((d) => void (async () => {
      d.say({ type: 'ready', r: 'R' });
      d.say({ type: 'install', id: 7, refs: ['dplyr'] });
      d.say({ type: 'remove', id: 'seven', refs: ['dplyr'] });
      answers.push((await d.requests.next()).value as Record<string, unknown>, (await d.requests.next()).value as Record<string, unknown>);
    })());
    const session = rEngine.open(context(environment));
    await session.ready;
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    expect(answers).toEqual([
      { type: 'done', id: 7, ok: true, message: 'Installed.' },
      // A number is all an asking has: anything else is none.
      { type: 'done', id: null, ok: true, message: 'Removed.' },
    ]);
    await session.stop();
  });

  it('passes on as used from the environment only names and versions of their shape, and so many (0136)', async () => {
    const { environment } = standIn((d) => void (async () => {
      d.say({ type: 'ready', r: 'R' });
      const req = (await d.requests.next()).value as { id: string };
      d.say({
        type: 'result', id: req.id, outputs: [], fromEnvironment: [
          { name: 'ggplot2', version: '3.5.1' }, { name: 'evil\nname', version: '1' }, { name: 'dplyr', version: 'one' }, { name: 7, version: '1' }, null,
          ...Array.from({ length: 2000 }, (_, i) => ({ name: `p${i}`, version: '1.0' })),
        ],
      });
    })());
    const used: { name: string; version: string }[] = [];
    const ctx = context(environment, { usedFromEnvironment: (p) => void used.push(...p) });
    const session = rEngine.open(ctx);
    await session.run({ id: 'run-1', code: 'library(ggplot2)', header: 'r', dir: ctx.workspace });
    expect(used).toHaveLength(1000);
    expect(used.slice(0, 2)).toEqual([{ name: 'ggplot2', version: '3.5.1' }, { name: 'p0', version: '1.0' }]);
  });

  it('reads long replies a chunk at a time, and refuses one too long to hold', () => {
    const lines: string[] = [];
    const overflows: number[] = [];
    const feed = splitLines((l) => lines.push(l), (p) => overflows.push(p.length), 10);
    feed('ab');
    feed('c\nde');
    feed('f\n0123456789AB');
    feed('CD\nlast\n');
    expect(lines).toEqual(['abc', 'def', 'last']);
    expect(overflows).toEqual([12]);
  });
});

describe('R packages', () => {
  it('reads a manifest of the wrong shape as what it can, and removes only package names', async () => {
    const ws = mkdtempSync(join(tmpdir(), 'kuraa-manifest-'));
    mkdirSync(join(ws, '.kuraa'));
    writeFileSync(join(ws, '.kuraa/r-packages.json'), JSON.stringify({ requested: 'dplyr', packages: { a: { version: '1', ref: 'a@1' }, b: 'x' }, environment: { c: 2 }, system: ['libxml2-dev', 7] }));
    expect(readManifest(ws)).toEqual({ requested: [], packages: { a: { version: '1', ref: 'a@1' } }, environment: {}, system: ['libxml2-dev'] });

    const data = mkdtempSync(join(tmpdir(), 'kuraa-data-'));
    const outside = join(data, 'elsewhere');
    mkdirSync(join(data, 'workspaces', 'w', 'lib'), { recursive: true });
    symlinkSync(ws, outside);
    const ctx = { ...context(standIn(() => undefined).environment), workspace: ws, dataDir: data, commit: async () => undefined } as PackageContext;
    const result = await rEngine.packages!.remove(ctx, ['../../elsewhere']);
    expect(result).toMatchObject({ ok: false, message: 'Not a package name: ../../elsewhere.' });
    expect(existsSync(outside)).toBe(true);
  });

  it('records as used from the environment only what has a package’s name and a version’s shape (0136)', async () => {
    const ws = mkdtempSync(join(tmpdir(), 'kuraa-manifest-'));
    const commits: string[] = [];
    const ctx = { ...context(standIn(() => undefined).environment), workspace: ws, commit: async (_paths: string[], message: string) => void commits.push(message) } as PackageContext;
    // What a process says it loaded: its code can say anything.
    await rEngine.packages!.recordUsed(ctx, [
      { name: 'ggplot2', version: '3.5.1' },
      { name: 'x\nKuraa-Refused: abc notes.md', version: '1.0' },
      { name: '../../etc', version: '1' },
      { name: 'dplyr', version: '1.0; rm -rf /' },
      { name: '__proto__', version: '1' },
    ]);
    expect(readManifest(ws).environment).toEqual({ ggplot2: '3.5.1' });
    expect(commits).toEqual(['R packages: record ggplot2 from the environment']);
    await rEngine.packages!.recordUsed(ctx, [{ name: 'bad name', version: '1' }]);
    expect(commits).toHaveLength(1);
  });
  it('has a host that writes the manifest write it, in its turn, and commit it (1000 R3)', async () => {
    const ws = mkdtempSync(join(tmpdir(), 'kuraa-manifest-'));
    const writes: { path: string; text: string; message: string }[] = [];
    const commits: string[] = [];
    const ctx = {
      ...context(standIn(() => undefined).environment),
      workspace: ws,
      commit: async (_paths: string[], message: string) => void commits.push(message),
      write: async (path: string, text: string, message: string) => void writes.push({ path, text, message }),
    } as PackageContext;
    await rEngine.packages!.recordUsed(ctx, [{ name: 'ggplot2', version: '3.5.1' }]);
    // Not written beside the host's queue, nor committed apart.
    expect(existsSync(join(ws, '.kuraa', 'r-packages.json'))).toBe(false);
    expect(commits).toEqual([]);
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({ path: '.kuraa/r-packages.json', message: 'R packages: record ggplot2 from the environment' });
    expect(JSON.parse(writes[0]!.text)).toMatchObject({ environment: { ggplot2: '3.5.1' } });
  });
});
