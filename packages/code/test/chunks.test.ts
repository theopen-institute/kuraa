// A chunk's run controls and output (0322, chunks.ts): what is said of a run beside its output.
import { describe, expect, it } from 'vitest';
import type { CodeRun } from '@kuraa-writer/feature-kit/client';
import { describeRun } from '../src/chunks.js';

describe('a run, as said beside its output', () => {
  const run: CodeRun = {
    id: 'r', chunk: { label: 'setup', index: 0, codeHash: 'h', partial: false }, state: 'done', outputs: [],
    by: { name: 'Bo', color: '#33d' }, device: 'bo-laptop', queuedAt: '2026-11-20T10:00:00.000Z', finishedAt: '2026-11-20T10:00:00.000Z', ms: 1200,
  };

  it('says which device a run came from, and its day when not today', () => {
    expect(describeRun(run, new Date('2026-11-22T12:00:00.000Z'))).toMatch(/^Bo · on bo-laptop · .*20.* · 1\.2 s$/);
    expect(describeRun({ ...run, device: undefined }, new Date(run.finishedAt!))).not.toContain(' on ');
  });

  it('says a run of part of a chunk was one', () => {
    expect(describeRun({ ...run, device: undefined, ms: 40, chunk: { ...run.chunk, partial: true } }, new Date(run.finishedAt!))).toMatch(/^Ran part · Bo · .* · 40 ms$/);
  });
});
