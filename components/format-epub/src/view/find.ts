// What is found in an open book (0460, as in a PDF: 0359): every place in its text (../places.ts) where what is looked
// for is, case aside unless asked, accents aside (`resume` finds `résumé`), and any white space as any other, so that
// words are found across a line's end.

/** A text made ready to be looked in: what is put aside left out, and where each character left is in the text. */
export interface Folded {
  text: string;
  /** For each character of `text`, and its end, where it is in the text it was made from. */
  at: number[];
}

/** What is put on a letter in the scripts that are written with and without it: accents, Hebrew's and Arabic's points. */
const MARKS = /[\u0300-\u036f\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7\u064b-\u065f\u0670]/g;
const SPACE = /\s/;

export function folded(text: string, caseSensitive: boolean): Folded {
  let out = '';
  const at: number[] = [];
  let space = false;
  for (let i = 0; i < text.length; ) {
    const ch = String.fromCodePoint(text.codePointAt(i)!);
    let plain = ch;
    if (SPACE.test(ch)) plain = space ? '' : ' ';
    else if (ch > '\x7f') plain = ch.normalize('NFD').replace(MARKS, '').normalize('NFC');
    space = SPACE.test(ch);
    if (!caseSensitive) plain = plain.toLowerCase().replace(MARKS, '');
    for (let k = 0; k < plain.length; k++) at.push(i);
    out += plain;
    i += ch.length;
  }
  at.push(text.length);
  return { text: out, at };
}

/** Where `query` is in a text folded, each place after the last, as offsets in the text it was made from. */
export function foundIn(book: Folded, query: string, caseSensitive: boolean): { from: number; to: number }[] {
  const q = folded(query.trim(), caseSensitive).text;
  const out: { from: number; to: number }[] = [];
  if (!q) return out;
  for (let i = book.text.indexOf(q); i >= 0; i = book.text.indexOf(q, i + q.length)) {
    // To the end of the character its last one is of, where that became several.
    let end = i + q.length;
    while (end < book.text.length && book.at[end] === book.at[end - 1]) end++;
    out.push({ from: book.at[i]!, to: book.at[end]! });
  }
  return out;
}
