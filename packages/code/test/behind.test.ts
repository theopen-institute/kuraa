// Out-of-date outputs and Rebuild above (0320, behind.ts): whether code ran on the chunks above as they now read,
// from what a session has run, and what is said of it beside a chunk.
import { describe, expect, it } from 'vitest';
import type { CodeChunkKey, CodeChunkState, CodeStep } from '@kuraa-writer/feature-kit/client';
import { adviseChunk, behind, describeBehind, latestStep } from '../src/behind.js';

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
      title: 'Chunk 2 has changed since it ran in this session: run it again, so this chunk sees the code above as it now reads.',
      chunks: [1],
    });
    // The session not known here (another engine's): nothing offered.
    expect(adviseChunk(state({ above: [a, edited], session: null }))).toBeNull();
  });
});
