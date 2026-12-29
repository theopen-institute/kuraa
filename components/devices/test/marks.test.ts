// Placing a device's highlights in a document's source (docs/decisions/0181-devices.md, step 2): the text as the
// tablet read it from the rendered PDF, found in the Markdown it was rendered from. The four passages are those
// the owner highlighted on their reMarkable, on field-note.md rendered by Kuraa's own renderer (the spike).
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readable, readableQuote } from '@kuraa-writer/feature-kit/workspace';
import type { DeviceConnections, SentItem } from '../src/contract.js';
import { placeHighlight, SentMarks } from '../src/marks.js';

const NOTE = readFileSync(new URL('./field-note.md', import.meta.url), 'utf8');

describe('placing a highlight made on a device (0181, step 2)', () => {
  it('finds each passage the owner highlighted, as the source has it, its markup and line breaks within', () => {
    const exact = (t: string) => placeHighlight(NOTE, t)?.exact;
    expect(exact('I never trusted the council')).toBe('I never trusted the council');
    expect(exact('reached the affluent streets first')).toBe('reached the affluent streets first');
    expect(exact('Her neighbour put it differently: the officials were not cruel, only overwhelmed, and the difference mattered to him. He'))
      .toBe('Her neighbour put it differently: the officials were not cruel, only *overwhelmed*, and the\ndifference mattered to him. He');
    expect(exact('described the same sequence:')).toBe('described the same sequence:');
  });

  it('names a passage as an annotation does: the quote, 32 characters either side, and where, in code points', () => {
    const p = placeHighlight(NOTE, 'I never trusted the council')!;
    const at = NOTE.indexOf('I never trusted the council');
    expect(p.prefix).toBe(NOTE.slice(at - 32, at));
    expect(p.suffix).toBe(NOTE.slice(at + p.exact.length, at + p.exact.length + 32));
    expect([p.start, p.end]).toEqual([[...NOTE.slice(0, at)].length, [...NOTE.slice(0, at)].length + p.exact.length]);
    // In code points: an emoji before it counts once.
    const q = placeHighlight(`🌊 ${NOTE.slice(NOTE.indexOf('After the flood'))}`, 'After the flood')!;
    expect([q.start, q.end]).toEqual([2, 17]);
  });

  it('reads typography as plain: curly quotes, dashes, ligatures, a word broken over a line', () => {
    expect(placeHighlight(NOTE, '“I never trusted the council,” one resident said')?.exact).toBe('"I never trusted the council,"\none resident said');
    expect(placeHighlight(NOTE, 'The eﬃcient oﬃcial response')?.exact).toBe('The\nefficient official response');
    expect(placeHighlight(NOTE, 'school — reached')?.exact).toBe('school — reached');
    expect(placeHighlight(NOTE, 'the differ- ence mattered')?.exact).toBe('the\ndifference mattered');
    expect(readableQuote('twenty- two years')).toBe('twentytwo years');
  });

  it('leaves out what is not read: the header, heading and list marks, footnote marks, a link’s address', () => {
    const md = '---\ntitle: Notes\n---\n\n# A heading\n\n- a **bold** item[^1] and [a link](https://example.org)\n\n[^1]: The note.\n';
    expect(readable(md).text).toBe('A heading a bold item and a link The note. ');
    // Its emphasis marks balanced at its ends.
    expect(placeHighlight(md, 'bold item and a link')?.exact).toBe('**bold** item[^1] and [a link');
    expect(placeHighlight(md, 'Notes')).toBeNull();
  });

  it('finds a passage approximately where the text changed a little since, and none where it is not there', () => {
    // A word changed in the document since it was sent: still found, as it is now.
    const changed = NOTE.replace('the officials were not cruel', 'the officials were never cruel');
    expect(placeHighlight(changed, 'Her neighbour put it differently: the officials were not cruel, only overwhelmed')?.exact)
      .toBe('Her neighbour put it differently: the officials were never cruel, only *overwhelmed*');
    expect(placeHighlight(NOTE, 'Nothing like this is in the field note at all')).toBeNull();
    expect(placeHighlight(NOTE, '   ')).toBeNull();
  });
});

describe('a device that does not answer (1082)', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  /** Tablets, each with one item sent of a.md with one highlight; `answer` is how each listing goes. */
  function tablets(answer: Record<string, () => Promise<void>>) {
    const asked: string[] = [];
    const item = { id: 'doc-1', version: 'v1', name: 'A', folder: [], origin: { workspace: 'ws', path: 'a.md' } } as unknown as SentItem;
    const svc = {
      devices: () => Object.keys(answer).map((id) => ({ id, label: id })),
      paired: async () => ({ account: 'ana' }),
      connection: async (id: string) => ({
        send: { sent: async () => {
          asked.push(id);
          await answer[id]!();
          return [item];
        } },
        marks: { marks: async () => [{ id: 'p1', page: 0, marks: [{ kind: 'highlight', id: 'm1', text: 'some words', colour: 'yellow' }] }] },
      }),
    } as unknown as DeviceConnections;
    const late: string[] = [];
    return { asked, late, marks: new SentMarks(() => svc, async () => 'ws', undefined, (d) => late.push(d)) };
  }
  const after = (ms: number) => () => new Promise<void>((r) => setTimeout(r, ms));
  const SOURCE = 'Here are some words.';
  /** The answer, and how long it took. */
  async function timed<T>(p: Promise<T>): Promise<{ got: T; ms: number }> {
    const from = Date.now();
    let ms = -1;
    void p.then(() => (ms = Date.now() - from), () => undefined);
    while (ms < 0) await vi.advanceTimersByTimeAsync(100);
    return { got: await p, ms };
  }

  it('is waited for five seconds in all, the others’ marks given; what it reads after is told of, and then here at once', async () => {
    const t = tablets({ slow: after(90_000), slower: after(100_000), quick: async () => undefined });
    const { got, ms } = await timed(t.marks.marksFor('a.md', SOURCE));
    expect(ms).toBeLessThanOrEqual(5_100);
    expect(got.marks.map((m) => m.device.id)).toEqual(['quick']);
    expect(got.problems).toEqual(['slow: no answer yet.', 'slower: no answer yet.']);
    expect(t.late).toEqual([]);
    await vi.advanceTimersByTimeAsync(100_000);
    expect(t.late).toEqual(['slow', 'slower']);
    // Asked again as it is told: from what is here, no device that took longer than a listing stands listed again.
    const again = await timed(t.marks.marksFor('a.md', SOURCE));
    expect(again.ms).toBeLessThanOrEqual(100);
    expect(again.got.problems).toEqual([]);
    expect(again.got.marks.map((m) => m.device.id)).toEqual(['slow', 'slower', 'quick']);
    expect(t.asked.filter((d) => d === 'slower')).toHaveLength(1);
  });

  it('gives what was last read of it while it is away, saying so, and is not told of where it fails after all', async () => {
    let go: () => Promise<void> = async () => undefined;
    const t = tablets({ tablet: () => go() });
    expect((await timed(t.marks.marksFor('a.md', SOURCE))).got.marks).toHaveLength(1);
    go = async () => {
      await after(46_000)();
      throw new Error('could not be reached.');
    };
    const { got, ms } = await timed(t.marks.marksFor('a.md', SOURCE, { fresh: true }));
    expect(ms).toBeLessThanOrEqual(5_100);
    expect(got.marks).toHaveLength(1);
    expect(got.problems).toEqual(['tablet: no answer yet.']);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(t.late).toEqual([]);
  });
});
