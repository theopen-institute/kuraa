// A room replaced under a client (another device's room taken in its place):
// edits the host had not yet acknowledged are carried into the new room, once.
import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { Transform } from 'prosemirror-transform';
import type { Node as PMNode } from 'prosemirror-model';
import { pandocMarkdown as md } from '../../../components/format-pandoc/src/index.js';
import { carryOver } from '../../client/src/carry.js';
import { trackAcknowledged, unsentSince } from '../../session/src/acked.js';
import { readDocument, updateDocument } from '../src/index.js';
import { decodeDoc, encodeDoc, patchState } from '../src/server.js';

/** A document made the room's as a client's edit (the binding's `apply`). */
const applyDocument = (ydoc: Y.Doc, doc: PMNode) => ydoc.transact(() => updateDocument(ydoc, doc));
const asDocs = (ydoc: Y.Doc) => readDocument(ydoc, md.schema);

const NOTES = '# Day one\n\nThe tide was out.\n\nWe counted crabs.\n\n# Day two\n\nIt rained.\n';
const SIDES: [{ by: string }, { by: string }] = [{ by: 'Bo' }, { by: 'Another device' }];

function insertAt(doc: PMNode, anchor: string, text: string): PMNode {
  let pos = -1;
  doc.descendants((n, p) => {
    if (pos < 0 && n.isTextblock && n.textContent.includes(anchor)) pos = p + 1 + n.textContent.indexOf(anchor);
    return pos < 0;
  });
  return new Transform(doc).insert(pos, md.schema.text(text)).doc;
}

const read = (ydoc: Y.Doc) => decodeDoc(Y.encodeStateAsUpdate(ydoc), md.schema);

describe('edits the host had not acknowledged when their room was replaced', () => {
  it('are known from the room as the host last had all of them, and carried into the new room once', () => {
    // Bo's client, in the old room: one edit the host has, one it has not.
    const old = new Y.Doc();
    Y.applyUpdate(old, encodeDoc(md.parse(NOTES).doc));
    let unsynced = 0;
    const acked = trackAcknowledged(old, () => unsynced);
    expect(acked.unsent(asDocs)).toBeNull();
    applyDocument(old, insertAt(read(old), 'The tide', 'Bo1: '));
    unsynced = 1;
    unsynced = 0; // the host has it
    applyDocument(old, insertAt(read(old), 'We counted', 'Bo2: '));
    unsynced = 1; // on its way when the room was replaced
    const carry = acked.unsent(asDocs)!;
    expect(md.serialize(carry.base)).toContain('Bo1: The tide');
    expect(md.serialize(carry.base)).not.toContain('Bo2');
    expect(md.serialize(carry.ours)).toContain('Bo2: We counted');

    // The new room: another session's, which the host merged Bo1 into, with an edit of its own.
    const next = new Y.Doc();
    const theirs = NOTES.replace('The tide', 'Bo1: The tide').replace('It rained', 'Ada: It rained');
    Y.applyUpdate(next, patchState(encodeDoc(md.parse(NOTES.replace('It rained', 'Ada: It rained')).doc), md.parse(theirs).doc));
    const doc = carryOver(md, carry.base, carry.ours, read(next), SIDES);
    expect(doc).not.toBeNull();
    applyDocument(next, doc!);
    expect(md.serialize(read(next))).toBe(NOTES.replace('The tide', 'Bo1: The tide').replace('We counted', 'Bo2: We counted').replace('It rained', 'Ada: It rained'));
    acked.stop();
  });

  /** Bo's client in a room with others, whose edits come from the host; what is kept of it for a page to come. */
  const START = encodeDoc(md.parse(NOTES).doc);
  function together(earlier?: Promise<Uint8Array | null>, from = START) {
    const host = new Y.Doc();
    Y.applyUpdate(host, START);
    const bo = new Y.Doc();
    Y.applyUpdate(bo, from, 'cache');
    const kept: Uint8Array[] = [];
    let unsynced = 0;
    const acked = trackAcknowledged(bo, () => unsynced, { keep: (s) => void kept.push(s), cache: () => 'cache', ...(earlier ? { earlier } : {}) });
    return {
      bo, kept, acked,
      ada: (anchor: string, text: string) => {
        applyDocument(host, insertAt(read(host), anchor, text));
        Y.applyUpdate(bo, Y.encodeStateAsUpdate(host, Y.encodeStateVector(bo)), 'host');
      },
      types: (anchor: string, text: string) => {
        applyDocument(bo, insertAt(read(bo), anchor, text));
        unsynced++;
      },
      left: () => {
        const { base, ours } = unsentSince(kept.at(-1)!, bo, asDocs);
        return { base: md.serialize(base), ours: md.serialize(ours) };
      },
    };
  }

  it('are none where someone only clicked in the document, whatever others type after (1138)', () => {
    const { bo, kept, acked, ada } = together();
    // As the editor's binding does at each click and each move of the cursor: a transaction with nothing in it.
    bo.transact(() => updateDocument(bo, read(bo)));
    ada('It rained', 'Ada: ');
    expect(kept).toEqual([]);
    expect(acked.unsent(asDocs)).toBeNull();
    acked.stop();
  });

  it('are what was typed here alone, not what others typed while it was on its way (1138)', () => {
    const { acked, ada, types, left } = together();
    types('We counted', 'Bo: ');
    ada('It rained', 'Ada, half a wo');
    for (const { base, ours } of [left(), { base: md.serialize(acked.unsent(asDocs)!.base), ours: md.serialize(acked.unsent(asDocs)!.ours) }]) {
      expect(base).toBe(NOTES.replace('It rained', 'Ada, half a woIt rained'));
      expect(ours).toBe(base.replace('We counted', 'Bo: We counted'));
    }
    acked.stop();
  });

  it('of an earlier page are gone on from, with what others typed before and since (1138)', async () => {
    const first = together();
    first.types('We counted', 'Bo: ');
    first.acked.stop();
    // The page opened again, in the same room: what it kept is read a moment after others' edits come.
    let said!: (was: Uint8Array) => void;
    const again = together(new Promise((r) => (said = r)), Y.encodeStateAsUpdate(first.bo));
    again.ada('It rained', 'Ada: ');
    said(first.kept.at(-1)!);
    await new Promise((r) => setTimeout(r, 0));
    again.types('The tide', 'Bo again: ');
    const { base, ours } = again.left();
    expect(base).toBe(NOTES.replace('It rained', 'Ada: It rained'));
    expect(ours).toBe(base.replace('We counted', 'Bo: We counted').replace('The tide', 'Bo again: The tide'));
    // The host has them all: the next edit begins from the room as it is then.
    again.acked.arrived();
    again.types('Day two', 'Then: ');
    expect(again.left().base).toBe(ours);
    again.acked.stop();
  });

  it('carry nothing when the new room holds them all', () => {
    const base = md.parse(NOTES).doc;
    const ours = insertAt(base, 'The tide', 'Bo: ');
    expect(carryOver(md, base, ours, insertAt(insertAt(base, 'The tide', 'Bo: '), 'It rained', 'Ada: '), SIDES)).toBeNull();
    expect(carryOver(md, base, base, insertAt(base, 'It rained', 'Ada: '), SIDES)).toBeNull();
  });
});
