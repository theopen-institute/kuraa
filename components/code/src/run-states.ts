// A session's state named by the chunks' keys (0842), the runner's (runner.ts, the core's until 1000 M2): each chunk's key, a hash of the
// key above it and its code and the options that change what runs, names the state a session reaches by running the
// document from the top down to it, in order, from a fresh start. The host follows which state its session holds (`at`)
// and which its engine keeps; here, whether an output is up to date, what the session will hold once the runs queued
// are done, and from where to run to reach a chunk.
import type { RunRecord } from '@kuraa-writer/page-kit';
import { CODE_FRESH_STATE } from './contract.js';

export const FRESH = CODE_FRESH_STATE;

/** Two FNV-1a hashes of 32 bits, from two offsets: 16 hex digits (run-kit's STATE_KEY), enough that two keys never meet. */
function hash64(text: string): string {
  let a = 0x811c9dc5;
  let b = 0xcbf29ce4;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x0100019d);
  }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}

/** Options that change only how a chunk's output is shown, not what runs (knitr's): left out of its key. */
const SHOWN_ONLY = /^(label|echo|results|message|warning|error|include|comment|collapse|prompt|highlight|tidy|tidy\.opts|strip\.white|size|indent|background|class\..+|attr\..+|lang|fig\..+|out\..+|dev|dev\.args|dpi|cache|cache\..+|autodep|dependson|purl)$/;

/**
 * The options of a chunk's header that change what runs, in one order: those after the engine's name and the label,
 * but for SHOWN_ONLY's. `r setup, fig.width = 6, eval=FALSE` → `eval=FALSE`.
 */
export function runOptions(header: string): string {
  const rest = header.replace(/^\s*\{?\s*[A-Za-z][\w-]*\s*,?/, '').replace(/\}\s*$/, '');
  const parts: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let part = '';
  for (const ch of rest) {
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'" || ch === '`') quote = ch;
    else if ('([{'.includes(ch)) depth++;
    else if (')]}'.includes(ch)) depth--;
    else if (ch === ',' && depth === 0) {
      parts.push(part);
      part = '';
      continue;
    }
    part += ch;
  }
  parts.push(part);
  const named = parts.map((p) => p.trim()).filter(Boolean).flatMap((p, i) => {
    const eq = p.indexOf('=');
    // The first, unnamed: its label.
    if (eq < 0) return i === 0 ? [] : [p.replace(/\s+/g, ' ')];
    const name = p.slice(0, eq).trim();
    return SHOWN_ONLY.test(name) ? [] : [`${name}=${p.slice(eq + 1).trim().replace(/\s+/g, ' ')}`];
  });
  return named.sort().join(',');
}

/** A chunk's key: the state reached by running it, in order, after the state `from` (0842). */
export const chainKey = (from: string, header: string, code: string): string => hash64(`${from}\n${runOptions(header)}\n${code}`);

/** A chunk as the runner knows it, with its key and the one above it. */
export interface Keyed {
  key: string;
  from: string;
}

/**
 * Whether a run's output is up to date (0842): it ran in full, without an error, with the chunk's key as it is now, on
 * the state above it. Null where its run has no keys (from before), so cannot say.
 */
export function upToDate(run: RunRecord, chunk: Keyed): boolean | null {
  if (!run.chunk.key || !run.chunk.from || !run.basis || !('at' in run.basis)) return null;
  return run.state === 'done' && !run.chunk.partial && run.chunk.key === chunk.key && run.basis.at === run.chunk.from;
}

/** What a session holds, and keeps: `at` null where it holds what no reading of the document makes. */
export interface SessionState {
  at: string | null;
  kept: string[];
  keeps: boolean;
}

/**
 * What a session will hold once these runs are done, in order, as the host follows it: a whole chunk run on the state
 * above it, or from it kept (or fresh, where the engine keeps states), holds its key; run on anything else, nothing
 * a reading makes. A line or a selection changes nothing. Taken to run in full: a run that fails is said when it does.
 */
export function after(state: SessionState, runs: readonly RunRecord[]): SessionState {
  let { at } = state;
  for (const r of runs) {
    if (r.chunk.partial) continue;
    const { key, from } = r.chunk;
    if (!key || !from) at = null;
    else at = at === from || (state.keeps && (from === FRESH || state.kept.includes(from))) ? key : null;
  }
  return { ...state, at };
}

/**
 * Where to start, to reach the state above the chunk at `index` of `chunks` (in order, of one engine): the place of the
 * nearest chunk above it whose state the session holds or keeps (-1: from the top, a fresh session, where it is
 * fresh or the engine goes back to that). Null where it holds none and keeps none: only starting afresh reaches it.
 */
export function startFrom(chunks: readonly Keyed[], index: number, state: SessionState): number | null {
  for (let j = index - 1; j >= -1; j--) {
    const key = j < 0 ? FRESH : chunks[j]!.key;
    if (state.at === key || (state.keeps && (j < 0 || state.kept.includes(key)))) return j;
  }
  return null;
}
