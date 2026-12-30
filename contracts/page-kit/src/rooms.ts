// A document's live state, the core's (0423 §4, step 1): its room over the session, which every editor opens, whatever
// its engine. A page part has it by its token, `ctx.service(KURAA_ROOMS)` (0468), its manifest naming it (`"uses": {
// "kuraa.rooms": "2.0" }`) and saying it may (`"may": ["workspace.live"]`): whoever opens a room sees the document live
// and every component's state in it, and changes it as the person may.
//
// Its base is any editor's (the owner's caveat on 0423's third question): opening the room, its readiness, who is here,
// its standing, who may change it (0066), what was typed and never reached the host carried in (0136), the file as it
// is on disk, a component's state, being replaced or gone. Nothing of ProseMirror is in it. ProseMirror's binding is one adapter over it,
// `room.prosemirror({ schema })`, the core's (the page's one copy of y-prosemirror): another engine would bring its
// own adapter to the same shared state, and edit the same room with everyone else.
//
// The core keeps every room's standing, which the shell shows (the connection's sign, the offline banner, the ⋯ menu's
// Saved), and handles what the host says in it (a commit, the file gone and followed, an outside edit, saving paused,
// a component's word, tools changed). An editor reads none of it to do its work.
import type { DocumentType } from '@kuraa-writer/kernel';
import type { ProseMirrorRoom } from '@kuraa-writer/prosemirror-kit';
import type { FeatureState, Json } from './index.js';
import type { DocumentTabFrame } from './shell.js';
import { coreServicePoint } from './services.js';

/** `kuraa.rooms` 2.x, a service point of the core's, always given: the documents' rooms: `ctx.service(KURAA_ROOMS)`. @since kuraa.rooms 2.0 */
export const KURAA_ROOMS = coreServicePoint<RoomsService>('kuraa.rooms', 2);

/** The documents' rooms (`kuraa.rooms` 2.0). @since kuraa.rooms 2.0 */
export interface RoomsService {
  /**
   * Open a document's room: its host's content, with what was typed here and never reached the host carried in (0136:
   * from a room that was replaced, from the file's room under the name it had before a rename, from a page closed
   * offline). `draft`: a new document with no file yet (0097), its room empty, its file made when there is first
   * something in it. `tab`: the document tab it is drawn in (0423 step 4), whose pane holds it (its standing, its
   * access, its edits on their way, as the pane shows them); absent, held by none. Close it (`close`) as it goes: one
   * the part leaves open is closed as the part stops (1000 K5).
   * @may workspace.live
   * @since kuraa.rooms 2.0
   */
  open(path: string, options?: { draft?: boolean; tab?: DocumentTabFrame }): Room;
  /**
   * Whether a document's room opens here now: the workspace lists its file, as a type the page opens. A file just made
   * may not be listed yet (its room would not open): an editor embedded for it waits until it is.
   * @since kuraa.rooms 2.0
   */
  opens(path: string): boolean;
}

/** Someone in the room: a person on a device, or this page itself (`self`, its other editors of it too). @since kuraa.rooms 2.0 */
export interface RoomPeer {
  name: string;
  color: string;
  /** This person here, in this page (another pane's editor of the same document is this person, not someone else). */
  self: boolean;
}

/** How a room stands, as the core keeps it (what the shell shows). @since kuraa.rooms 2.0 */
export interface RoomStanding {
  connection: 'connecting' | 'connected' | 'disconnected' | 'unauthorized';
  /** Who is here (awareness). */
  peers: RoomPeer[];
  /** Edits made here that the host has not acknowledged. */
  unsent: number;
  /** When the host last wrote the room to its file (ISO); null where unknown. */
  written: string | null;
  /** The last commit that holds it, and when (ISO); null where unknown. */
  committed: { commit: string; at: string | null } | null;
  /** Saving paused (git busy outside the app) or failing, in the host's words; null while it works (0037). */
  saving: { state: 'paused' | 'failing'; message: string } | null;
}

/**
 * A document's room, open (`kuraa.rooms` 2.0): its base, engine-neutral, and ProseMirror's adapter over it
 * (`kuraa.prosemirror`'s, 0434 §6). The same
 * object until it is closed; replaced (`onReplaced`), it is closed and opened again.
 * @since kuraa.rooms 2.0
 */
export interface Room {
  readonly path: string;
  /**
   * Resolves once the host's content has arrived (or this page's cache of it), with what was typed and never reached
   * the host carried in (0136). Rejects where it cannot be opened.
   */
  readonly ready: Promise<void>;
  /** How it stands now. */
  standing(): RoomStanding;
  /** Be told as it changes. Returns how to stop. */
  onStanding(fn: (standing: RoomStanding) => void): () => void;
  /**
   * A component's state in the room (0082), as yours: null where it keeps none for you (not seeded from your file:
   * nothing you do there would be kept). Once `ready`.
   */
  state(feature: string): FeatureState | null;
  /** Be told when the room is seeded for a component after it opened (one turned on meanwhile). Returns how to stop. */
  onSeeded(fn: () => void): () => void;
  /**
   * Be told what a service of the host says of the document in its room, on the service's word: the run broker's of its
   * runs on `kuraa.runs` (`RUNS_WORD`, `kuraa.running`), say. Whoever has the room hears it, as it has every component's
   * state in it (`state`): a room is handed from part to part (the editor's to the runner that matches its chunks), and
   * the word is the host's to everyone in the room. Returns how to stop.
   * @since kuraa.rooms 2.1
   */
  onWord(word: string, fn: (message: Json) => void): () => void;
  /**
   * Whether the person may change the document (0066), as the core has it from the host: until the host has said, not,
   * unless nothing could say otherwise (a document just made here, a workspace not shared, which has no rules). Followed
   * as the rules change, on this device or another, and as the document becomes a link's alone (0191). An editor shows
   * it, not editable, while it may not: the host keeps only what the person may change, whatever is sent.
   */
  mayChange(): boolean;
  /** Be told as that changes. Returns how to stop. */
  onMayChange(fn: (may: boolean) => void): () => void;
  /**
   * Resolves once the host has said whether the person may change it, or could not be asked: `mayChange` is what holds
   * from then on, no longer what is shown until it is known. For what changes a document just opened (1115).
   * @since kuraa.rooms 2.2
   */
  readonly mayChangeSaid: Promise<void>;
  /** The file as it is on disk (the preview while the room connects, the Source view's base); '' for a draft. */
  fileText(): Promise<string>;
  /** Each person's companion file of this document with this suffix (0082), as their own files hold them. */
  companions(suffix: string): Promise<{ person: string; text: string }[]>;
  /**
   * Be told when the room was replaced (another device's room taken in its place, a branch switched, the person's
   * access code changed): close it and open the document again, where the person was. What was typed in it and never
   * reached the host is carried into the next (0136). Returns how to stop.
   */
  onReplaced(fn: () => void): () => void;
  /**
   * Be told when its file was renamed or moved (to `to`) or deleted (null), here or on another device: the room is
   * closed for good. The core follows it in the panes; what was typed and never reached the host goes to the room of the
   * file where it went as this one is closed. Returns how to stop.
   */
  onGone(fn: (to: string | null) => void): () => void;
  /**
   * ProseMirror's binding to the room, for a document of this schema: the core's one copy of y-prosemirror. Once
   * `ready`. ProseMirror's shape, so `kuraa.prosemirror`'s (0434 §6): `kuraa.rooms` 1 had it.
   * @since kuraa.prosemirror 1.2
   */
  prosemirror(options: { schema: DocumentType['schema'] }): ProseMirrorRoom;
  /** Close it: the connection let go of; a room gone hands what was typed to the file where it went. */
  close(): void;
}

/**
 * The rooms' service in `kuraa.rooms` 1 (0434 §2, §6): the same shape as 2's, a room's `prosemirror` given whatever
 * its manifest names, where 2 has it `kuraa.prosemirror`'s. What a part whose manifest names `kuraa.rooms` 1 is given,
 * through its translation (translate/kuraa-rooms-1.ts).
 * @since kuraa.rooms 1.0
 */
export type RoomsService1 = RoomsService;
