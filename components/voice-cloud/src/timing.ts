// From what a service says of when it said what, to word marks on the passage (0254): the one thing cloud voices
// differ in most. Each service gives one of these, and the rest is the same for all:
//
// - `chars`: a time for each character of the text sent (ElevenLabs).
// - `ranges`: words as offsets into the text sent, in UTF-16 units, UTF-8 bytes or code points (Speechify, Azure,
//   Amazon Polly's bytes).
// - `words`: words as the service heard them, with no offsets (Cartesia, Inworld): found in the text here, a word
//   it said otherwise (a number spelled out) timed between its neighbours.
// - `marks`: times at marks put before each word of the text (Google's <mark>s), by the word's index.
// - `none`: no times at all (OpenAI): each word timed by where it is in the passage, the audio's length shared out.
//
// Every word of the text is marked, in order; a mark's range is a word of the text as written (Intl.Segmenter's
// words, so any script), never a service's own spelling of it.

export type Timing =
  | { kind: 'chars'; chars: string[]; starts: number[] }
  | { kind: 'ranges'; unit: 'utf16' | 'utf8' | 'codepoint'; words: { start: number; end: number; at: number }[] }
  | { kind: 'words'; words: { text: string; at: number }[] }
  | { kind: 'marks'; marks: { word: number; at: number }[] }
  | { kind: 'none' };

export interface Mark {
  from: number;
  to: number;
  at: number;
  kind: 'word';
}

export interface TextWord {
  from: number;
  to: number;
  text: string;
}

const segmenters = new Map<string, Intl.Segmenter>();

/** The words of a text, as written: what is marked, and what a service's marks (`marks`) are put before. */
export function wordsOf(text: string, locale?: string): TextWord[] {
  const key = locale ?? '';
  let seg = segmenters.get(key);
  if (!seg) {
    try {
      seg = new Intl.Segmenter(locale, { granularity: 'word' });
    } catch {
      seg = new Intl.Segmenter(undefined, { granularity: 'word' });
    }
    segmenters.set(key, seg);
  }
  const out: TextWord[] = [];
  for (const s of seg.segment(text)) if (s.isWordLike) out.push({ from: s.index, to: s.index + s.segment.length, text: s.segment });
  return out;
}

/** Times for the words not timed, between those that are (by where they are in the text), and in order. */
function fill(words: TextWord[], times: (number | null)[], duration: number): Mark[] {
  const at = [...times];
  const known = (i: number) => at[i] !== null && at[i] !== undefined;
  for (let i = 0; i < words.length; i++) {
    if (known(i)) continue;
    let a = i - 1;
    while (a >= 0 && !known(a)) a--;
    let b = i + 1;
    while (b < words.length && !known(b)) b++;
    const t0 = a >= 0 ? at[a]! : 0;
    const t1 = b < words.length ? at[b]! : duration;
    const x0 = a >= 0 ? words[a]!.from : 0;
    const x1 = b < words.length ? words[b]!.from : Math.max(words[words.length - 1]!.to, x0 + 1);
    at[i] = t0 + ((t1 - t0) * (words[i]!.from - x0)) / Math.max(1, x1 - x0);
  }
  const marks: Mark[] = [];
  let last = 0;
  words.forEach((w, i) => {
    // Never earlier than the word before: a service's slip is not a jump back.
    last = Math.max(last, at[i]!);
    marks.push({ from: w.from, to: w.to, at: last, kind: 'word' });
  });
  return marks;
}

/** UTF-16 offsets of each UTF-8 byte offset, or of each code point, of a text: to read a service's offsets. */
function offsetsIn(text: string, unit: 'utf8' | 'codepoint'): number[] {
  const map: number[] = [];
  let i = 0;
  for (const ch of text) {
    const n = unit === 'codepoint' ? 1 : new TextEncoder().encode(ch).length;
    for (let k = 0; k < n; k++) map.push(i);
    i += ch.length;
  }
  map.push(i);
  return map;
}

const norm = (s: string) => s.normalize('NFKC').toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** The marks for a passage said, from what the service said of it: every word of `text`, in order. */
export function marksFrom(text: string, timing: Timing, duration: number, locale?: string): Mark[] {
  const words = wordsOf(text, locale);
  if (!words.length) return [];
  const times: (number | null)[] = words.map(() => null);
  switch (timing.kind) {
    case 'chars': {
      // The characters said, laid over the text sent: the same as a rule, else found in order.
      const start = new Array<number | null>(text.length).fill(null);
      let i = 0;
      timing.chars.forEach((c, k) => {
        const j = text.startsWith(c, i) ? i : text.indexOf(c, i);
        if (j < 0 || j - i > 8) return;
        start[j] = timing.starts[k] ?? null;
        i = j + c.length;
      });
      words.forEach((w, n) => {
        for (let x = w.from; x < w.to; x++) if (start[x] !== null) return void (times[n] = start[x]!);
      });
      break;
    }
    case 'ranges': {
      const map = timing.unit === 'utf16' ? null : offsetsIn(text, timing.unit);
      const to16 = (o: number) => (map ? map[Math.min(o, map.length - 1)]! : o);
      for (const r of timing.words) {
        const from = to16(r.start);
        const to = to16(r.end);
        // Each word of ours the range covers, at its start; the first of them at the range's time.
        words.forEach((w, n) => {
          if (w.from >= from && w.from < Math.max(to, from + 1) && times[n] === null) times[n] = r.at;
        });
      }
      break;
    }
    case 'words': {
      // In order: each word heard found among the next few of the text, else left to fall between.
      let next = 0;
      for (const h of timing.words) {
        const want = norm(h.text);
        if (!want) continue;
        for (let n = next; n < Math.min(words.length, next + 6); n++) {
          if (norm(words[n]!.text) === want) {
            times[n] = h.at;
            next = n + 1;
            break;
          }
        }
      }
      break;
    }
    case 'marks':
      for (const m of timing.marks) if (m.word >= 0 && m.word < words.length) times[m.word] = m.at;
      break;
    case 'none':
      break;
  }
  return fill(words, times, duration);
}
