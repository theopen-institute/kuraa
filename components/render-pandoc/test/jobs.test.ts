// Renders handed as jobs to where WebAssembly runs (0300), with runners made up for the test: what a job is given, its
// time limit and stopping it, what it may write back, and what is said where a program is not there.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ProgramJob, ProgramRun, RendererContext, WebAssemblyJobs } from '@kuraa-writer/run-kit';
import { pandocRenderer } from '../src/index.js';
import { jobPath } from '../src/jobs.js';
import { programsThere } from '../src/programs.js';

describe('renders handed as jobs (0300)', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-jobs-'));
    mkdirSync(join(dir, 'scratch', 'work'), { recursive: true });
    mkdirSync(join(dir, 'scratch', 'out'), { recursive: true });
    writeFileSync(join(dir, 'a.md'), '# Arrival\n');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const ctx = (webAssembly: WebAssemblyJobs, o: Partial<RendererContext> = {}): RendererContext => ({
    scratch: join(dir, 'scratch'), workspace: dir, read: async () => null, timeLimitMs: 60_000, signal: new AbortController().signal,
    log: () => {}, status: () => {}, webAssembly, ...o,
  });
  /** A runner that answers each job as `answer` does, keeping what it was given and whether it was told to stop. */
  const runner = (answer: (job: ProgramJob, signal: AbortSignal) => Promise<ProgramRun>, programs = ['pandoc', 'typst']) => {
    const given: ProgramJob[] = [];
    const stopped: boolean[] = [];
    const jobs: WebAssemblyJobs = {
      programs,
      run: (job, signal) => {
        given.push(job);
        signal.addEventListener('abort', () => stopped.push(true));
        return answer(job, signal);
      },
    };
    return { jobs, given, stopped };
  };
  const never = () => new Promise<ProgramRun>(() => {});

  it('tells a job’s paths: in work/ or out/, nothing climbing out', () => {
    expect(jobPath('work/ws/a.md')).toBe('work/ws/a.md');
    expect(jobPath('out/document.typ')).toBe('out/document.typ');
    for (const p of ['a.md', 'work', 'work/', '/work/a.md', 'work/../x', 'out/./a', 'work//a', 'home/x', 'work/a\0b']) expect(jobPath(p), p).toBeNull();
  });

  it('gives a job the document copied in, and nothing of the computer', async () => {
    const r = runner(async () => ({ code: 3, files: {}, said: 'pandoc: no.\n' }));
    const done = await pandocRenderer.render(ctx(r.jobs), { input: join(dir, 'a.md'), format: 'html' });
    expect(done).toMatchObject({ ok: false, message: 'The document could not be rendered: pandoc: pandoc: no.' });
    expect(r.given).toHaveLength(1);
    expect(r.given[0]!.program).toBe('pandoc');
    expect(r.given[0]!.args).toEqual(['/work/ws/a.md', '-f', 'markdown', '-t', 'json', '-o', '/out/tree.json']);
    expect(Object.keys(r.given[0]!.files)).toEqual(['work/ws/a.md']);
    expect(new TextDecoder().decode(r.given[0]!.files['work/ws/a.md'])).toBe('# Arrival\n');
  });

  it('gives up a job at the render’s time limit, and when the render is stopped, telling the runner to stop it', async () => {
    const slow = runner(never);
    const late = await pandocRenderer.render(ctx(slow.jobs, { timeLimitMs: 50 }), { input: join(dir, 'a.md'), format: 'html' });
    expect(late.ok).toBe(false);
    expect(late.message).toMatch(/stopped after \d+ seconds/);
    expect(slow.stopped).toEqual([true]);

    const stop = new AbortController();
    const going = pandocRenderer.render(ctx(slow.jobs, { signal: stop.signal }), { input: join(dir, 'a.md'), format: 'html' });
    setTimeout(() => stop.abort(), 50);
    expect((await going).message).toMatch(/The render was stopped/);
    expect(slow.stopped).toEqual([true, true]);

    const broken = runner(async () => {
      throw new Error('the page closed');
    });
    expect((await pandocRenderer.render(ctx(broken.jobs), { input: join(dir, 'a.md'), format: 'html' })).message).toMatch(/pandoc stopped unexpectedly: the page closed/);
  });

  it('writes back only into the job’s work/ and out/', async () => {
    const scratch = join(dir, 'scratch');
    const there = (files: Record<string, Uint8Array>) => programsThere(runner(async () => ({ code: 0, files, said: '' })).jobs);
    const o = { scratch, log: join(scratch, 'log'), timeLimitMs: 60_000, signal: new AbortController().signal };
    await expect(there({ 'out/media/a.png': new Uint8Array([1]) }).pandoc([], o)).resolves.toEqual({ code: 0, stopped: null });
    for (const p of ['../escaped', 'out/../../escaped', 'render.log', '/etc/x']) await expect(there({ [p]: new Uint8Array([1]) }).pandoc([], o), p).rejects.toThrow(/where it may not/);
  });

  it('says what the device does not have, rather than offering a download', async () => {
    const r = runner(never, ['pandoc']);
    expect(await pandocRenderer.render(ctx(r.jobs), { input: join(dir, 'a.md'), format: 'pdf' })).toEqual({ ok: false, message: expect.stringMatching(/need Typst, which this device does not have/), log: '' });
    const none = runner(never, []);
    expect(await pandocRenderer.render(ctx(none.jobs), { input: join(dir, 'a.md'), format: 'html' })).toEqual({ ok: false, message: expect.stringMatching(/needs pandoc, which this device does not have/), log: '' });
    expect(await pandocRenderer.convert!(ctx(none.jobs), { input: join(dir, 'in.docx') })).toMatchObject({ ok: false, message: expect.stringMatching(/this device does not have/) });
    expect(r.given).toEqual([]);
  });
});
