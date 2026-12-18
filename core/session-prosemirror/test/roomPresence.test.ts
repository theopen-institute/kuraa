// The room's presence as an editor has it (0881): a field this page tells, what every page says of it, and a word
// when any changes, on y-protocols' awareness, as cursors and typing are told.
import { afterEach, describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { applyAwarenessUpdate, Awareness, encodeAwarenessUpdate } from 'y-protocols/awareness';
import { roomPresence } from '../src/client.js';

const made: Awareness[] = [];
afterEach(() => {
  for (const a of made.splice(0)) a.destroy();
});
const awareness = () => {
  const a = new Awareness(new Y.Doc());
  made.push(a);
  return a;
};

describe('a room’s presence (0881)', () => {
  it('tells a field for this page, in place of what it said, beside the fields others keep there', () => {
    const a = awareness();
    a.setLocalStateField('user', { name: 'Ada' });
    const p = roomPresence(a);
    p.tell('images', { 'a.png': { width: 1, height: 2 } });
    expect(a.getLocalState()).toEqual({ user: { name: 'Ada' }, images: { 'a.png': { width: 1, height: 2 } } });
    p.tell('images', { 'b.png': { width: 3, height: 4 } });
    expect(p.told('images')).toEqual([{ 'b.png': { width: 3, height: 4 } }]);
    expect(p.told('nothing')).toEqual([]);
  });

  it('reads what every page says of a field, another’s as its update comes, and says when any changes', () => {
    const here = awareness();
    const there = awareness();
    const p = roomPresence(here);
    let changes = 0;
    const stop = p.onTold(() => changes++);
    roomPresence(there).tell('images', { 'x.png': { width: 5, height: 6 } });
    applyAwarenessUpdate(here, encodeAwarenessUpdate(there, [there.clientID]), 'test');
    expect(p.told('images')).toEqual([{ 'x.png': { width: 5, height: 6 } }]);
    expect(changes).toBe(1);
    p.tell('images', { 'y.png': { width: 7, height: 8 } });
    expect(new Set(p.told('images'))).toEqual(new Set([{ 'x.png': { width: 5, height: 6 } }, { 'y.png': { width: 7, height: 8 } }]));
    expect(changes).toBe(2);
    // Stopped: told no more.
    stop();
    p.tell('images', {});
    expect(changes).toBe(2);
  });
});
