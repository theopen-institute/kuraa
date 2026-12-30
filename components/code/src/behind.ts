// Whether code ran on the chunks above as they are now (0320: the code component's, moved from the client).
//
// Since 0842 each chunk has a key naming the state a session reaches by running the document down to it, in order, and
// the session says which state it holds and which its engine keeps: an output is up to date when it was made with its
// chunk's key as it is now, on the state above it; what to run first starts at the nearest state above the session
// holds or keeps. Without keys (an older host, an output from before), as below.
//
// A session's steps say which version of which chunk it has run, in order (CodeStep). Against the chunks above a
// given one, they answer two questions: was an output computed from the code above as it now reads (the steps before
// that run: the marker beside it), and would running the chunk now (the live session's steps: Run above, Rebuild
// above, offered beside Run).
//
// Chunks have no ids, so a step is matched to a chunk as runs are: a labelled chunk by its label; an unlabelled one
// by its position or its code. A chunk's latest step is the one that counts: it is what the session holds of it.
import { CODE_FRESH_STATE, type CodeChunkKey, type CodeChunkRun, type CodeChunkState, type CodeStep } from './contract.js';
import { S } from './strings.js';

/** What is said with a chunk (chunks.ts draws it). */
export interface ChunkAdvice {
  /**
   * A few words beside its output, saying it may be out of date (`text`), and more as its title. `quiet`: it stands as up
   * to date, with the words beside it (run again: 1111).
   */
  marker?: { text: string; title: string; quiet?: true };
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

/** What a session holds and keeps, by key (0842): where the chunks below may start from. */
type SessionState = NonNullable<CodeChunkState['state']>;

/**
 * Where to start, to reach the state above a chunk whose chunks above are `above` (0842): the place among them of the
 * nearest whose state the session holds or keeps (-1: from the top, a fresh session, where it is fresh or the engine
 * goes back to that). Null where it holds none and keeps none, or a chunk above has no key.
 */
export function startFrom(above: readonly CodeChunkKey[], state: SessionState): number | null {
  for (let j = above.length - 1; j >= -1; j--) {
    const key = j < 0 ? CODE_FRESH_STATE : above[j]!.key;
    if (key === undefined) return null;
    if (state.at === key || (state.keeps && (j < 0 || state.kept.includes(key)))) return j;
  }
  return null;
}

/**
 * Whether an output was made with nothing out of place but the chunk itself, or ones below it, run since those above
 * (1111: a plot edited and run again, where the state above it was not kept): its session had run the chunks above, each
 * as it now reads, whole and in order, then only chunks from this one down.
 */
function ranAgain(state: CodeChunkState): boolean {
  const { above, chunk, outputAfter: steps } = state;
  if (!steps || steps.length <= above.length) return false;
  return above.every((c, i) => isStepOf(c, steps[i]!) && steps[i]!.codeHash === c.codeHash && steps[i]!.complete)
    && steps.slice(above.length).every((s) => s.index >= chunk.index && !above.some((c) => isStepOf(c, s)));
}

/**
 * Why an output made with keys (0842) is not up to date, in a few words and a title; null where it is (its own code
 * changed is the core's to say: `stale`). First of: a chunk above changed (0024's words, from its steps); the chunks
 * above changed otherwise (one deleted, an option); its own options changed; it ran out of order.
 */
function keyedMarker(state: CodeChunkState, out: NonNullable<CodeChunkState['output']>): ChunkAdvice['marker'] | null {
  if (out.from !== state.from) {
    const b = state.outputAfter && behind(state.above, state.outputAfter);
    if (b) return { text: describeBehind(b), title: S.behind.markerTitle(chunkName(b.chunk), b.why) };
    return { text: S.behind.aboveChanged, title: S.behind.aboveChangedTitle };
  }
  if (state.chunk.key !== undefined && out.key !== state.chunk.key) return { text: S.behind.optionsChanged, title: S.behind.optionsChangedTitle };
  if (out.at !== out.from) return ranAgain(state) ? { text: S.behind.ranAgain, title: S.behind.ranAgainTitle, quiet: true } : { text: S.behind.outOfOrder, title: S.behind.outOfOrderTitle };
  return null;
}

/**
 * What is shown with a chunk: beside its output, why it may not match the code above; beside Run, the chunks above to
 * run first. Where the chunks have keys and the session says what it holds (0842), from those: what to run starts at
 * the nearest state above that the session holds or keeps. Else as 0024 had it, from the steps the session ran.
 */
export function adviseChunk(state: CodeChunkState): ChunkAdvice | null {
  let marker: ChunkAdvice['marker'] | null;
  if (state.output && state.from !== undefined) marker = keyedMarker(state, state.output);
  else {
    const ranWithout = state.outputAfter && behind(state.above, state.outputAfter);
    marker = ranWithout ? { text: describeBehind(ranWithout), title: S.behind.markerTitle(chunkName(ranWithout.chunk), ranWithout.why) } : null;
  }
  const keyed = state.state && state.from !== undefined ? startFrom(state.above, state.state) : null;
  const runFirst = keyed !== null ? keyedRunFirst(state, keyed) : stepsRunFirst(state);
  if (!marker && !runFirst) return null;
  return { ...(marker ? { marker } : {}), ...(runFirst ? { runFirst } : {}) };
}

/** The chunks above to run first, from the `j`th's state (0842); none where the session holds the state above. */
function keyedRunFirst(state: CodeChunkState, j: number): ChunkAdvice['runFirst'] | null {
  const now = state.state!;
  if (now.at === state.from || j === state.above.length - 1) return null;
  const chunks = state.above.slice(j + 1);
  const fresh = j < 0 && now.at === CODE_FRESH_STATE && (state.session?.length ?? 0) === 0;
  const after = j < 0 ? null : state.above[j]!;
  return {
    label: fresh ? S.behind.runAbove : S.behind.rebuildAbove,
    title: fresh ? S.behind.runAboveTitle(chunks.length) : S.behind.rebuildFromTitle(chunks.length, after && chunkName(after), !!after && now.at !== after.key),
    chunks: chunks.map((c) => c.index),
  };
}

/** The chunks above the session lacks as they read, from the first of them down (0024: from its steps). */
function stepsRunFirst(state: CodeChunkState): ChunkAdvice['runFirst'] | null {
  const lacks = state.session && behind(state.above, state.session);
  if (!lacks || !state.session) return null;
  const chunks = state.above.slice(state.above.indexOf(lacks.chunk));
  const fresh = state.session.length === 0;
  return {
    label: fresh ? S.behind.runAbove : S.behind.rebuildAbove,
    title: fresh ? S.behind.runAboveTitle(chunks.length) : S.behind.rebuildTitle(chunkName(lacks.chunk), lacks.why, chunks.length),
    chunks: chunks.map((c) => c.index),
  };
}

/**
 * Where a run of the chunk starts, where not on the state its session holds (0842): from the state kept after the
 * chunk above it, or a fresh session. Null where it runs on what the session holds, or that is not known.
 */
export function startsFrom(state: CodeChunkState): string | null {
  const now = state.state;
  if (!now?.keeps || state.from === undefined || now.at === state.from) return null;
  const above = state.above.at(-1);
  if (!above) return S.behind.startsFresh;
  return now.kept.includes(state.from) ? S.behind.startsKept(chunkName(above)) : null;
}

/** How a chunk's output stands (0842), as its header shows it: up to date, out of date (and why), or not run. */
export interface Standing {
  is: 'fresh' | 'old' | 'none';
  title: string;
}

export function standing(run: Pick<CodeChunkRun, 'last' | 'stale'>, marker: ChunkAdvice['marker'] | undefined): Standing {
  const { last, stale } = run;
  if (!last) return { is: 'none', title: S.standing.none };
  if (stale) return { is: 'old', title: S.standing.old(S.run.codeChangedTitle) };
  if (last.chunk.partial) return { is: 'old', title: S.standing.old(S.standing.partial) };
  if (last.state !== 'done') return { is: 'old', title: S.standing.old(S.standing.failed) };
  if (marker?.quiet) return { is: 'fresh', title: S.standing.again(marker.title) };
  if (marker) return { is: 'old', title: S.standing.old(marker.title) };
  return { is: 'fresh', title: S.standing.fresh };
}

/** Whether the state after the chunk is kept, and whether its session is there now (0842). */
export function keptHere(state: CodeChunkState): { kept: boolean; here: boolean } {
  const key = state.chunk.key;
  const now = state.state;
  return { kept: !!key && !!now?.kept.includes(key), here: !!key && now?.at === key };
}
