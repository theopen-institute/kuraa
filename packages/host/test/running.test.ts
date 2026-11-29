// Running code on the host, as the review of 0135 found it: what a session may
// see, how many there are, what code leaves behind, and which output is which
// chunk's. With an engine and an environment that start no process.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RoomMessage, RunRecord } from '@kuraa/session/model';
import type { Engine, EngineContext, EngineSession, Environment } from '@kuraa/run-kit';
import { Runner, type RunOptions } from '../src/runner.js';

interface Opened { ctx: EngineContext; stopped: boolean }

const roots: string[] = [];
const runners: Runner[] = [];

afterEach(async () => {
  for (const r of runners.splice(0)) await r.close();
  for (const d of roots.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** A runner with one engine, whose sessions answer with the code they were given. */
function setup(o: { hidden?: (path: string) => Promise<string[]>; options?: Partial<RunOptions>; reply?: (code: string) => Promise<void> } = {}) {
  const opened: Opened[] = [];
  const engine: Engine = {
    id: 'fake', label: 'Fake', handles: ['fake'],
    open(ctx) {
      const s: Opened = { ctx, stopped: false };
      opened.push(s);
      const session: EngineSession = {
        ready: Promise.resolve('fake 1'),
        ended: new Promise(() => undefined),
        run: async (req) => {
          await o.reply?.(req.code);
          return { outputs: [{ type: 'text', text: req.code }], interrupted: false };
        },
        interrupt: () => undefined,
        stop: async () => void (s.stopped = true),
      };
      return session;
    },
  };
  const environment: Environment = { id: 'here', label: 'here', sandboxed: true, check: async () => ({ available: true, message: '' }), start: async () => { throw new Error('unused'); } };
  const root = mkdtempSync(join(tmpdir(), 'kuraa-running-'));
  roots.push(root);
  const messages: RoomMessage[] = [];
  const runner = new Runner({
    root, stateDir: join(root, '.state'),
    components: { engines: new Map([['fake', engine]]), environments: new Map([['here', environment]]), tools: new Map(), syncs: new Map(), renderers: new Map() },
    options: { engines: ['fake'], ...o.options },
    broadcast: (_path, m) => messages.push(m), broadcastAll: () => undefined, commit: async () => undefined, log: () => undefined,
    hidden: o.hidden,
  });
  runners.push(runner);
  const by = { name: 'Ada', email: '', color: '#000' };
  const run = (code: string, c: { path?: string; index?: number; label?: string | null } = {}) =>
    runner.run(c.path ?? 'doc.Rmd', { engine, code, header: 'fake', chunk: { label: c.label ?? null, index: c.index ?? 0, codeHash: code }, by });
  const finished = async (record: RunRecord) => {
    for (let i = 0; i < 300 && (record.state === 'queued' || record.state === 'running'); i++) await new Promise((r) => setTimeout(r, 10));
    return record;
  };
  return { runner, run, finished, opened, messages, root, engine };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('a session', () => {
  it('dropped while what it may not see is asked never opens (0135)', async () => {
    let asked!: () => void;
    const asking = new Promise<void>((r) => (asked = r));
    let answer!: (hide: string[]) => void;
    const t = setup({ hidden: () => { asked(); return new Promise((r) => (answer = r)); } });
    const record = t.run('a');
    await asking;
    await t.runner.restart('doc.Rmd');
    answer([]);
    await sleep(30);
    expect((await t.finished(record)).state).toBe('cancelled');
    expect(t.opened).toHaveLength(0);
  });
});
