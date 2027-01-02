// The document merge's properties, over documents changed at random (0025, 0247): what must hold whatever two people
// did to a document's paragraphs, a paragraph moved on one side and changed on the other, prose rewrapped. The seeds
// are fixed (KURAA_FUZZ_SEED changes them), so a failure is found again.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { MergeSide } from '@kuraa-writer/kernel';
import { countConflicts, pandocMarkdown } from '../src/index.js';

const RUNS = Number(process.env.KURAA_FUZZ_RUNS ?? 150);
const SEED = Number(process.env.KURAA_FUZZ_SEED ?? 247);
const ADA: MergeSide = { by: 'Ada', commit: '3f2c1e0aaaa' };
const BO: MergeSide = { by: 'Bo', commit: '9a41d7bbbbb' };
const merge = (o: string[], a: string[], b: string[], sides: [MergeSide, MergeSide] = [ADA, BO]) => pandocMarkdown.merge!(doc(o), doc(a), doc(b), sides);
const doc = (paras: readonly string[]) => (paras.length ? `${paras.join('\n\n')}\n` : '');

const word = fc.constantFrom('the', 'tide', 'was', 'out', 'at', 'noon', 'and', 'we', 'counted', 'crabs');
/** A paragraph: a few words and a full stop, and a number to tell paragraphs apart (some share one: the same text twice). */
const paragraph = fc.tuple(fc.nat(12), fc.array(word, { minLength: 2, maxLength: 8 })).map(([n, ws]) => `P${n} ${ws.join(' ')}.`);
const document = fc.array(paragraph, { minLength: 1, maxLength: 10 });

/** A paragraph's words changed: one replaced, by a word no paragraph has (so that it can be looked for). */
const reworded = (p: string, at: number, by: string) => {
  const ws = p.slice(0, -1).split(' ');
  const i = 1 + Math.floor(at * (ws.length - 1)) % Math.max(1, ws.length - 1);
  ws[Math.min(i, ws.length - 1)] = by;
  return `${ws.join(' ')}.`;
};

/** Changes to a document's paragraphs: some taken out, some put in (each new), some reworded, some typed on in. */
type Change = { kind: 'out' | 'in' | 'reword' | 'on'; at: number; n: number };
const changes = fc.array(fc.record({ kind: fc.constantFrom<Change['kind']>('out', 'in', 'reword', 'on'), at: fc.double({ min: 0, max: 1, noNaN: true }), n: fc.nat(999) }), { maxLength: 4 });
function changed(paras: readonly string[], cs: readonly Change[], who: string): string[] {
  const out = [...paras];
  for (const c of cs) {
    const i = Math.min(out.length, Math.floor(c.at * (out.length + 1)));
    if (c.kind === 'in') out.splice(i, 0, `${who} wrote this, ${c.n}.`);
    else if (c.kind === 'on' && i < out.length) out[i] += ` Then ${who}${c.n} went on.`;
    else if (i < out.length) out.splice(i, 1, ...(c.kind === 'reword' ? [reworded(out[i]!, c.at, `${who}${c.n}`)] : []));
  }
  return out;
}

describe('merging documents, whatever was done', () => {
  it('takes the one side that changed anything, and either where both changed alike', () => {
    fc.assert(fc.property(document, changes, (o, ca) => {
      const a = changed(o, ca, 'ada');
      expect(merge(o, o, a).text).toBe(doc(a));
      expect(merge(o, a, o).text).toBe(doc(a));
      expect(merge(o, a, a).text).toBe(doc(a));
    }), { numRuns: RUNS, seed: SEED });
  });

  it('is the same either way round, but for the order of a conflict’s two versions', () => {
    fc.assert(fc.property(document, changes, changes, (o, ca, cb) => {
      const a = changed(o, ca, 'ada');
      const b = changed(o, cb, 'bo');
      const one = merge(o, a, b, [ADA, BO]);
      const two = merge(o, b, a, [BO, ADA]);
      expect(two.conflicts).toBe(one.conflicts);
      if (!one.conflicts) expect(two.text).toBe(one.text);
    }), { numRuns: RUNS, seed: SEED + 1 });
  });

  it('loses no paragraph or word either side put in', () => {
    fc.assert(fc.property(document, changes, changes, (o, ca, cb) => {
      const a = changed(o, ca, 'ada');
      const b = changed(o, cb, 'bo');
      const r = merge(o, a, b);
      for (const put of [...a, ...b].join(' ').match(/\b(?:ada|bo)\d+|(?:ada|bo) wrote this, \d+\./g) ?? []) expect(r.text).toContain(put);
      expect(countConflicts(r.text)).toBe(r.conflicts);
    }), { numRuns: RUNS, seed: SEED + 2 });
  });

  it('changes a paragraph one side moved where it was moved to, once, whatever else either did', () => {
    const doc6 = fc.uniqueArray(paragraph, { minLength: 3, maxLength: 10 });
    fc.assert(fc.property(doc6, fc.nat(), fc.nat(), fc.double({ min: 0, max: 1, noNaN: true }), (o, from, to, at) => {
      const i = from % o.length;
      const moved = [...o];
      const [p] = moved.splice(i, 1);
      moved.splice(to % (moved.length + 1), 0, p!);
      if (moved.every((x, k) => x === o[k])) return;
      const edited = [...o];
      edited[i] = reworded(p!, at, 'bo1');
      const want = doc(moved.map((x) => (x === p ? edited[i]! : x)));
      expect(merge(o, moved, edited)).toEqual({ text: want, conflicts: 0 });
      expect(merge(o, edited, moved, [BO, ADA])).toEqual({ text: want, conflicts: 0 });
    }), { numRuns: RUNS, seed: SEED + 3 });
  });

  it('has once a passage both put in, whatever each then did before and after it, and is the same either way round (1161)', () => {
    const cs = fc.tuple(changes, changes);
    const distinct = fc.uniqueArray(paragraph, { minLength: 1, maxLength: 10 });
    fc.assert(fc.property(distinct, fc.nat(), cs, cs, (o, at, a, b) => {
      const k = at % (o.length + 1);
      const both = ['Both of us wrote of the herons.', 'And of the bridge, later on.'];
      const side = ([before, after]: [Change[], Change[]], who: string) => [...changed(o.slice(0, k), before, who), ...both, ...changed(o.slice(k), after, who)];
      const [x, y] = [side(a, 'Ada'), side(b, 'Bo')];
      const r = merge(o, x, y);
      for (const p of both) expect(r.text.split(p)).toHaveLength(2);
      const turned = merge(o, y, x, [BO, ADA]);
      expect(turned.conflicts).toBe(r.conflicts);
      if (!r.conflicts) expect(turned.text).toBe(r.text);
    }), { numRuns: RUNS, seed: SEED + 6 });
  });

  it('merges paragraphs rewrapped on one side with words changed on the other, to the other’s words', () => {
    const wrap = (p: string, every: number) => p.split(' ').map((w, k, all) => (k === all.length - 1 ? w : `${w}${(k + 1) % every ? ' ' : '\n'}`)).join('');
    fc.assert(fc.property(document, changes, fc.integer({ min: 1, max: 4 }), (o, cb, every) => {
      const b = changed(o, cb.filter((c) => c.kind === 'reword'), 'bo');
      const r = merge(o, o.map((p) => wrap(p, every)), b);
      expect(r.conflicts).toBe(0);
      expect(r.text.split(/\s+/).filter(Boolean)).toEqual(doc(b).split(/\s+/).filter(Boolean));
    }), { numRuns: RUNS, seed: SEED + 4 });
  });

  it('loses nothing either side typed in, beside or within a conflict, the original least of all, and is the same either way round (1160)', () => {
    type Where = 'before' | 'mine' | 'original' | 'its own' | 'after';
    const typed = fc.array(fc.record({ where: fc.constantFrom<Where>('before', 'mine', 'original', 'its own', 'after'), n: fc.nat(99) }), { maxLength: 4 });
    type Typed = { where: Where; n: number }[];
    /** A document with a conflict in it, as `who` has it once each of `ts` is typed where it says. */
    const withTyped = (who: string, ts: Typed) => {
      const at = (w: Where) => ts.filter((t) => t.where === w).map((t) => `${who} typed this, ${t.n}.`);
      const version = (name: string) => [`The council ${name} says so.`, ...(name === who ? at('mine') : [])];
      const original = `The council m${at('its own').map((t) => ` ${t}`).join('')}`;
      const block = [`::: {.version by="ada"}\n${version('ada').join('\n\n')}\n:::`, `::: {.version by="bo"}\n${version('bo').join('\n\n')}\n:::`, `::: {.original}\n${[original, ...at('original')].join('\n\n')}\n:::`].join('\n\n');
      return ['First.', ...at('before'), `:::: {.conflict}\n${block}\n::::`, ...at('after')];
    };
    fc.assert(fc.property(typed, typed, (ta, tb) => {
      const [o, a, b] = [withTyped('no one', []), withTyped('ada', ta), withTyped('bo', tb)];
      const one = merge(o, a, b, [ADA, BO]).text;
      const two = merge(o, b, a, [BO, ADA]).text;
      expect(two.split('\n').sort()).toEqual(one.split('\n').sort());
      expect(countConflicts(one)).toBe(1);
      for (const put of [...a, ...b].join('\n').match(/(?:ada|bo) typed this, \d+\./g) ?? []) expect(one).toContain(put);
      // What both began with is kept as it was, where both changed the conflict.
      const conflictOf = (d: string[]) => d.find((z) => z.startsWith(':::: '))!;
      if (conflictOf(a) !== conflictOf(o) && conflictOf(b) !== conflictOf(o) && conflictOf(a) !== conflictOf(b)) expect(one.slice(one.indexOf('{.original}'), one.indexOf('\n::::\n'))).not.toMatch(/(?:ada|bo) typed/);
    }), { numRuns: RUNS, seed: SEED + 5 });
  });
});
