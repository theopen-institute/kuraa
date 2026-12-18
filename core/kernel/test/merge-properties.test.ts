// The merge's properties, over edits made at random (0025, 0222, 0247): what must hold of any merge Kuraa makes,
// whatever two sides did. Lines are drawn from a few, so they repeat as code's do (a brace, a blank line), which is
// where matching goes wrong if it does. The seeds are fixed (KURAA_FUZZ_SEED changes them), so a failure is found again.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { diff3, mergeLines, mergeWords, type MergeSide } from '../src/index.js';

const RUNS = Number(process.env.KURAA_FUZZ_RUNS ?? 300);
const SEED = Number(process.env.KURAA_FUZZ_SEED ?? 247);
const ADA: MergeSide = { by: 'Ada', commit: '3f2c1e0aaaa' };
const BO: MergeSide = { by: 'Bo', commit: '9a41d7bbbbb' };

/** A line, drawn from a few so that lines repeat. */
const line = fc.constantFrom('{', '}', '', 'x = 1', 'y = 2', 'return x', 'end');
const base = fc.array(line, { maxLength: 24 });

/** One edit to a list: an item taken out, one put in, or one replaced, at a place given as a fraction of its length. */
type Edit = { kind: 'out' | 'in' | 'swap'; at: number; text: string };
const edit = (text: fc.Arbitrary<string>) => fc.record({ kind: fc.constantFrom<Edit['kind']>('out', 'in', 'swap'), at: fc.double({ min: 0, max: 1, noNaN: true }), text });
function edited(xs: readonly string[], edits: readonly Edit[]): string[] {
  const out = [...xs];
  for (const e of edits) {
    const i = Math.min(out.length, Math.floor(e.at * (out.length + 1)));
    if (e.kind === 'in') out.splice(i, 0, e.text);
    else if (i < out.length) out.splice(i, 1, ...(e.kind === 'swap' ? [e.text] : []));
  }
  return out;
}
/** Lines put in by a side: each new, numbered, so that it can be looked for in the merge. */
const added = (who: string) => edit(fc.nat(999).map((n) => `${who} ${n}`));
const side = (who: string) => fc.array(fc.oneof(added(who), edit(line)), { maxLength: 6 });
const text = (lines: readonly string[]) => lines.map((l) => `${l}\n`).join('');

describe('merging lines, whatever was done', () => {
  it('takes the one side that changed anything, and either where both changed alike', () => {
    fc.assert(fc.property(base, side('ada'), (o, ea) => {
      const a = text(edited(o, ea));
      expect(mergeLines(text(o), text(o), a, [ADA, BO])).toEqual({ text: a, conflicts: 0 });
      expect(mergeLines(text(o), a, text(o), [ADA, BO])).toEqual({ text: a, conflicts: 0 });
      expect(mergeLines(text(o), a, a, [ADA, BO])).toEqual({ text: a, conflicts: 0 });
    }), { numRuns: RUNS, seed: SEED });
  });

  it('is the same either way round, but for the order of a conflict’s two versions', () => {
    fc.assert(fc.property(base, side('ada'), side('bo'), (o, ea, eb) => {
      const a = edited(o, ea);
      const b = edited(o, eb);
      const one = diff3(o, a, b);
      const two = diff3(o, b, a);
      expect(two).toEqual(one.map((c) => ('ok' in c ? c : { conflict: { base: c.conflict.base, a: c.conflict.b, b: c.conflict.a } })));
    }), { numRuns: RUNS, seed: SEED + 1 });
  });

  it('loses nothing either side put in, and keeps everything neither changed in its order', () => {
    fc.assert(fc.property(base, side('ada'), side('bo'), (o, ea, eb) => {
      const a = edited(o, ea);
      const b = edited(o, eb);
      const merged = mergeLines(text(o), text(a), text(b), [ADA, BO]).text.split('\n');
      for (const l of [...a, ...b].filter((x) => /^(ada|bo) /.test(x))) expect(merged).toContain(l);
      // Every chunk diff3 settles is in the text, in its order: what neither changed is never dropped or moved.
      let at = 0;
      for (const c of diff3(o, a, b)) {
        for (const l of 'ok' in c ? c.ok : [...c.conflict.a, ...c.conflict.base, ...c.conflict.b]) {
          at = merged.indexOf(l, at);
          expect(at).toBeGreaterThanOrEqual(0);
          at++;
        }
      }
    }), { numRuns: RUNS, seed: SEED + 2 });
  });

  it('merges changes on either side of a line both left alone, with no conflict', () => {
    const SEP = '=== kept by both ===';
    fc.assert(fc.property(base, base, side('ada'), side('bo'), (before, after, ea, eb) => {
      const o = [...before, SEP, ...after];
      const a = [...edited(before, ea), SEP, ...after];
      const b = [...before, SEP, ...edited(after, eb)];
      expect(mergeLines(text(o), text(a), text(b), [ADA, BO])).toEqual({ text: text([...edited(before, ea), SEP, ...edited(after, eb)]), conflicts: 0 });
    }), { numRuns: RUNS, seed: SEED + 3 });
  });
});

describe('merging prose word by word, whatever was done', () => {
  const word = fc.constantFrom('the', 'tide', 'was', 'out', 'at', 'noon', 'and', 'we', 'counted', 'crabs');
  const words = fc.array(word, { minLength: 1, maxLength: 30 });
  /** Prose rewrapped: some of the spaces between its words made line breaks, or two spaces. */
  const rewrapped = (ws: readonly string[], breaks: readonly number[]) =>
    ws.map((w, i) => (i === ws.length - 1 ? w : `${w}${breaks[i % breaks.length] === 0 ? '\n' : breaks[i % breaks.length] === 1 ? '  ' : ' '}`)).join('');
  const breaks = fc.array(fc.integer({ min: 0, max: 4 }), { minLength: 1, maxLength: 8 });

  it('merges prose rewrapped on one side with any change of words on the other, to the other’s words', () => {
    fc.assert(fc.property(words, breaks, fc.array(edit(word), { maxLength: 5 }), (o, br, eb) => {
      const b = edited(o, eb);
      if (!b.length) return;
      for (const [x, y] of [[rewrapped(o, br), b.join(' ')], [b.join(' '), rewrapped(o, br)]] as const) {
        const merged = mergeWords(o.join(' '), x, y, { looseSpaces: true });
        expect(merged).not.toBeNull();
        expect(merged!.split(/\s+/)).toEqual(b);
      }
    }), { numRuns: RUNS, seed: SEED + 4 });
  });

  it('takes the version that holds the other whole, with new words of its own put in, whatever both did first (0890)', () => {
    // Words that do not repeat, and the first side's change puts in words of its own (each new) or takes words out:
    // where a word is there twice, diff3's two matchings, each side's apart, can take a different one for the same
    // (0890, Later).
    const own = fc.oneof(edit(fc.nat(999).map((n) => `ada${n}`)), edit(word).map((e) => ({ ...e, kind: 'out' as const })));
    fc.assert(fc.property(fc.uniqueArray(word, { minLength: 1, maxLength: 10 }), fc.array(own, { minLength: 1, maxLength: 5 }), fc.array(fc.record({ at: fc.double({ min: 0, max: 1, noNaN: true }), n: fc.nat(999) }), { minLength: 1, maxLength: 3 }), (o, ea, puts) => {
      const x = edited(o, ea);
      if (!x.length || x.join(' ') === o.join(' ')) return;
      // The same change on both sides, one with words no version has put in among it: fewer than it has words.
      const y = [...x];
      for (const p of puts.slice(0, Math.max(1, Math.floor(x.length / 2)))) y.splice(Math.floor(p.at * (y.length + 1)), 0, `new${p.n}`);
      expect(mergeWords(o.join(' '), x.join(' '), y.join(' '))).toBe(y.join(' '));
      expect(mergeWords(o.join(' '), y.join(' '), x.join(' '))).toBe(y.join(' '));
    }), { numRuns: RUNS, seed: SEED + 6 });
  });

  it('never matches a word across a paragraph’s end', () => {
    fc.assert(fc.property(words, words, fc.array(edit(word), { maxLength: 4 }), (p, q, eb) => {
      const o = `${p.join(' ')}\n\n${q.join(' ')}`;
      const b = `${edited(p, eb).join(' ')}\n\n${q.join(' ')}`;
      // One side joined the two paragraphs: what the other changed in the first is merged with that, or clashes; the
      // second paragraph's words never take the first's place.
      const merged = mergeWords(o, `${p.join(' ')} ${q.join(' ')}`, b, { looseSpaces: true });
      if (merged !== null) expect(merged.endsWith(q.join(' '))).toBe(true);
    }), { numRuns: RUNS, seed: SEED + 5 });
  });
});
