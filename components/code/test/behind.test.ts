// Out-of-date outputs and Rebuild above (0320, behind.ts): whether code ran on the chunks above as they now read,
// from what a session has run, and what is said of it beside a chunk.
import { describe, expect, it } from 'vitest';
import type { CodeChunkKey, CodeChunkState, CodeStep } from '../src/contract.js';
import { adviseChunk, behind, describeBehind, keptHere, latestStep, standing, startsFrom } from '../src/behind.js';

/** A stand-in for a chunk's code's hash: what matters is that two codes differ. */
const hashText = (code: string) => `h:${code}`;
const chunk = (index: number, code: string, label: string | null = null): CodeChunkKey => ({ index, label, codeHash: hashText(code) });
const step = (c: CodeChunkKey, complete = true): CodeStep => ({ label: c.label, index: c.index, codeHash: c.codeHash, complete });

describe('behind', () => {
  const a = chunk(0, 'x <- 1', 'setup');
  const b = chunk(1, 'y <- x + 1');
  const c = chunk(2, 'z <- y * 2');

  it('is null when every chunk above ran as it now reads', () => {
    expect(behind([a, b], [step(a), step(b)])).toBeNull();
    // Order among the steps, and runs of other chunks, do not matter.
    expect(behind([a, b], [step(b), step(c), step(a)])).toBeNull();
  });

  it('finds the first chunk above that never ran, changed, or ran only in part', () => {
    expect(behind([a, b], [step(b)])).toMatchObject({ chunk: a, why: 'not-run' });
    expect(behind([a, b], [step(a), { ...step(b), codeHash: hashText('y <- 0') }])).toMatchObject({ chunk: b, why: 'changed' });
    expect(behind([a, b], [step(a), step(b, false)])).toMatchObject({ chunk: b, why: 'incomplete' });
  });

  it('counts only the latest run of a chunk', () => {
    const old = { ...step(b), codeHash: hashText('y <- 0') };
    expect(behind([b], [step(b), old])).toMatchObject({ why: 'changed' });
    expect(behind([b], [old, step(b)])).toBeNull();
    expect(behind([b], [step(b), step(b, false)])).toMatchObject({ why: 'incomplete' });
  });

  it('matches labelled chunks by label, and others by place or code', () => {
    // A chunk renamed: its old runs are another chunk's.
    expect(behind([{ ...a, label: 'init' }], [step(a)])).toMatchObject({ why: 'not-run' });
    // An unlabelled chunk moved down by one inserted above it is still found by its code.
    expect(behind([{ ...b, index: 4 }], [step(b)])).toBeNull();
  });

  it('finds the same chunk as scanning the steps for each one', () => {
    // An unlabelled chunk's latest step is the later of the last by place and the last by code.
    let seed = 7;
    const pick = (n: number) => (seed = (seed * 1103515245 + 12345) % 2 ** 31) % n;
    const codes = ['a', 'b', 'c'].map(hashText);
    const key = () => ({ label: pick(3) === 0 ? `l${pick(2)}` : null, index: pick(4), codeHash: codes[pick(3)]! });
    for (let round = 0; round < 500; round++) {
      const above = Array.from({ length: pick(5) }, key);
      const steps: CodeStep[] = Array.from({ length: pick(8) }, () => ({ ...key(), complete: pick(4) > 0 }));
      let expected: { chunk: unknown; why: string } | null = null;
      for (const chunk of above) {
        const s = latestStep(chunk, steps);
        const why = !s ? 'not-run' : s.codeHash !== chunk.codeHash ? 'changed' : !s.complete ? 'incomplete' : null;
        if (why) {
          expected = { chunk, why };
          break;
        }
      }
      expect(behind(above, steps)).toEqual(expected);
    }
  });

  it('says why in a few words', () => {
    expect(describeBehind({ chunk: a, why: 'changed' })).toBe('chunk “setup” changed since');
    expect(describeBehind({ chunk: b, why: 'not-run' })).toBe('ran without chunk 2');
    expect(describeBehind({ chunk: b, why: 'incomplete' })).toBe('chunk 2 had not run in full');
  });
});

describe('what is said beside a chunk', () => {
  const a = chunk(0, 'x <- 1');
  const b = chunk(1, 'y <- x + 1');
  const c = chunk(2, 'print(y)');
  const state = (o: Partial<CodeChunkState>): CodeChunkState => ({ chunk: { ...c, engine: 'r' }, above: [a, b], outputAfter: null, session: null, ...o });
  const edited = { ...b, codeHash: hashText('y <- x + 2') };

  it('marks an output computed before a chunk above changed, and nothing for one from before this was kept', () => {
    expect(adviseChunk(state({ outputAfter: [step(a), step(b)] }))).toBeNull();
    expect(adviseChunk(state({ above: [a, edited], outputAfter: [step(a), step(b)] }))?.marker).toEqual({
      text: 'chunk 2 changed since',
      title: expect.stringContaining('before chunk 2 was last edited'),
    });
    expect(adviseChunk(state({ above: [a, edited] }))).toBeNull();
  });

  it('offers to run the chunks above the session lacks as they read, from the first of them down', () => {
    // No session: everything above must run.
    expect(adviseChunk(state({ session: [] }))?.runFirst).toMatchObject({ label: 'Run above', chunks: [0, 1] });
    expect(adviseChunk(state({ session: [step(a), step(b)] }))).toBeNull();
    expect(adviseChunk(state({ above: [a, edited], session: [step(a), step(b)] }))?.runFirst).toEqual({
      label: 'Rebuild above',
      title: 'Chunk 2 has changed since it ran. Run it again.',
      chunks: [1],
    });
    // The session not known here (another engine's): nothing offered.
    expect(adviseChunk(state({ above: [a, edited], session: null }))).toBeNull();
  });
});

describe('a chunk with keys (0842)', () => {
  const a = { ...chunk(0, 'library(x)', 'libs'), key: 'k1' };
  const b = { ...chunk(1, 'df <- read()'), key: 'k2' };
  const c = { ...chunk(2, 'plot(df)'), key: 'k3' };
  const state = (o: Partial<CodeChunkState>): CodeChunkState => ({
    chunk: { ...c, engine: 'r' }, above: [a, b], outputAfter: [step(a), step(b)], session: [step(a), step(b)], from: 'k2', ...o,
  });

  it('says an output up to date where it was made with its key as it is, on the state above it', () => {
    expect(adviseChunk(state({ output: { key: 'k3', from: 'k2', at: 'k2' }, state: { at: 'k3', kept: [], keeps: false } }))).toBeNull();
  });

  it('marks one that ran out of order, or after the chunks above changed in a way their steps do not show', () => {
    expect(adviseChunk(state({ output: { key: 'k3', from: 'k2', at: null } }))?.marker?.text).toBe('ran out of order');
    // Chunk 2's code is the same, but the key above it is another (a chunk deleted above, an option changed).
    expect(adviseChunk(state({ from: 'k2b', output: { key: 'k3', from: 'k2', at: 'k2' } }))?.marker?.text).toBe('chunks above changed since');
    expect(adviseChunk(state({ chunk: { ...c, key: 'k3b', engine: 'r' }, output: { key: 'k3', from: 'k2', at: 'k2' } }))?.marker?.text).toBe('options changed since');
  });

  it('says it more quietly where only it, or chunks below, had run since those above (1111)', () => {
    const d = { ...chunk(3, 'summary(df)'), key: 'k4' };
    const out = { key: 'k3', from: 'k2', at: null };
    const marker = (steps: CodeStep[]) => adviseChunk(state({ output: out, outputAfter: steps }))?.marker;
    for (const since of [[c], [c, c], [d], [c, d]]) expect(marker([step(a), step(b), ...since.map((x) => step(x))])).toMatchObject({ text: 'run again', quiet: true });
    // One above run again after it, those above in another order, or one of them in part.
    expect(marker([step(a), step(b), step(c), step(b)])?.text).toBe('ran out of order');
    expect(marker([step(b), step(a), step(c)])?.text).toBe('ran out of order');
    expect(marker([step(a), { ...step(b), complete: false }, step(c)])?.text).toBe('ran out of order');
    const run = { id: 'r', chunk: { label: null, index: 2, codeHash: c.codeHash }, state: 'done' as const, outputs: [], by: { name: 'Ada', color: '#000' }, queuedAt: '', finishedAt: null, ms: null };
    expect(standing({ last: run, stale: false }, marker([step(a), step(b), step(c)]))).toMatchObject({ is: 'fresh', title: expect.stringContaining('Run again.') });
  });

  it('rebuilds from the nearest state above that the session holds or keeps, and offers nothing where it holds the one above', () => {
    expect(adviseChunk(state({ state: { at: 'k2', kept: [], keeps: false } }))).toBeNull();
    // The session went on to chunk 3 and the data changed: from the state kept after the libraries.
    expect(adviseChunk(state({ from: 'k2b', above: [a, { ...b, key: 'k2b' }], state: { at: 'k3', kept: ['k1'], keeps: true } }))?.runFirst).toEqual({
      label: 'Rebuild above',
      title: 'Run the chunk above again, from after chunk “libs”.',
      chunks: [1],
    });
    // The state above it is kept: Run starts from it, nothing to run first.
    expect(adviseChunk(state({ state: { at: 'k3', kept: ['k1', 'k2'], keeps: true } }))).toBeNull();
    expect(startsFrom(state({ state: { at: 'k3', kept: ['k1', 'k2'], keeps: true } }))).toBe('Runs from after chunk 2.');
    // Keeping nothing, and holding what no reading makes: as the steps say (0024).
    expect(adviseChunk(state({ above: [a, { ...b, codeHash: 'h:other', key: 'k2b' }], from: 'k2b', state: { at: null, kept: [], keeps: false } }))?.runFirst?.chunks).toEqual([1]);
  });

  it('shows how its output stands, and whether the state after it is kept', () => {
    const run = { id: 'r', chunk: { label: null, index: 2, codeHash: c.codeHash }, state: 'done' as const, outputs: [], by: { name: 'Ada', color: '#000' }, queuedAt: '', finishedAt: null, ms: null };
    expect(standing({ last: null, stale: false }, undefined).is).toBe('none');
    expect(standing({ last: run, stale: false }, undefined).is).toBe('fresh');
    expect(standing({ last: run, stale: true }, undefined).is).toBe('old');
    expect(standing({ last: { ...run, state: 'failed' }, stale: false }, undefined).is).toBe('old');
    expect(standing({ last: run, stale: false }, { text: 'ran out of order', title: 'why' })).toEqual({ is: 'old', title: 'Out of date. why' });
    expect(keptHere(state({ state: { at: 'k3', kept: ['k3'], keeps: true } }))).toEqual({ kept: true, here: true });
  });
});
