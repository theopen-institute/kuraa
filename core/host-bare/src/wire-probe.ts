// How a message between threads is best carried (0370 step 1), timed under each runtime: each of libgit2's thread's
// kinds of answer sent as it is (the structured clone), and as JSON text parsed where it lands; the best of five rounds
// of each, said as `WIRE {…}`. Built with `build.mjs --measure`; run by hand, its worker this same file, as
// `KURAA_WIRE_FILE=dist/wire-probe.cjs node dist/wire-probe.cjs` and
// `KURAA_WIRE_FILE=dist/wire-probe.bundle bare dist/wire-probe.bundle` (absolute paths).
import { Worker, isMainThread, parentPort } from 'node:worker_threads';

type Way = 'clone' | 'json';

if (!isMainThread) {
  parentPort!.on('message', (m: unknown) => {
    // Answered as it came, in the way it came: a string is JSON, turned back into a value and out again.
    if (typeof m === 'string') {
      const v = JSON.parse(m) as { id: number; args: unknown[] };
      parentPort!.postMessage(JSON.stringify({ t: 'done', id: v.id, value: v.args[0] }));
    } else {
      const v = m as { id: number; args: unknown[] };
      parentPort!.postMessage({ t: 'done', id: v.id, value: v.args[0] });
    }
  });
} else {
  void (async () => {
    const w = new Worker(process.env.KURAA_WIRE_FILE!);
    const pending = new Map<number, () => void>();
    w.on('message', (m: unknown) => {
      const v = (typeof m === 'string' ? JSON.parse(m) : m) as { id: number };
      pending.get(v.id)?.();
      pending.delete(v.id);
    });
    let id = 0;
    const call = (way: Way, args: unknown[]) => new Promise<void>((resolve) => {
      const n = ++id;
      pending.set(n, resolve);
      const m = { t: 'call', id: n, h: 1, method: 'resolve', args };
      w.postMessage(way === 'json' ? JSON.stringify(m) : m);
    });
    const listing = Array.from({ length: 5000 }, (_, i) => ({ path: `folder-${Math.floor(i / 100)}/note-${i}.md`, oid: '0123456789abcdef0123456789abcdef01234567', mode: 0o100644, size: 3000 }));
    const text = 'The tide came in, and the boats lifted on it. '.repeat(65);
    const cases: [string, (way: Way) => Promise<void>][] = [
      ['5000 small calls, one at a time', async (way) => { for (let i = 0; i < 5000; i++) await call(way, ['0123456789abcdef0123456789abcdef01234567']); }],
      ['2000 calls carrying 3 kB', async (way) => { for (let i = 0; i < 2000; i++) await call(way, [{ path: `folder/note-${i}.md`, content: text }]); }],
      ['20 calls carrying 5000 entries', async (way) => { for (let i = 0; i < 20; i++) await call(way, [listing]); }],
    ];
    const out: Record<string, Record<Way, number>> = {};
    for (const [name, run] of cases) {
      out[name] = { clone: Infinity, json: Infinity };
      for (let round = 0; round < 5; round++) {
        for (const way of ['clone', 'json'] as const) {
          const t = performance.now();
          await run(way);
          out[name]![way] = Math.min(out[name]![way], Math.round(performance.now() - t));
        }
      }
    }
    console.log(`WIRE ${JSON.stringify(out)}`);
    await w.terminate();
    process.exit(0);
  })();
}
