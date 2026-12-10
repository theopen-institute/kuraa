// The relay's bookkeeping of other devices' people in a room (0243): who of each device is in it is forgotten once
// they leave, and with the room, not kept for the whole life of the host.
import { afterEach, describe, it } from 'vitest';
import * as Y from 'yjs';
import { Awareness, encodeAwarenessUpdate, removeAwarenessStates } from 'y-protocols/awareness';
import { encodeState, FRAGMENT, Relay, type RoomContent } from '../src/server.js';
import { connectHeadless, type HeadlessClient } from '../src/testing.js';

/** A room's document as a plain text (0627: the session names no engine; any binding will do). */
const text: RoomContent<string> = {
  seed: (ydoc, s) => ydoc.getText(FRAGMENT).insert(0, s),
  update: (ydoc, s) => {
    const t = ydoc.getText(FRAGMENT);
    t.delete(0, t.length);
    t.insert(0, s);
  },
  read: (ydoc) => ydoc.getText(FRAGMENT).toString(),
  anchorAt: () => null,
  positionOf: () => null,
};
const relays: Relay[] = [];
const clients: HeadlessClient<string>[] = [];
afterEach(async () => {
  for (const c of clients.splice(0)) c.destroy();
  for (const r of relays.splice(0)) await r.close();
});

const until = async (cond: () => boolean, what: string) => {
  for (let i = 0; i < 200 && !cond(); i++) await new Promise((r) => setTimeout(r, 20));
  if (!cond()) throw new Error(`Timed out waiting for ${what}`);
};

describe('other devices’ people in a room', () => {
  it('are forgotten once they leave, and with the room', async () => {
    let unloaded = false;
    const relay = new Relay({
      authenticate: () => ({ name: 'Ada', email: 'ada@example.org', color: '#123456' }),
      load: () => ({ state: encodeState(text, '# Notes\n') }),
      changed: () => undefined,
      empty: () => undefined,
      unloaded: () => {
        unloaded = true;
      },
      request: () => false,
    }, { host: '127.0.0.1', port: 0 });
    relays.push(relay);
    const at = await relay.listen();
    const client = connectHeadless({ url: `ws://127.0.0.1:${at.port}/collab`, room: 'notes', token: 't', user: { name: 'Ada', email: 'ada@example.org', color: '#123456' }, content: text });
    clients.push(client);
    await client.ready;
    const kept = () => (relay as unknown as { peerClients: Map<string, Set<number>> }).peerClients;

    // Bo, on another device, comes into the room, then leaves it: nothing of him kept.
    const bo = new Awareness(new Y.Doc());
    bo.setLocalState({ user: { name: 'Bo' } });
    relay.applyPeerAwareness('notes', encodeAwarenessUpdate(bo, [bo.clientID]), 'bo-device');
    await until(() => !!kept().get('notes\0bo-device')?.has(bo.clientID), 'Bo kept as in the room');
    removeAwarenessStates(bo, [bo.clientID], null);
    relay.applyPeerAwareness('notes', encodeAwarenessUpdate(bo, [bo.clientID]), 'bo-device');
    await until(() => kept().size === 0, 'Bo forgotten as he left');

    // In again; then the room is let go of: forgotten with it.
    const again = new Awareness(new Y.Doc());
    again.setLocalState({ user: { name: 'Bo' } });
    relay.applyPeerAwareness('notes', encodeAwarenessUpdate(again, [again.clientID]), 'bo-device');
    await until(() => kept().size === 1, 'Bo in again');
    client.destroy();
    await until(() => unloaded, 'the room let go of');
    await until(() => kept().size === 0, 'Bo forgotten with the room');
  });
});
