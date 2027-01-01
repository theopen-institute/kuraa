// What the sim's people write (dev/people): plain sentences, each with a mark of its own ("ref k3v9ta"), so that a
// sentence can be followed from the keys it was typed with to every device's files, and one lost, doubled or garbled is
// told from one a person took out. And numbers from a seed, so that a run's choices can be made again.

export type Rng = () => number;

/** mulberry32: small, and the same numbers for the same seed on every computer. */
export function rngOf(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const pick = <T>(r: Rng, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
export const between = (r: Rng, lo: number, hi: number) => lo + r() * (hi - lo);

const WHO = ['The harbour master', 'My grandmother', 'Nobody in the village', 'The second interview', 'Our survey', 'The old ferry', 'A letter from March', 'The council', 'The lighthouse log', 'Everyone we asked'];
const DID = ['remembered the winter differently', 'kept a list of the boats', 'said the water came at night', 'left the north wall out', 'agreed about the date', 'counted fewer herons each year', 'would not speak about the bridge', 'was rebuilt after the storm', 'mentions the same two names', 'measured the tide by hand'];
const AND = ['which changes the second chapter', 'and I should check it', 'though the map says otherwise', 'as Ben suspected', 'before the road was made', 'so the figure needs a note', 'and that is where the story turns', 'if the dates are right'];
const TITLES = ['Harbour', 'Tide tables', 'Interview', 'The north wall', 'Budget', 'Field day', 'Chapter', 'Outline', 'Methods', 'Letters', 'Ferry log', 'Open questions'];

// None that hex is written with, but its digits, and a letter first: a mark of six can stand in someone's key else.
const FIRST = 'ghjkmnpqrstvwxz';
const LETTERS = `${FIRST}23456789`;
/** Marks as they stand in a text. */
export const MARKS = /\bref ([b-df-hj-kmnp-tv-xz2-9]{6})\b/g;
export const marksIn = (text: string): string[] => [...text.matchAll(MARKS)].map((m) => m[1]!);

export function mark(r: Rng): string {
  let m = FIRST[Math.floor(r() * FIRST.length)]!;
  for (let i = 1; i < 6; i++) m += LETTERS[Math.floor(r() * LETTERS.length)];
  return m;
}
export const sentence = (r: Rng, m: string) => `${pick(r, WHO)} ${pick(r, DID)}, ${pick(r, AND)} (ref ${m}).`;
export const title = (r: Rng) => `${pick(r, TITLES)} ${Math.floor(r() * 900 + 100)}`;
/** A word that is in what they write, to search for. */
export const wordFor = (r: Rng) => pick(r, ['herons', 'council', 'lighthouse', 'bridge', 'ferry', 'tide', 'winter']);
