// The session names no text engine (0627): a room's document is whatever its engine's binding makes under FRAGMENT,
// and what the session tells of it (that a room holds one, that a change touched it) holds for any kind.
import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { FEATURE_ID_PATTERN } from '@kuraa-writer/kernel/points';
import { hasDocument } from '../src/content.js';
import { FEATURE_ID_PATTERN as SESSION_FEATURE_ID, updateIn, whatChanged } from '../src/features.js';
import { FRAGMENT } from '../src/model.js';

const PERSON = 'a'.repeat(64);

/** A change made on a copy of a room's state, as another device would send it. */
const changeOf = (ydoc: Y.Doc, fn: (copy: Y.Doc) => void) => {
  const copy = new Y.Doc();
  Y.applyUpdate(copy, Y.encodeStateAsUpdate(ydoc));
  const sv = Y.encodeStateVector(copy);
  fn(copy);
  return Y.encodeStateAsUpdate(copy, sv);
};

describe('a room’s document, whatever its engine', () => {
  it('is there once its root type holds anything, as a text or as XML, even before anyone names its kind', () => {
    const text = new Y.Doc();
    expect(hasDocument(text)).toBe(false);
    text.getText(FRAGMENT).insert(0, 'Notes');
    expect(hasDocument(text)).toBe(true);

    // Arrived from elsewhere (the cache, the host) before the binding asked for its fragment: a type of no kind yet.
    const made = new Y.Doc();
    made.getXmlFragment(FRAGMENT).insert(0, [new Y.XmlElement('paragraph')]);
    const arrived = new Y.Doc();
    Y.applyUpdate(arrived, Y.encodeStateAsUpdate(made));
    expect(hasDocument(arrived)).toBe(true);
    expect(arrived.getXmlFragment(FRAGMENT).length).toBe(1);
  });

  it('is what a change touched, deep in it or at its top, apart from what features keep', () => {
    const xml = new Y.Doc();
    const para = new Y.XmlElement('paragraph');
    xml.getXmlFragment(FRAGMENT).insert(0, [para]);
    para.insert(0, [new Y.XmlText('Notes')]);
    expect(whatChanged(xml, changeOf(xml, (c) => ((c.getXmlFragment(FRAGMENT).get(0) as Y.XmlElement).get(0) as Y.XmlText).insert(0, 'My ')))).toEqual({ doc: true, people: new Set(), other: false });

    const text = new Y.Doc();
    text.getText(FRAGMENT).insert(0, 'Notes');
    expect(whatChanged(text, changeOf(text, (c) => c.getText(FRAGMENT).insert(0, 'My ')))).toEqual({ doc: true, people: new Set(), other: false });
    expect(whatChanged(text, changeOf(text, (c) => updateIn(c, 'marks', PERSON, { set: { m: 1 } })))).toEqual({ doc: false, people: new Set([PERSON]), other: false });
    expect(whatChanged(text, changeOf(text, (c) => c.getMap('elsewhere').set('x', 1)))).toEqual({ doc: false, people: new Set(), other: true });
  });
});

describe('a feature’s id', () => {
  it('is the kernel’s pattern, written again as the session imports no package of Kuraa’s (1000 K10)', () => {
    expect(SESSION_FEATURE_ID).toBe(FEATURE_ID_PATTERN);
  });
});
