// What a plain code block's header says of its kind, where the kind was likely not what its writer meant (0510): a block
// shown in a language this document would run as a chunk (```r in R Markdown, shown and not run), or a language nothing
// knows that is a letter or two from one something does (```mermiad: neither drawn nor highlighted). Plain code blocks
// of any language stay as they are written: they show code, and they are what Markdown from elsewhere is full of.

/** Words a block is labelled with to say it is plain text, highlighted by nothing: known, never taken for a misspelling. */
const PLAIN = new Set(['text', 'txt', 'plain', 'plaintext', 'output', 'out', 'none', 'nohighlight', 'raw', 'log', 'verbatim', 'example', 'default']);

/**
 * The word a plain code block's info string names its language by: `r` of ```r, `python` of ```python {.numberLines},
 * in lower case. Null for none, and for an info string in braces (a chunk's header, or Pandoc's attributes), which says
 * more than a language.
 */
export function fenceWord(info: string): string | null {
  const s = info.trim();
  if (!s || s.startsWith('{')) return null;
  return /^\.?([A-Za-z0-9_+#.-]+)/.exec(s)?.[1]?.toLowerCase() ?? null;
}

/** How many letters are put in, taken out, changed, or swapped with the next, to make one word the other. */
export function distance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
    }
  }
  return d[a.length]![b.length]!;
}

/** The one name nearest the word, within `most`; null where none is, or two or more are as near. */
function nearest(word: string, names: readonly string[], most: number): string | null {
  let best: string | null = null;
  let bestD = most + 1;
  let tied = false;
  for (const n of new Set(names)) {
    const dd = distance(word, n);
    if (dd < bestD) [best, bestD, tied] = [n, dd, false];
    else if (dd === bestD && n !== best) tied = true;
  }
  return best && !tied ? best : null;
}

/**
 * The known name a block's language word was likely meant to be (```mermiad: `mermaid`): where the word is known to
 * nothing (no block drawn for it, no highlighting, not a word for plain text), the one name within a letter of it (two,
 * for a word of six letters or more), a kind of block drawn first, then a language highlighted. Null where the word is
 * known, has two letters or fewer (too many names are near a short one), or is near none, or several, alike.
 */
export function meantKind(word: string, kinds: readonly string[], languages: readonly string[]): string | null {
  const w = word.toLowerCase();
  if (w.length <= 2 || PLAIN.has(w) || kinds.includes(w) || languages.includes(w)) return null;
  const most = w.length >= 6 ? 2 : 1;
  return nearest(w, kinds, most) ?? nearest(w, languages, most);
}

/** The info string with its language word put right (```Mermiad {.wide} to ```mermaid {.wide}). */
export function withWord(info: string, word: string): string {
  return info.replace(/^(\s*\.?)[A-Za-z0-9_+#.-]+/, `$1${word}`);
}
