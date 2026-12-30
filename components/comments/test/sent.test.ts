// Documents' comments as they are sent out with them, read on the host (0999: a book's, in its Word render).
import { describe, expect, it } from 'vitest';
import { threadsOf } from '../src/sent.js';

const ADA = 'a'.repeat(8);
const BO = 'b'.repeat(8);
const quote = (exact: string, start: number) => ({ source: '../a.md', selector: [{ type: 'TextQuoteSelector', exact, prefix: 'The ', suffix: '.' }, { type: 'TextPositionSelector', start, end: start + exact.length }] });

describe('a document’s comments as they are sent', () => {
  it('each comment or highlight in the order of its words, with its replies; by whose file it is in, by the name the workspace knows', () => {
    const items = [
      { owner: BO, item: { id: 'urn:uuid:2', motivation: 'commenting', created: '2026-01-02', creator: { name: 'Ada' }, body: { value: 'Second.' }, target: quote('tide', 20) } },
      { owner: ADA, item: { id: 'urn:uuid:1', motivation: 'commenting', created: '2026-01-01', creator: { name: 'Ada' }, body: { value: 'First.' }, target: quote('sea', 4) } },
      { owner: ADA, item: { id: 'urn:uuid:3', motivation: 'replying', created: '2026-01-03', creator: { name: 'Ada' }, body: { value: 'Yes.' }, target: 'urn:uuid:2' } },
      { owner: ADA, item: { id: 'urn:uuid:4', motivation: 'highlighting', created: '2026-01-04', target: quote('dawn', 30) } },
      { owner: BO, item: { id: 'urn:uuid:5', motivation: 'commenting', created: '2026-01-05', creator: { name: 'Bo' }, body: { value: 'Overall.' }, target: '../a.md' } },
      // Resolved: said to be.
      { owner: ADA, item: { id: 'urn:uuid:7', motivation: 'commenting', created: '2026-01-07', body: { value: 'Done.' }, target: quote('dusk', 40) } },
      { owner: BO, item: { id: 'urn:uuid:8', motivation: 'moderating', created: '2026-01-08', body: { value: 'resolved' }, target: 'urn:uuid:7' } },
      { owner: BO, item: { id: 'urn:uuid:6', motivation: 'classifying', created: '2026-01-06', target: quote('sea', 4) } },
    ];
    expect(threadsOf(items as never, { [ADA]: 'Ada Lovelace', [BO]: 'Bo' })).toEqual([
      { quote: null, by: 'Bo', text: 'Overall.', date: '2026-01-05', replies: [] },
      { quote: { exact: 'sea', prefix: 'The ', suffix: '.' }, by: 'Ada Lovelace', text: 'First.', date: '2026-01-01', replies: [] },
      // In Bo's own file: Bo's, whatever name is written in it.
      { quote: { exact: 'tide', prefix: 'The ', suffix: '.' }, by: 'Bo', text: 'Second.', date: '2026-01-02', replies: [{ by: 'Ada Lovelace', text: 'Yes.', date: '2026-01-03' }] },
      { quote: { exact: 'dawn', prefix: 'The ', suffix: '.' }, by: 'Ada Lovelace', text: 'Highlighted', highlightOnly: true, date: '2026-01-04', replies: [] },
      { quote: { exact: 'dusk', prefix: 'The ', suffix: '.' }, by: 'Ada Lovelace', text: 'Done.', date: '2026-01-07', resolved: true, replies: [] },
    ]);
    // Only Ada's (1118): Bo's comments left out, with her reply to one; what Bo resolved still is.
    expect(threadsOf(items as never, { [ADA]: 'Ada Lovelace', [BO]: 'Bo' }, ADA).map((c) => [c.text, c.resolved ?? false])).toEqual([['First.', false], ['Highlighted', false], ['Done.', true]]);
  });
});
