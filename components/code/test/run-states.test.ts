// A session's state named by the chunks' keys (0842, run-states.ts): what a key covers, whether an output is up to
// date, what a session will hold once its runs are done, and from where to run to reach a chunk.
import { describe, expect, it } from 'vitest';
import type { RunRecord } from '@kuraa-writer/page-kit';
import { after, chainKey, FRESH, runOptions, startFrom, upToDate } from '../src/run-states.js';

const record = (chunk: Partial<RunRecord['chunk']>, at: string | null, state: RunRecord['state'] = 'done'): RunRecord => ({
  id: 'r', path: 'a.Rmd', chunk: { label: null, index: 0, codeHash: 'h', ...chunk }, state, outputs: [],
  by: { name: 'Ada', color: '#000' }, queuedAt: '', finishedAt: null, ms: null, basis: { session: 's', steps: [], at },
});

describe('a chunk’s key', () => {
  it('covers the options that change what runs, not those that change how it is shown, nor its label', () => {
    expect(runOptions('r setup, fig.width = 6, eval=FALSE, echo = FALSE')).toBe('eval=FALSE');
    expect(runOptions('r, eval = c(1, 2),   ref.label = "a"')).toBe('eval=c(1, 2),ref.label="a"');
    expect(runOptions('{r}')).toBe('');
    const code = 'x <- 1';
    expect(chainKey(FRESH, 'r setup', code)).toBe(chainKey(FRESH, 'r, fig.height=3', code));
    expect(chainKey(FRESH, 'r', code)).not.toBe(chainKey(FRESH, 'r, eval = FALSE', code));
    expect(chainKey(FRESH, 'r', code)).toMatch(/^[0-9a-f]{16}$/);
  });

  it('changes with the key above it, so a change above reaches every chunk below', () => {
    const a = chainKey(FRESH, 'r', 'x <- 1');
    const b = chainKey(a, 'r', 'y <- x');
    const a2 = chainKey(FRESH, 'r', 'x <- 2');
    expect(chainKey(a2, 'r', 'y <- x')).not.toBe(b);
  });
});

describe('an output', () => {
  const chunk = { key: 'k2', from: 'k1' };
  it('is up to date made in full with its key as it is, on the state above it', () => {
    expect(upToDate(record({ key: 'k2', from: 'k1' }, 'k1'), chunk)).toBe(true);
  });
  it('is not where its chunk or one above changed, it ran out of order, failed, or ran in part', () => {
    expect(upToDate(record({ key: 'old', from: 'k1' }, 'k1'), chunk)).toBe(false);
    expect(upToDate(record({ key: 'k2', from: 'k1' }, null), chunk)).toBe(false);
    expect(upToDate(record({ key: 'k2', from: 'k1' }, 'k1', 'failed'), chunk)).toBe(false);
    expect(upToDate(record({ key: 'k2', from: 'k1', partial: true }, 'k1'), chunk)).toBe(false);
  });
  it('from before keys cannot say', () => {
    expect(upToDate(record({}, 'k1'), chunk)).toBeNull();
  });
});

describe('a session', () => {
  const runs = (...chunks: Partial<RunRecord['chunk']>[]) => chunks.map((c) => record(c, null, 'queued'));
  it('will hold the last chunk queued that runs on the state above it, or from it kept', () => {
    expect(after({ at: 'k1', kept: [], keeps: false }, runs({ key: 'k2', from: 'k1' }, { key: 'k3', from: 'k2' })).at).toBe('k3');
    expect(after({ at: 'k3', kept: ['k1'], keeps: true }, runs({ key: 'k2', from: 'k1' })).at).toBe('k2');
    expect(after({ at: 'k3', kept: [], keeps: false }, runs({ key: 'k2', from: 'k1' })).at).toBeNull();
    expect(after({ at: 'k1', kept: [], keeps: false }, runs({ partial: true })).at).toBe('k1');
  });

  it('starts a chunk from the nearest state above it that it holds or keeps', () => {
    const chunks = [{ key: 'k1', from: FRESH }, { key: 'k2', from: 'k1' }, { key: 'k3', from: 'k2' }, { key: 'k4', from: 'k3' }];
    expect(startFrom(chunks, 3, { at: 'k3', kept: [], keeps: false })).toBe(2);
    expect(startFrom(chunks, 3, { at: null, kept: ['k1'], keeps: true })).toBe(0);
    expect(startFrom(chunks, 3, { at: null, kept: [], keeps: true })).toBe(-1);
    expect(startFrom(chunks, 3, { at: FRESH, kept: [], keeps: false })).toBe(-1);
    expect(startFrom(chunks, 3, { at: null, kept: ['k1'], keeps: false })).toBeNull();
  });
});
