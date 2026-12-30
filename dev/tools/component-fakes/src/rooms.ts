// Documents' rooms, faked (`kuraa.rooms` 2.1, 0423 §4): each room in memory, ready at once, its standing, who may
// change it, its components' states and its files as the test says, replaced or gone, or a service's word said in it
// (1000 M2), when the test says. ProseMirror's adapter is a
// plain one: no live sync (Yjs is the session's alone), undo and redo that do nothing, a transaction remote only where
// the test marks it so (`FAKE_REMOTE`), and a snapshot as the test gives it.
import type { Node as PMNode, Schema } from 'prosemirror-model';
import type { Transaction } from 'prosemirror-state';
import type { FeatureState, Json, Room, RoomStanding, RoomsService } from '@kuraa-writer/page-kit';
import { listeners } from './base.js';

/** A room's ProseMirror binding (prosemirror-kit's, 0434 §6), as a room gives it. */
type ProseMirrorRoom = ReturnType<Room['prosemirror']>;

/** The meta a test sets on a transaction for a fake room's `isRemote` to say it came from the room. */
export const FAKE_REMOTE = 'fake-remote';

/** What fake rooms are told. */
export interface FakeRoomsOptions {
  /** Each document's file as it is on disk, by path ('' where unsaid). */
  texts?: { [path: string]: string };
  /** Each person's companion files of a document, by path, then by suffix. */
  companions?: { [path: string]: { [suffix: string]: { person: string; text: string }[] } };
  /** A component's state in a document's room, by path, then by component (`fakeRoomState`); none where unsaid. */
  states?: { [path: string]: { [feature: string]: FeatureState } };
  /** The room's content, as a document of the schema its adapter is asked for; the schema's empty document where unsaid. */
  snapshot?(path: string, schema: Schema): PMNode;
  /** How each room stands as it opens: connected, alone, all sent, where unsaid. */
  standing?: Partial<RoomStanding>;
  /** Whether the person may change each document (0066), by path: yes where unsaid. */
  mayChange?: { [path: string]: boolean };
  /** Whether a document's room opens now (`opens`), by path: yes where unsaid. */
  opens?: { [path: string]: boolean };
}

/** A fake room, as the part opened it. */
export interface FakeRoom extends Room {
  readonly draft: boolean;
  /** Whether it was closed. */
  closed(): boolean;
}

/** Fake rooms, and what the test reads of them and does to them. */
export interface FakeRooms extends RoomsService {
  /** Every room opened, closed or not, in order. */
  readonly opened: FakeRoom[];
  open(path: string, options?: { draft?: boolean }): FakeRoom;
  /** The rooms of a document open now. */
  rooms(path: string): FakeRoom[];
  /** How a document's rooms stand changed: each told. */
  setStanding(path: string, standing: Partial<RoomStanding>): void;
  /** Who may change a document changed (0066): each of its rooms told (`onMayChange`). */
  setMayChange(path: string, may: boolean): void;
  /** A component's state seeded in a document's room (null: none): each told (`onSeeded`). */
  seed(path: string, feature: string, state: FeatureState | null): void;
  /** A document's rooms replaced: each told (`onReplaced`). */
  replace(path: string): void;
  /** A document's file renamed or moved (to `to`) or deleted (null): each of its rooms told (`onGone`). */
  gone(path: string, to: string | null): void;
  /** A service of the host says something of a document on its word (`kuraa.runs`, say): each of its rooms told (`onWord`). */
  say(path: string, word: string, message: Json): void;
}

/** What a room's part is told, and how it stands. */
interface Told {
  standing: Listeners<[RoomStanding]>;
  seeded: Listeners<[]>;
  replaced: Listeners<[]>;
  gone: Listeners<[string | null]>;
  may: Listeners<[boolean]>;
  words: Map<string, Listeners<[Json]>>;
  now: RoomStanding;
}
type Listeners<A extends unknown[]> = ReturnType<typeof listeners<A>>;

const CONNECTED: RoomStanding = { connection: 'connected', peers: [], unsent: 0, written: null, committed: null, saving: null };

/** Documents' rooms (`kuraa.rooms` 1.0), in memory, for a part whose manifest names them (`fakePageContext({ rooms })`). */
export function fakeRooms(o: FakeRoomsOptions = {}): FakeRooms {
  const states: { [path: string]: { [feature: string]: FeatureState | null } } = Object.fromEntries(Object.entries(o.states ?? {}).map(([p, s]) => [p, { ...s }]));
  const opened: FakeRoom[] = [];
  const may: { [path: string]: boolean } = { ...o.mayChange };
  const told = new Map<FakeRoom, Told>();
  const live = (path: string) => opened.filter((r) => r.path === path && !r.closed());
  function open(path: string, options: { draft?: boolean } = {}): FakeRoom {
    let closed = false;
    const t: Told = { standing: listeners<[RoomStanding]>(), seeded: listeners<[]>(), replaced: listeners<[]>(), gone: listeners<[string | null]>(), may: listeners<[boolean]>(), words: new Map(), now: { ...CONNECTED, ...o.standing } };
    const room: FakeRoom = {
      path,
      draft: !!options.draft,
      ready: Promise.resolve(),
      closed: () => closed,
      standing: () => t.now,
      onStanding: t.standing.add,
      state: (feature) => states[path]?.[feature] ?? null,
      onSeeded: t.seeded.add,
      onWord: (word, fn) => {
        let hear = t.words.get(word);
        if (!hear) t.words.set(word, (hear = listeners<[Json]>()));
        return hear.add(fn);
      },
      mayChange: () => may[path] ?? true,
      onMayChange: t.may.add,
      mayChangeSaid: Promise.resolve(),
      fileText: async () => (options.draft ? '' : (o.texts?.[path] ?? '')),
      companions: async (suffix) => o.companions?.[path]?.[suffix] ?? [],
      onReplaced: t.replaced.add,
      onGone: t.gone.add,
      prosemirror: ({ schema }): ProseMirrorRoom => ({
        plugins: () => [],
        undo: () => false,
        redo: () => false,
        isRemote: (tr: Transaction) => tr.getMeta(FAKE_REMOTE) === true,
        snapshot: () => o.snapshot?.(path, schema) ?? schema.topNodeType.createAndFill()!,
      }),
      close: () => {
        closed = true;
        told.delete(room);
      },
    };
    told.set(room, t);
    opened.push(room);
    return room;
  }
  return {
    opened,
    open,
    opens: (path) => o.opens?.[path] ?? true,
    rooms: live,
    setStanding: (path, standing) => {
      for (const r of live(path)) {
        const t = told.get(r)!;
        t.now = { ...t.now, ...standing };
        t.standing.tell(t.now);
      }
    },
    setMayChange: (path, now) => {
      may[path] = now;
      for (const r of live(path)) told.get(r)!.may.tell(now);
    },
    seed: (path, feature, state) => {
      (states[path] ??= {})[feature] = state;
      for (const r of live(path)) told.get(r)!.seeded.tell();
    },
    replace: (path) => {
      for (const r of live(path)) told.get(r)!.replaced.tell();
    },
    gone: (path, to) => {
      for (const r of live(path)) told.get(r)!.gone.tell(to);
    },
    say: (path, word, message) => {
      for (const r of live(path)) told.get(r)!.words.get(word)?.tell(message);
    },
  };
}
