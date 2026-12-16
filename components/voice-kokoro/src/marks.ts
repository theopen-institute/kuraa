// From misaki's words to Kokoro's input, and from Kokoro's durations back to the passage (0254): each word's
// phonemes become ids (one a character of Kokoro's alphabet), the model says how many frames of 600 samples each
// id lasted, and a word is said from its first id's frame. Its place in the passage is found as written; a word the
// passage does not have as written (an address or a fraction spelled out) has no mark of its own.

/** A word as misaki gives it: its text, the space after it, its phonemes (null where it has none, a space). */
export interface G2PToken {
  text: string;
  whitespace: string;
  phonemes: string | null;
}

export interface Placed {
  from: number;
  to: number;
}

/** Samples a duration's unit stands for (the model's hop), at 24 kHz. */
export const FRAME = 600;
export const SAMPLE_RATE = 24_000;
/** Ids the model takes at once, without the two that start and end them. */
export const MAX_IDS = 508;

/** How far past the last word found the next may be: what normalizing left out between them (a URL's scheme). */
const SLACK = 16;
const ALNUM = /[\p{L}\p{N}]/u;

/** Whether `text` has `word` at `i` as a word of its own: not inside a longer one ('to' in 'tomorrow'). */
function whole(text: string, word: string, i: number): boolean {
  if (ALNUM.test(word[0]!) && i > 0 && ALNUM.test(text[i - 1]!)) return false;
  const end = i + word.length;
  if (ALNUM.test(word[word.length - 1]!) && end < text.length && ALNUM.test(text[end]!)) return false;
  return true;
}

/** Each word's place in the passage, found in order; null for one that is not there as written. */
export function placeTokens(text: string, tokens: { text: string }[]): (Placed | null)[] {
  let at = 0;
  return tokens.map((t) => {
    if (!t.text.trim()) return null;
    for (let i = text.indexOf(t.text, at); i >= 0 && i - at <= SLACK; i = text.indexOf(t.text, i + 1)) {
      if (!whole(text, t.text, i)) continue;
      at = i + t.text.length;
      return { from: i, to: at };
    }
    return null;
  });
}

/** The words, as runs of ids the model takes at once: each id with the word it is of. */
export interface IdRun {
  ids: number[];
  /** For each id, the index of its word in the tokens. */
  owner: number[];
}

const BREAKS = new Set(['.', '!', '?', ';', ':', ',', '—', '…']);

/**
 * The tokens' phonemes as ids, a space after a word followed by one, characters outside Kokoro's alphabet left out;
 * split into runs of at most `max`, each after a word that ends a clause where one fits, else after a word.
 */
export function phonemeIds(tokens: G2PToken[], vocab: Record<string, number>, max = MAX_IDS): IdRun[] {
  const runs: IdRun[] = [];
  let run: IdRun = { ids: [], owner: [] };
  /** Where `run` may be cut: after the last clause's end in it. */
  let cut = -1;
  tokens.forEach((tk, k) => {
    const said = (tk.phonemes ?? '') + (tk.whitespace ? ' ' : '');
    const ids: number[] = [];
    for (const ch of said) if (vocab[ch] !== undefined) ids.push(vocab[ch]);
    if (!ids.length) return;
    if (run.ids.length + ids.length > max && run.ids.length) {
      const at = cut > 0 ? cut : run.ids.length;
      runs.push({ ids: run.ids.slice(0, at), owner: run.owner.slice(0, at) });
      run = { ids: run.ids.slice(at), owner: run.owner.slice(at) };
      cut = -1;
    }
    // A word longer than a run alone (never in prose) is cut where it must be.
    while (ids.length > max) {
      runs.push({ ids: ids.splice(0, max), owner: new Array<number>(max).fill(k) });
    }
    for (const id of ids) {
      run.ids.push(id);
      run.owner.push(k);
    }
    if (BREAKS.has(tk.text) || BREAKS.has(tk.phonemes?.trim() ?? '')) cut = run.ids.length;
  });
  if (run.ids.length) runs.push(run);
  return runs;
}

/**
 * When each word starts, in seconds from the run's start: `durations` has one per id with the start and end pads
 * around them (as the model gives it), each a number of frames.
 */
export function wordStarts(run: IdRun, durations: ArrayLike<number>): Map<number, number> {
  const starts = new Map<number, number>();
  let frames = Math.max(1, Math.round(durations[0] ?? 0));
  run.owner.forEach((k, i) => {
    if (!starts.has(k)) starts.set(k, (frames * FRAME) / SAMPLE_RATE);
    frames += Math.max(1, Math.round(durations[i + 1] ?? 0));
  });
  return starts;
}

/** The word marks: each word found in the passage, with letters or digits, at its start. */
export function wordMarks(tokens: G2PToken[], placed: (Placed | null)[], starts: Map<number, number>): { from: number; to: number; at: number; kind: 'word' }[] {
  const marks: { from: number; to: number; at: number; kind: 'word' }[] = [];
  tokens.forEach((tk, k) => {
    const p = placed[k];
    const at = starts.get(k);
    if (!p || at === undefined || !ALNUM.test(tk.text)) return;
    // In order, as the reader asks: a word said earlier than one before it (never, but) is not marked.
    if (marks.length && at < marks[marks.length - 1]!.at) return;
    marks.push({ from: p.from, to: p.to, at, kind: 'word' });
  });
  return marks;
}

/** Float samples as 16-bit PCM. */
export function toPcm(wave: Float32Array): Int16Array {
  const out = new Int16Array(wave.length);
  for (let i = 0; i < wave.length; i++) out[i] = Math.max(-32768, Math.min(32767, Math.round(wave[i]! * 32767)));
  return out;
}
