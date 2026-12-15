// The host measured where it runs (0327, after 0323): on an iPhone, in the app's worklet (Bare without a JIT, as iOS
// allows an app), and the same code under Bare on a computer, to compare. Run by the phone's host in place of its hub
// when KURAA_BENCH=<files> is set (an argument the app passes on: `xcrun devicectl device process launch … KURAA_BENCH=
// 5000`), or on a computer: `bare packages/host-bare/dist/phone.bundle KURAA_APP_DIR=<dir> KURAA_BENCH=5000`. In one
// process, so the app's limits are the ones measured; 0323's measure.ts started each runtime as a process of its own.
//
//   commit    a workspace of <files> notes made (as measure.ts makes it), and committed (libgit2)
//   open      that workspace opened by a host of its own, to serving, then to its list of files answered
//   writes    200 files written, ten requests at a time, then committed
//   memory    the most the process held (resident), and at each step (an app's footprint, the app says, told `memory`)
//
//   JavaScript, native  the notes made, as JSON and their words counted, with nothing read or written; and hashed
//
// Each of open and writes for each of KURAA_BENCH_ROUNDS rounds (3), the median said.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { standardTypes } from '@kuraa-writer/formats';
import { standardFormatServices } from '@kuraa-writer/formats/host';
import { initWorkspace, repositoryAt, startHost, type RunningHost } from '@kuraa-writer/host';

const FAST = { flushMs: 100, idleCommitMs: 300, maxCommitMs: 2000 };

/** Text that reads as prose, different in each file (as measure.ts's). */
function prose(i: number): string {
  const words = ['field', 'notes', 'river', 'measure', 'sample', 'morning', 'site', 'water', 'level', 'observed', 'again', 'later', 'the', 'and', 'of', 'a'];
  let s = `# Note ${i}\n\n`;
  let x = i * 2654435761;
  for (let p = 0; p < 6; p++) {
    for (let w = 0; w < 80; w++) {
      x = (x * 1103515245 + 12345) >>> 0;
      s += `${words[x % words.length]} `;
    }
    s += '\n\n';
  }
  return s;
}

const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]!;

/**
 * Measure, in `dir` (made, then taken away), and say each step as it goes; resolves to the results as a table.
 * `memory(label)` is called at each step, for the app to say its footprint then.
 */
export async function bench(o: { dir: string; files: number; rounds: number; say: (m: string) => void; memory?: (label: string) => void }): Promise<string> {
  const { dir, files, rounds, say } = o;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  let peak = 0;
  const rss = () => process.memoryUsage().rss;
  const sample = setInterval(() => (peak = Math.max(peak, rss())), 50);
  const results: Record<string, number[]> = {};
  const note = (what: string, v: number) => {
    (results[what] ??= []).push(v);
    say(`bench: ${what}: ${v.toFixed(0)}`);
  };
  const mark = (label: string) => {
    note(`memory, ${label} (MB)`, rss() / 2 ** 20);
    o.memory?.(label);
  };
  const token = randomBytes(18).toString('base64url');
  // KURAA_BENCH_WATCH=0: the folder not watched for changes made outside the app (watch.ts), to tell the watcher's
  // share of the time.
  const start = (at: string) => startHost({ dir: at, types: standardTypes, formatServices: standardFormatServices, token, host: '127.0.0.1', port: 0, timings: FAST, init: false, ...(process.env.KURAA_BENCH_WATCH === '0' ? { watchFiles: false } : {}) });
  const api = (h: RunningHost, path: string, init: RequestInit = {}) =>
    fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
  try {
    mark('at the start');
    // JavaScript alone, nothing read or written: how much slower V8 runs where it may not compile (an iPhone), set
    // beside the steps that are mostly libgit2's and the disk's. The notes made, read as JSON, their words counted.
    let t0 = performance.now();
    const texts = Array.from({ length: files }, (_, i) => prose(i));
    const back = JSON.parse(JSON.stringify(texts.map((text, i) => ({ path: `note-${i}.md`, text })))) as { text: string }[];
    let words = 0;
    for (const { text } of back) words += text.split(/\s+/).filter((w) => /^[a-z]+$/.test(w)).length;
    note(`JavaScript: ${files} notes made, as JSON, words counted (ms)`, performance.now() - t0);
    // Native code alone: each note hashed (SHA-256), as git hashes what it stores.
    t0 = performance.now();
    for (const text of texts) createHash('sha256').update(text).digest();
    note(`native: ${files} notes hashed (ms)`, performance.now() - t0);
    if (!words) throw new Error('no words counted');
    // The workspace: notes in folders of 100, a picture in every tenth folder.
    const large = join(dir, 'large');
    mkdirSync(large);
    await initWorkspace(large, 'Bench');
    t0 = performance.now();
    for (let i = 0; i < files; i++) {
      const folder = join(large, `folder-${String(Math.floor(i / 100)).padStart(3, '0')}`);
      if (i % 100 === 0) {
        mkdirSync(folder);
        if (i % 1000 === 0) writeFileSync(join(folder, 'picture.png'), randomBytes(300_000));
      }
      writeFileSync(join(folder, `note-${i}.md`), prose(i));
    }
    note(`made: ${files} notes written (ms)`, performance.now() - t0);
    t0 = performance.now();
    // Every file staged and committed, as `git add -A` and `git commit` do, by libgit2 (a host commits only what it
    // wrote itself).
    const repo = repositoryAt(large);
    repo.setAuthor({ name: 'Bench', email: 'bench@kuraa.invalid' });
    await repo.commitAll('Many notes');
    repo.close();
    note(`commit: ${files} notes staged and committed (ms)`, performance.now() - t0);
    mark('committed');

    for (let r = 0; r < rounds; r++) {
      say(`bench: round ${r + 1} of ${rounds}`);
      t0 = performance.now();
      const h = await start(large);
      note('open: serving (ms)', performance.now() - t0);
      const tree = (await (await api(h, '/api/tree')).json()) as { files: unknown[] };
      if (tree.files.length < files) throw new Error(`listed ${tree.files.length} files of ${files}`);
      note('open: listed (ms)', performance.now() - t0);
      mark('opened and listed');
      const w0 = performance.now();
      // Ten at a time, as a page busy with several documents and a sync might ask (as measure.ts).
      for (let i = 0; i < 200; i += 10) {
        await Promise.all(Array.from({ length: 10 }, async (_, j) => {
          const res = await api(h, '/api/files', { method: 'POST', body: JSON.stringify({ path: `written-${r}/w-${i + j}.md`, content: prose(files + i + j) }) });
          if (res.status !== 201) throw new Error(`write ${i + j}: ${res.status}`);
        }));
      }
      note('writes: 200 taken (ms)', performance.now() - w0);
      await h.host.serial((turn) => h.host.commitAll(turn));
      note('writes: 200 committed (ms)', performance.now() - w0);
      mark('after writes');
      await h.close();
    }
    note('memory, most held (MB)', peak / 2 ** 20);
  } finally {
    clearInterval(sample);
    rmSync(dir, { recursive: true, force: true });
  }
  const runtime = 'Bare' in globalThis ? `Bare ${(globalThis as { Bare?: { version?: string } }).Bare?.version ?? ''}` : `Node ${process.version}`;
  const table = [
    `${files} notes, ${rounds} rounds (medians), ${runtime.trim()} on ${process.platform}-${process.arch}`,
    ...Object.entries(results).map(([what, v]) => `${what}: ${median(v).toFixed(0)}`),
  ].join('\n');
  say(`bench: done\n${table}`);
  return table;
}
