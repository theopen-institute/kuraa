// Headless room clients for integration tests (Node 22+ has a global WebSocket), a room's document read and written by
// its engine's binding (0627; ProseMirror's: @kuraa-writer/session-prosemirror/testing).
import { HocuspocusProvider } from '@hocuspocus/provider';
import * as Y from 'yjs';
import type { RoomContent } from './content.js';
import { type FeatureJson, type PresenceUser, type RoomMessage } from './model.js';
import { entriesIn, peopleIn, updateIn } from './features.js';

export interface HeadlessClient<D> {
  ready: Promise<void>;
  messages: RoomMessage[];
  read(): D;
  /** Replace the document with `next`, as a minimal difference (like an editor would). */
  write(next: D): void;
  peers(): PresenceUser[];
  /** A feature's state in the room (0082), as a client's editor has it. */
  feature(id: string, person: string): {
    entries(): { [key: string]: FeatureJson };
    people(): string[];
    update(changes: { set?: { [key: string]: FeatureJson }; remove?: string[] }): void;
    anchorAt(pos: number, assoc?: -1 | 1): FeatureJson;
    positionOf(anchor: FeatureJson): number | null;
  };
  destroy(): void;
}

/** A change setting entries in someone's feature map, made on a copy of a room's state (another device's, say): for tests to pass on. */
export function featureUpdate(state: Uint8Array, id: string, person: string, set: { [key: string]: FeatureJson }): Uint8Array {
  const copy = new Y.Doc();
  Y.applyUpdate(copy, state);
  const sv = Y.encodeStateVector(copy);
  updateIn(copy, id, person, { set });
  return Y.encodeStateAsUpdate(copy, sv);
}

export function connectHeadless<D>(opts: { url: string; room: string; token: string; user: PresenceUser; content: RoomContent<D> }): HeadlessClient<D> {
  const ydoc = new Y.Doc();
  const { content } = opts;
  const messages: RoomMessage[] = [];
  let resolveReady!: () => void;
  let rejectReady!: (e: Error) => void;
  const ready = new Promise<void>((res, rej) => { resolveReady = res; rejectReady = rej; });
  const params = new URLSearchParams({ name: opts.user.name, email: opts.user.email, color: opts.user.color });
  const provider = new HocuspocusProvider({
    url: `${opts.url}?${params}`,
    name: opts.room,
    document: ydoc,
    token: opts.token,
    onSynced: ({ state }) => { if (state) resolveReady(); },
    onAuthenticationFailed: ({ reason }) => rejectReady(new Error(`auth failed: ${reason}`)),
    onStateless: ({ payload }) => messages.push(JSON.parse(payload) as RoomMessage),
  });
  provider.awareness?.setLocalStateField('user', opts.user);
  return {
    ready,
    messages,
    read: () => content.read(ydoc),
    write: (next) => ydoc.transact(() => content.update(ydoc, next)),
    peers: () => [...(provider.awareness?.getStates().values() ?? [])].map((s) => (s as { user?: PresenceUser }).user).filter((u): u is PresenceUser => !!u),
    feature: (id, person) => ({
      entries: () => entriesIn(ydoc, id, person),
      people: () => peopleIn(ydoc, id),
      update: (changes) => updateIn(ydoc, id, person, changes),
      anchorAt: (pos, assoc) => content.anchorAt(ydoc, pos, assoc),
      positionOf: (anchor) => content.positionOf(ydoc, anchor),
    }),
    destroy: () => { provider.destroy(); ydoc.destroy(); },
  };
}
