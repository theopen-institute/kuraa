// The programs a render runs, on its scratch folder (scratch/work, scratch/out), either way (0300):
//
//   here    pandoc.wasm under node:wasi in a worker thread (wasi.ts), Typst sealed in a node:vm context (typst.ts);
//   there   handed as jobs (jobs.ts) to where the host's RendererContext.webAssembly runs them, for a host that runs no
//           WebAssembly itself (an iPhone's): the folders' files in, what was written back into them.
//
// Either way pandoc sees the same two folders and Typst the same files, and a render or an import is written once.
import { appendFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import type { JobFiles, ProgramJob, ProgramRun, WebAssemblyJobs } from '@kuraa-writer/run-kit';
import { jobPath } from './jobs.js';
import { runTypst, typstMessages } from './typst.js';
import { runPandoc, type PandocRun } from './wasi.js';
import { STOPPED, tooLong } from './worker.js';

export interface TypstRun {
  ok: boolean;
  message: string;
  said: string;
}

export interface Programs {
  /** pandoc with these arguments, seeing scratch/work and scratch/out as /work and /out; what it prints appended to `log`. */
  pandoc(args: string[], o: { scratch: string; log: string; timeLimitMs: number; signal: AbortSignal }): Promise<PandocRun>;
  /** Typst: scratch/out/document.typ to scratch/out/document.pdf, seeing scratch/work as /work; null where there is none. */
  typst: ((o: { scratch: string; timeLimitMs: number; signal: AbortSignal }) => Promise<TypstRun>) | null;
}

/** Run here: pandoc.wasm and Typst as this host has them (where.ts). */
export function programsHere(wasm: string, typst: { glue: string; module: string; fonts: string } | null): Programs {
  return {
    async pandoc(args, o) {
      // Nothing to read on its input: it is given its input by name.
      const stdin = join(o.scratch, 'nothing');
      await writeFile(stdin, '');
      return runPandoc(wasm, args, { preopens: { '/work': join(o.scratch, 'work'), '/out': join(o.scratch, 'out') }, log: o.log, stdin, timeLimitMs: o.timeLimitMs, signal: o.signal });
    },
    typst: typst ? (o) => runTypst(typst, o.scratch, o) : null,
  };
}

/** Every file under scratch's work/ and out/, as a job's files. */
async function filesOf(scratch: string, tops: string[]): Promise<JobFiles> {
  const files: JobFiles = {};
  const walk = async (dir: string) => {
    for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
      const p = join(dir, e.name);
      if (e.isDirectory()) await walk(p);
      else if (e.isFile()) files[relative(scratch, p).split(sep).join('/')] = new Uint8Array(await readFile(p));
    }
  };
  for (const top of tops) await walk(join(scratch, top));
  return files;
}

/** What a job wrote, written into scratch: only into its work/ and out/. */
async function writeBack(scratch: string, files: JobFiles): Promise<void> {
  for (const [path, bytes] of Object.entries(files)) {
    if (!jobPath(path)) throw new Error(`A program wrote where it may not: ${path}`);
    const to = join(scratch, ...path.split('/'));
    await mkdir(dirname(to), { recursive: true });
    await writeFile(to, bytes);
  }
}

/** A job, run there: its run, or why there is none (as a worker's here: its time limit, the render stopped). */
export function runJob(jobs: WebAssemblyJobs, job: ProgramJob, o: { timeLimitMs: number; signal: AbortSignal; what: string }): Promise<{ run: ProgramRun | null; stopped: string | null }> {
  if (o.signal.aborted) return Promise.resolve({ run: null, stopped: STOPPED });
  const stop = new AbortController();
  return new Promise((resolve) => {
    let done = false;
    const finish = (r: { run: ProgramRun | null; stopped: string | null }) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      o.signal.removeEventListener('abort', onAbort);
      resolve(r);
    };
    const giveUp = (why: string) => {
      stop.abort();
      finish({ run: null, stopped: why });
    };
    const timer = setTimeout(() => giveUp(tooLong(o.timeLimitMs)), o.timeLimitMs);
    const onAbort = () => giveUp(STOPPED);
    o.signal.addEventListener('abort', onAbort);
    jobs.run(job, stop.signal).then(
      (run) => finish({ run, stopped: null }),
      (e: Error) => finish({ run: null, stopped: `${o.what} stopped unexpectedly: ${e?.message ?? String(e)}` }),
    );
  });
}

/** Run there: handed as jobs to where WebAssembly runs (RendererContext.webAssembly), as far as it has the programs. */
export function programsThere(jobs: WebAssemblyJobs): Programs {
  return {
    async pandoc(args, o) {
      const files = await filesOf(o.scratch, ['work', 'out']);
      const r = await runJob(jobs, { program: 'pandoc', args, files }, { ...o, what: 'pandoc' });
      if (!r.run) return { code: null, stopped: r.stopped };
      await appendFile(o.log, `${r.run.said}${r.run.error ? `\n${r.run.error}\n` : ''}`);
      await writeBack(o.scratch, r.run.files);
      return { code: r.run.code, stopped: null };
    },
    typst: jobs.programs.includes('typst')
      ? async (o) => {
        const files = await filesOf(o.scratch, ['work']);
        files['out/document.typ'] = new Uint8Array(await readFile(join(o.scratch, 'out', 'document.typ')));
        const r = await runJob(jobs, { program: 'typst', args: ['/out/document.typ'], files }, { ...o, what: 'Typst' });
        if (!r.run) return { ok: false, message: r.stopped ?? 'Typst stopped unexpectedly.', said: '' };
        if (r.run.code !== 0 || !r.run.files['out/document.pdf']) return { ok: false, message: `Typst: ${typstMessages(r.run.error ?? r.run.said)}`, said: r.run.said };
        await writeBack(o.scratch, { 'out/document.pdf': r.run.files['out/document.pdf'] });
        return { ok: true, message: '', said: r.run.said };
      }
      : null,
  };
}
