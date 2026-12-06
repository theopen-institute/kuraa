// Whether code ran on the chunks above as they are now (0320: the code component's, moved from the client).
//
// A session's steps say which version of which chunk it has run, in order (CodeStep). Against the chunks above a
// given one, they answer two questions: was an output computed from the code above as it now reads (the steps before
// that run: the marker beside it), and would running the chunk now (the live session's steps: Run above, Rebuild
// above, offered beside Run).
//
// Chunks have no ids, so a step is matched to a chunk as runs are: a labelled chunk by its label; an unlabelled one
// by its position or its code. A chunk's latest step is the one that counts: it is what the session holds of it.
import type { CodeChunkKey, CodeChunkState, CodeStep } from '@kuraa-writer/feature-kit/client';
import { S } from './strings.js';

/** What is said with a chunk (chunks.ts draws it). */
export interface ChunkAdvice {
  /** A few words beside its output, saying it may be out of date (`text`), and more as its title. */
  marker?: { text: string; title: string };
  /** Offered beside Run: the chunks above to run first (`above`'s, by index, in order), the button's label and title. */
  runFirst?: { label: string; title: string; chunks: number[] };
}

export type BehindReason = 'changed' | 'not-run' | 'incomplete';

/** The first chunk above whose current code the steps do not hold, and why. */
export interface Behind<C extends CodeChunkKey = CodeChunkKey> {
  chunk: C;
  why: BehindReason;
}

const isStepOf = (c: CodeChunkKey, s: CodeStep) =>
  c.label !== null ? s.label === c.label : s.label === null && (s.index === c.index || s.codeHash === c.codeHash);

/** The latest step that ran this chunk, in any version, if any. */
export function latestStep(c: CodeChunkKey, steps: readonly CodeStep[]): CodeStep | undefined {
  for (let i = steps.length - 1; i >= 0; i--) if (isStepOf(c, steps[i]!)) return steps[i];
  return undefined;
}

/**
 * Each chunk's latest step, looked up without scanning the steps again for every
 * chunk: the last step by label, and for unlabelled steps the last by position
 * and the last by code (the later of the two is the chunk's latest).
 */
function latestSteps(steps: readonly CodeStep[]): (c: CodeChunkKey) => CodeStep | undefined {
  const byLabel = new Map<string, number>();
  const byIndex = new Map<number, number>();
  const byHash = new Map<string, number>();
  steps.forEach((s, i) => {
    if (s.label !== null) byLabel.set(s.label, i);
    else {
      byIndex.set(s.index, i);
      byHash.set(s.codeHash, i);
    }
  });
  return (c) => {
    const i = c.label !== null ? byLabel.get(c.label) ?? -1 : Math.max(byIndex.get(c.index) ?? -1, byHash.get(c.codeHash) ?? -1);
    return i < 0 ? undefined : steps[i];
  };
}

/**
 * The first of `above` (in document order) that the steps do not have as it is
 * now: never run, run in another version, or run only in part (a line, or
 * stopped by an error or an interrupt). Null if they hold every one.
 */
export function behind<C extends CodeChunkKey>(above: readonly C[], steps: readonly CodeStep[]): Behind<C> | null {
  if (!above.length) return null;
  const latest = latestSteps(steps);
  for (const chunk of above) {
    const step = latest(chunk);
    if (!step) return { chunk, why: 'not-run' };
    if (step.codeHash !== chunk.codeHash) return { chunk, why: 'changed' };
    if (!step.complete) return { chunk, why: 'incomplete' };
  }
  return null;
}

/** How a chunk is named to people: by its label, or its place. */
export const chunkName = (c: CodeChunkKey) => (c.label !== null ? S.behind.chunkLabel(c.label) : S.behind.chunkIndex(c.index + 1));

/** Why an output may be out of date, in a few words: "chunk 2 changed since". */
export function describeBehind(b: Behind): string {
  const name = chunkName(b.chunk);
  switch (b.why) {
    case 'changed':
      return S.behind.changed(name);
    case 'not-run':
      return S.behind.notRun(name);
    case 'incomplete':
      return S.behind.incomplete(name);
  }
}

/**
 * What is shown with a chunk: beside its output, the first chunk above it ran without as it now reads; beside Run,
 * the chunks above the session does not have as they now read, from the first of them down.
 */
export function adviseChunk(state: CodeChunkState): ChunkAdvice | null {
  const ranWithout = state.outputAfter && behind(state.above, state.outputAfter);
  const lacks = state.session && behind(state.above, state.session);
  if (!ranWithout && !lacks) return null;
  const advice: ChunkAdvice = {};
  if (ranWithout) advice.marker = { text: describeBehind(ranWithout), title: S.behind.markerTitle(chunkName(ranWithout.chunk), ranWithout.why) };
  if (lacks && state.session) {
    const chunks = state.above.slice(state.above.indexOf(lacks.chunk));
    const fresh = state.session.length === 0;
    advice.runFirst = {
      label: fresh ? S.behind.runAbove : S.behind.rebuildAbove,
      title: fresh ? S.behind.runAboveTitle(chunks.length) : S.behind.rebuildTitle(chunkName(lacks.chunk), lacks.why, chunks.length),
      chunks: chunks.map((c) => c.index),
    };
  }
  return advice;
}
