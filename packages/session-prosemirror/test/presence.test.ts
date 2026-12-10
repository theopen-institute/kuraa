// Others drawn quietly (0436): a person says they are typing only for their own changes to the text (the session's
// tracker, told by ProseMirror's binding which are theirs: 0627), and stops saying so a moment after; monograms on one
// line stand side by side.
import { afterEach, describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { Awareness } from 'y-protocols/awareness';
import { ySyncPluginKey } from 'y-prosemirror';
import { FRAGMENT, NEUTRAL_COLOUR, peerColour } from '../../session/src/model.js';
import { trackTyping, TYPING_FIELD } from '../../session/src/presence.js';
import { marginPlaces, monogram, typedHere } from '../src/presence.js';

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
});

const room = (lingerMs: number) => {
  const doc = new Y.Doc();
  const fragment = doc.getXmlFragment(FRAGMENT);
  const awareness = new Awareness(doc);
  stops.push(trackTyping(doc, awareness, typedHere, lingerMs), () => awareness.destroy());
  const typing = () => (awareness.getLocalState() as { [TYPING_FIELD]?: boolean } | null)?.[TYPING_FIELD] === true;
  const write = (origin: unknown) => doc.transact(() => fragment.insert(fragment.length, [new Y.XmlText('a')]), origin);
  return { doc, fragment, awareness, typing, write };
};

describe('typing', () => {
  it('is said for this person’s own changes to the text, and unsaid a moment after the last', async () => {
    const r = room(40);
    expect(r.typing()).toBe(false);
    r.write(ySyncPluginKey);
    expect(r.typing()).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 25));
    r.write(ySyncPluginKey);
    await new Promise((resolve) => setTimeout(resolve, 25));
    expect(r.typing()).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(r.typing()).toBe(false);
  });

  it('counts an undo, not others’ changes, the host’s, or a change beside the text', () => {
    const r = room(1000);
    r.write('remote');
    r.doc.transact(() => r.doc.getMap('features').set('x', 1), ySyncPluginKey);
    expect(r.typing()).toBe(false);
    const undo = new Y.UndoManager(r.fragment, { trackedOrigins: new Set([ySyncPluginKey]) });
    r.write(ySyncPluginKey);
    r.awareness.setLocalStateField(TYPING_FIELD, false);
    undo.undo();
    expect(r.typing()).toBe(true);
    undo.destroy();
  });

  it('from another client is not this one’s', () => {
    const r = room(1000);
    const other = new Y.Doc();
    other.getXmlFragment(FRAGMENT).insert(0, [new Y.XmlText('b')]);
    Y.applyUpdate(r.doc, Y.encodeStateAsUpdate(other), 'provider');
    expect(r.typing()).toBe(false);
  });
});

describe('the margin', () => {
  it('puts people on one line side by side, in rows by line', () => {
    const places = marginPlaces([
      { key: 3, top: 100, bottom: 120 },
      { key: 1, top: 40, bottom: 60 },
      { key: 2, top: 102, bottom: 118 },
    ], 18);
    expect(places).toEqual([
      { key: 1, top: 41, index: 0 },
      { key: 3, top: 101, index: 0 },
      { key: 2, top: 101, index: 1 },
    ]);
  });

  it('shows a name’s first letter', () => {
    expect(monogram('alice Ng')).toBe('A');
    expect(monogram('  Émile')).toBe('É');
    expect(monogram('𝒵oë')).toBe('𝒵');
    expect(monogram('')).toBe('?');
    expect(monogram(undefined)).toBe('?');
  });
});

describe('a peer’s colour (L5, 0613)', () => {
  it('is a colour as #rgb or #rrggbb, else the neutral one: nothing a peer says reaches CSS as it was sent', () => {
    expect(peerColour('#e5484d')).toBe('#e5484d');
    expect(peerColour('#0aF')).toBe('#0aF');
    for (const bad of ['url(https://evil.example/t.png)', 'red', '#e5484d; background: url(x)', '#12345', '', undefined, null, 7, { r: 1 }]) {
      expect(peerColour(bad)).toBe(NEUTRAL_COLOUR);
    }
  });
});
