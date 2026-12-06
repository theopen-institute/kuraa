// Where WebAssembly runs, for tests (0300): jobs.ts's runners in this process, as the app's render page runs them, on
// the programs as this computer has them. A job runs to its end (no worker to stop): a test of stopping one uses a slow
// runner of its own.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { ProgramJob, ProgramRun, WebAssemblyJobs } from '@kuraa-writer/run-kit';
import { pandocJob, typstJob, type TypstGlue } from '../src/jobs.js';
import { pandocWasm, typstParts } from '../src/where.js';

export interface LocalJobs extends WebAssemblyJobs {
  /** The jobs it was given. */
  jobs: ProgramJob[];
}

export async function localJobs(): Promise<LocalJobs> {
  const wasm = pandocWasm();
  const module = wasm ? await WebAssembly.compile(readFileSync(wasm)) : null;
  const parts = typstParts();
  let typst: { glue: TypstGlue; fonts: Uint8Array[] } | null = null;
  if (parts) {
    const glue = await import(pathToFileURL(parts.glue).href) as TypstGlue & { initSync(o: { module: Uint8Array }): unknown };
    glue.initSync({ module: new Uint8Array(readFileSync(parts.module)) });
    const fonts = readdirSync(parts.fonts).filter((n) => /\.(otf|ttf|ttc)$/i.test(n)).sort().map((n) => new Uint8Array(readFileSync(join(parts.fonts, n))));
    typst = { glue, fonts };
  }
  const jobs: ProgramJob[] = [];
  return {
    jobs,
    programs: [...(module ? ['pandoc'] : []), ...(typst ? ['typst'] : [])],
    async run(job): Promise<ProgramRun> {
      jobs.push(job);
      if (job.program === 'pandoc' && module) return pandocJob(module, job);
      if (job.program === 'typst' && typst) return typstJob(typst.glue, typst.fonts, job);
      throw new Error(`No ${job.program} here.`);
    },
  };
}
