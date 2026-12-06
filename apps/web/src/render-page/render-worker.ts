// One job of the render page's (0300), in a worker of its own, which the page ends when the job is given up: pandoc or
// Typst run on the job's files (render-pandoc's jobs.ts), what it came to posted back, its files' buffers handed over.
import type { ProgramJob, ProgramRun } from '@kuraa-writer/run-kit';
import { pandocJob, typstJob, type TypstGlue } from '@kuraa-writer/render-pandoc/jobs';

export interface WorkerJob {
  job: ProgramJob;
  /** pandoc.wasm, or Typst's compiler, compiled by the page. */
  module: WebAssembly.Module;
  /** Typst's: its fonts, and where its glue is (a module the hub serves sealed: no code from strings). */
  fonts?: Uint8Array[];
  glue?: string;
}

export type WorkerAnswer = { run: ProgramRun } | { failed: string };

const post = (answer: WorkerAnswer, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(answer, transfer);

self.onmessage = async (e: MessageEvent<WorkerJob>) => {
  const { job, module, fonts, glue } = e.data;
  try {
    let run: ProgramRun;
    if (job.program === 'pandoc') run = await pandocJob(module, job);
    else if (job.program === 'typst' && glue) {
      const g = (await import(/* @vite-ignore */ glue)) as TypstGlue & { initSync(o: { module: WebAssembly.Module }): unknown };
      g.initSync({ module });
      run = await typstJob(g, fonts ?? [], job);
    } else throw new Error(`No ${job.program} here.`);
    post({ run }, [...new Set(Object.values(run.files).map((f) => f.buffer))]);
  } catch (err) {
    post({ failed: String((err as Error)?.message ?? err) });
  }
};
