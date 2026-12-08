// Server side of the session layer: a relay of rooms. The host never touches
// Yjs or Hocuspocus directly; it talks to this narrow interface, so the CRDT
// can be replaced later.
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Duplex } from 'node:stream';
import { Server, type Document } from '@hocuspocus/server';
import * as Y from 'yjs';
import { applyAwarenessUpdate, encodeAwarenessUpdate, removeAwarenessStates } from 'y-protocols/awareness';
import { prosemirrorToYXmlFragment, updateYFragment, yXmlFragmentToProseMirrorRootNode } from 'y-prosemirror';
import type { Node as PMNode, Schema } from 'prosemirror-model';
import { FRAGMENT, type FeatureJson, type PresenceUser, type RoomMessage } from './model.js';
import { featureChanges, seedIn, updateIn, viewOf, whatChanged, type FeatureSeed, type FeatureView } from './features.js';

export type { PresenceUser, RoomMessage, ChunkOutput, ChunkRef, RunRecord, RunState, RunStep, RunBasis, MadeFrom, RunSessionInfo, RunSessionState, FeatureJson } from './model.js';
export type { Anchors, FeatureSeed, FeatureView } from './features.js';

/**
 * What a room starts from: a ProseMirror document (and what features keep in
 * the room for this host's person, from their files, seeded once it is there:
 * 0082), or a state (a session's, from another device, features and all).
 */
export type RoomSeed = { doc: PMNode; features?: { person: string; seed: FeatureSeed } } | { state: Uint8Array; own?: boolean };

export interface RelayHooks {
  /** Throw to reject. Returns the user recorded for the connection. */
  /** `authorization`: the upgrade request's Authorization header (0170: a server's web side puts a seat's access code there, which no page can). */
  authenticate(token: string, params: URLSearchParams, room: string, authorization?: string | null): PresenceUser | Promise<PresenceUser>;
  /** Only the host creates room content. Return null to refuse an unknown or stale room. */
  load(room: string): RoomSeed | null | Promise<RoomSeed | null>;
  /** A client, or another device, changed the room (`local`: a client here). Not called for changes the host applies. */
  changed(room: string, user: PresenceUser | null, local: boolean): void;
  /** A client opened the room: it is loaded, and the relay holds it (read, state and the rest work). */
  loaded?(room: string): void;
  /** The last client left the room. */
  empty(room: string): void;
  /** Whether to keep a room no client is in open (the host says when to let it go: release). Default: no. */
  keep?(room: string): boolean;
  /** The room is let go of, no client being in it: its state as it ends. */
  unloaded?(room: string, state: Uint8Array): void;
  /** HTTP requests that are not WebSocket upgrades. Return true when handled. */
  request(req: IncomingMessage, res: ServerResponse): boolean | Promise<boolean>;
  /** Whether a WebSocket may be opened (its Host and Origin headers, say). False closes it. Default: any. */
  upgrade?(req: IncomingMessage): boolean;
  /**
   * A WebSocket to another path than the rooms' (0204: the workspace's change feed, `/changes`), once `upgrade`
   * let it: taken by the host (true), with the upgrade's socket and first bytes; else (false, or no hook) closed.
   */
  socket?(path: string, req: IncomingMessage, socket: Duplex, head: Buffer): boolean;
}

export interface RelayOptions {
  path?: string;
  host?: string;
  port?: number;
}

const HOST_ORIGIN = { kuraa: 'host' };

/** Where a change to a room came from: one of this host's clients, the host, or another device. */
export type UpdateSource = { from: 'client'; user: PresenceUser | null } | { from: 'host' } | { from: 'peer'; peer: string; user: PresenceUser | null; sync?: boolean };

/** A change from another device: who passed it on (and, `via>origin`, made it); a sync holds anyone's, whoever made them. */
interface PeerOrigin { kuraa: 'peer'; peer: string; user: PresenceUser | null; sync?: boolean }
const isPeerOrigin = (o: unknown): o is PeerOrigin => typeof o === 'object' && o !== null && (o as PeerOrigin).kuraa === 'peer';

export class Relay {
  private readonly server: Server;
  private readonly path: string;
  private readonly updateListeners = new Set<(room: string, update: Uint8Array, source: UpdateSource) => void>();
  private readonly featureListeners = new Set<(room: string, id: string, person: string, keys: string[], source: UpdateSource) => void>();
  private readonly awarenessListeners = new Set<(room: string, update: Uint8Array, peer: string | null) => void>();
  /** Awareness clients each other device brought into each room: `room\0peer` → client ids. */
  private readonly peerClients = new Map<string, Set<number>>();
  /** WebSockets handed to it by another server (take), until each closes. */
  private readonly taken = new Set<Duplex>();
  private closing = false;

  constructor(private readonly hooks: RelayHooks, private readonly options: RelayOptions = {}) {
    this.path = options.path ?? '/collab';
    this.server = new Server({
      name: 'kuraa',
      quiet: true,
      stopOnSignals: false,
      address: options.host ?? '127.0.0.1',
      port: options.port ?? 0,
      debounce: 2000,
      maxDebounce: 10000,
      unloadImmediately: true,
      onRequest: async ({ request, response }) => {
        let handled: boolean;
        try {
          handled = await this.hooks.request(request, response);
        } catch (err) {
          if (!response.headersSent) response.writeHead(500, { 'content-type': 'application/json' });
          response.end(JSON.stringify({ error: String((err as Error).message ?? err) }));
          handled = true;
        }
        // Throwing null tells Hocuspocus the request was handled.
        if (handled) throw null;
      },
      onUpgrade: async ({ request, socket, head }) => {
        // An address that cannot be read (`//`) is no room's: refused, as any other path (0136).
        let pathname: string | null = null;
        try {
          pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
        } catch { /* refused below */ }
        if (pathname === null || this.hooks.upgrade?.(request) === false) {
          (socket as Duplex).destroy();
          throw null;
        }
        if (pathname !== this.path) {
          // Another path, the host's own (0204), or none: either way not Hocuspocus's.
          if (!this.hooks.socket?.(pathname, request, socket as Duplex, head as Buffer)) (socket as Duplex).destroy();
          throw null;
        }
      },
      onAuthenticate: async ({ token, requestParameters, requestHeaders, documentName }) => {
        const user = await this.hooks.authenticate(token, requestParameters, documentName, requestHeaders.get('authorization'));
        return { user };
      },
      onLoadDocument: async ({ documentName, document }) => {
        const seed = await this.hooks.load(documentName);
        // Refused, as a room the client may not open (permission denied): it asks for the file's room again and moves to it
        // (a client back after the host let go of its room, 0136). An answer, not a fault: thrown with no message, which
        // Hocuspocus would print, with its stack, as an error.
        if (!seed) throw { reason: 'permission-denied' };
        // Who changes which keys of whose feature maps (0082), for the host to write a person's file with only what they did.
        document.on('afterTransaction', (tr: Y.Transaction) => {
          if (!this.featureListeners.size) return;
          const changes = featureChanges(document, tr);
          if (!changes.length) return;
          const o: unknown = tr.origin;
          const source: UpdateSource = o === HOST_ORIGIN ? { from: 'host' }
            : isPeerOrigin(o) ? { from: 'peer', peer: o.peer, user: o.user, ...(o.sync ? { sync: true } : {}) }
            : { from: 'client', user: null };
          for (const fn of this.featureListeners) for (const c of changes) fn(documentName, c.id, c.person, c.keys, source);
        });
        // A state this host made (a session it starts, seeded from its person's files) is its own; one from elsewhere (another
        // device's session) holds anyone's: told as a sync.
        if ('state' in seed) Y.applyUpdate(document, seed.state, seed.own ? HOST_ORIGIN : { kuraa: 'peer', peer: '', user: null, sync: true } satisfies PeerOrigin);
        else {
          document.transact(() => prosemirrorToYXmlFragment(seed.doc, document.getXmlFragment(FRAGMENT)), HOST_ORIGIN);
          if (seed.features) seedIn(document, seed.doc.type.schema, seed.features.person, seed.features.seed, HOST_ORIGIN);
        }
        return document;
      },
      onChange: async ({ documentName, context, transactionOrigin, update }) => {
        const source: UpdateSource = transactionOrigin === HOST_ORIGIN ? { from: 'host' }
          : isPeerOrigin(transactionOrigin) ? { from: 'peer', peer: transactionOrigin.peer, user: transactionOrigin.user, ...(transactionOrigin.sync ? { sync: true } : {}) }
          : { from: 'client', user: (context as { user?: PresenceUser } | undefined)?.user ?? null };
        for (const fn of this.updateListeners) fn(documentName, update, source);
        if (source.from === 'host') return;
        this.hooks.changed(documentName, source.user, source.from === 'client');
      },
      afterLoadDocument: async ({ documentName }) => {
        // Hocuspocus registers the document only once this hook has returned: say it is loaded after that.
        setImmediate(() => {
          if (this.isOpen(documentName)) this.hooks.loaded?.(documentName);
        });
      },
      onAwarenessUpdate: async ({ documentName, added, updated, removed, transactionOrigin, awareness }) => {
        const changed = [...added, ...updated, ...removed];
        if (isPeerOrigin(transactionOrigin)) {
          const mine = this.peerClients.get(`${documentName}\0${transactionOrigin.peer}`) ?? new Set<number>();
          for (const id of added) mine.add(id);
          for (const id of removed) mine.delete(id);
          if (mine.size) this.peerClients.set(`${documentName}\0${transactionOrigin.peer}`, mine);
          else this.peerClients.delete(`${documentName}\0${transactionOrigin.peer}`);
        }
        if (!changed.length) return;
        const update = encodeAwarenessUpdate(awareness, changed);
        const peer = isPeerOrigin(transactionOrigin) ? transactionOrigin.peer : null;
        for (const fn of this.awarenessListeners) fn(documentName, update, peer);
      },
      beforeUnloadDocument: async ({ documentName, document }) => {
        // Kept open with no one in it (thrown without a message, Hocuspocus keeps it quietly), until the host releases it.
        if (this.hooks.keep?.(documentName)) throw null;
        this.hooks.unloaded?.(documentName, Y.encodeStateAsUpdate(document));
      },
      afterUnloadDocument: async ({ documentName }) => {
        // The room gone: who of other devices was in it, forgotten with it.
        for (const k of [...this.peerClients.keys()]) if (k.startsWith(`${documentName}\0`)) this.peerClients.delete(k);
      },
      onDisconnect: async ({ documentName, clientsCount }) => {
        if (clientsCount === 0) this.hooks.empty(documentName);
      },
    });
  }

  /** On a port of its own: what a host on its own does. A hub's hosts never listen; it hands them what comes (answer, take). */
  async listen(): Promise<AddressInfo> {
    await this.server.listen(this.options.port ?? 0);
    return this.server.httpServer.address() as AddressInfo;
  }

  /**
   * A request that came to another server of this process (a hub's, 0497), answered as one to the relay's own port
   * would be. Hocuspocus's handler needs no listening server: its own requests reach it the same way.
   */
  answer(req: IncomingMessage, res: ServerResponse): void {
    this.server.requestHandler(req, res).catch(() => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  }

  /**
   * An upgrade that came to another server of this process (a hub's, 0497): a room's WebSocket, or another path's
   * (`socket`), as one to the relay's own port would be. Hocuspocus answers upgrades from an `upgrade` listener on its
   * server, its WebSockets ws's with no server of their own (crossws: noServer), so one handed to it is told there.
   * Kept, to be ended as the relay closes: a server that never listened has no connections of its own to end.
   */
  take(req: IncomingMessage, socket: Duplex, head: Buffer): void {
    if (this.closing) return void socket.destroy();
    this.taken.add(socket);
    socket.once('close', () => this.taken.delete(socket));
    this.server.httpServer.emit('upgrade', req, socket, head);
  }

  async close(): Promise<void> {
    this.closing = true;
    const done = this.server.destroy();
    // Rooms kept open with no one in them (keep) are let go of too: the server waits for every room to be.
    for (const d of [...this.server.hocuspocus.documents.values()]) if (!d.getConnectionsCount()) void this.server.hocuspocus.unloadDocument(d);
    await done;
    // WebSockets handed to it (take): ended once each client has been told its room closed, as nothing here would
    // answer them now; one that does not let go within a second, made to. A page connects again, to whatever answers
    // its workspace then (the hub: the workspace opened again, or none).
    for (const s of this.taken) {
      s.end();
      setTimeout(() => s.destroy(), 1000).unref?.();
    }
    this.taken.clear();
  }

  private doc(room: string): Document | undefined {
    return this.server.hocuspocus.documents.get(room);
  }

  isOpen(room: string): boolean {
    return this.doc(room) !== undefined;
  }

  clients(room: string): number {
    return this.doc(room)?.getConnectionsCount() ?? 0;
  }

  /** The room's current content as a ProseMirror document, or null if not loaded. */
  read(room: string, schema: Schema): PMNode | null {
    const d = this.doc(room);
    return d ? yXmlFragmentToProseMirrorRootNode(d.getXmlFragment(FRAGMENT), schema) : null;
  }

  /** Apply a document to the room as a minimal difference, in one transaction. */
  apply(room: string, next: PMNode): boolean {
    const d = this.doc(room);
    if (!d) return false;
    const fragment = d.getXmlFragment(FRAGMENT);
    d.transact(() => updateYFragment(d, fragment, next, { mapping: new Map(), isOMark: new Map() }), HOST_ORIGIN);
    return true;
  }

  state(room: string): Uint8Array | null {
    const d = this.doc(room);
    return d ? Y.encodeStateAsUpdate(d) : null;
  }

  /** What features keep in the room, and where its anchors are (0082); null if it is not loaded. */
  features(room: string, schema: Schema): FeatureView | null {
    const d = this.doc(room);
    return d ? viewOf(d, schema) : null;
  }

  /** Seed this host's person's maps in a room already open (a feature turned on, or this device joined, while it was). False if it is not loaded. */
  seedFeatures(room: string, schema: Schema, person: string, seed: FeatureSeed): boolean {
    const d = this.doc(room);
    if (!d) return false;
    seedIn(d, schema, person, seed, HOST_ORIGIN);
    return true;
  }

  /** Change this host's person's entries for a feature in the room, as the host. False if it is not loaded. */
  updateFeature(room: string, id: string, person: string, changes: { set?: { [key: string]: FeatureJson }; remove?: string[] }): boolean {
    const d = this.doc(room);
    if (!d) return false;
    updateIn(d, id, person, changes, HOST_ORIGIN);
    return true;
  }

  /** What a change from another device would change in the room (0082): the document, whose feature maps, anything else. Null if it is not loaded. */
  whatChanged(room: string, update: Uint8Array): { doc: boolean; people: Set<string>; other: boolean } | null {
    const d = this.doc(room);
    return d ? whatChanged(d, update) : null;
  }

  // Rooms across devices -------------------------------------------------

  /** Every change to any room, with where it came from. */
  onUpdate(fn: (room: string, update: Uint8Array, source: UpdateSource) => void): () => void {
    this.updateListeners.add(fn);
    return () => this.updateListeners.delete(fn);
  }

  /** Every change to a person's feature map in any room (0082): the keys changed, and where the change came from. */
  onFeatureChange(fn: (room: string, id: string, person: string, keys: string[], source: UpdateSource) => void): () => void {
    this.featureListeners.add(fn);
    return () => this.featureListeners.delete(fn);
  }

  /** Every change to who is in a room (cursors, names), encoded; `peer` if another device brought it. */
  onAwareness(fn: (room: string, update: Uint8Array, peer: string | null) => void): () => void {
    this.awarenessListeners.add(fn);
    return () => this.awarenessListeners.delete(fn);
  }

  /** What the room holds, as a state vector: for another device to send what it lacks. */
  stateVector(room: string): Uint8Array | null {
    const d = this.doc(room);
    return d ? Y.encodeStateVector(d) : null;
  }

  /** What the room holds that a state vector lacks (all of it, for an empty one). */
  diff(room: string, vector: Uint8Array): Uint8Array | null {
    const d = this.doc(room);
    return d ? (vector.length ? Y.encodeStateAsUpdate(d, vector) : Y.encodeStateAsUpdate(d)) : null;
  }

  /** Apply another device's change to the room; its clients see it as anyone's edit. */
  applyPeerUpdate(room: string, update: Uint8Array, peer: string, user: PresenceUser | null, o: { sync?: boolean } = {}): boolean {
    const d = this.doc(room);
    if (!d || !update.length) return false;
    Y.applyUpdate(d, update, { kuraa: 'peer', peer, user, ...(o.sync ? { sync: true } : {}) } satisfies PeerOrigin);
    return true;
  }

  /** Who is in the room now, encoded, for a device that has just joined it. */
  awarenessState(room: string): Uint8Array | null {
    const d = this.doc(room);
    if (!d) return null;
    const ids = [...d.awareness.getStates().keys()];
    return ids.length ? encodeAwarenessUpdate(d.awareness, ids) : null;
  }

  applyPeerAwareness(room: string, update: Uint8Array, peer: string): void {
    const d = this.doc(room);
    if (d && update.length) applyAwarenessUpdate(d.awareness, update, { kuraa: 'peer', peer, user: null } satisfies PeerOrigin);
  }

  /** Take another device's people out of a room (it left the room, or went away). */
  removePeerAwareness(peer: string, room?: string): void {
    for (const [k, ids] of this.peerClients) {
      const [r, p] = k.split('\0');
      if (p !== peer || (room !== undefined && r !== room)) continue;
      const d = this.doc(r!);
      if (d && ids.size) removeAwarenessStates(d.awareness, [...ids], { kuraa: 'peer', peer, user: null } satisfies PeerOrigin);
      this.peerClients.delete(k);
    }
  }

  /** Send a message to every client in the room. */
  broadcast(room: string, message: RoomMessage): void {
    this.doc(room)?.broadcastStateless(JSON.stringify(message));
  }

  /** Disconnect every client from a room, e.g. after a reseed. */
  closeRoom(room: string): void {
    this.server.hocuspocus.closeConnections(room);
  }

  /** Let a room no client is in go (one kept: RelayHooks.keep); `unloaded` says when it has. */
  release(room: string): void {
    const d = this.doc(room);
    if (d && !d.getConnectionsCount()) void this.server.hocuspocus.unloadDocument(d);
  }
}

/** How far a room's edits go in a state: its state vector. */
export function vectorOf(state: Uint8Array): Uint8Array {
  return Y.encodeStateVectorFromUpdate(state);
}

/** Whether a room at state vector `at` holds everything of one at `vector`: every client's edits, as far. */
export function covers(at: Uint8Array, vector: Uint8Array): boolean {
  const mine = Y.decodeStateVector(at);
  for (const [client, clock] of Y.decodeStateVector(vector)) if ((mine.get(client) ?? 0) < clock) return false;
  return true;
}

/**
 * Encode a ProseMirror document as a room state without a running relay: a
 * session's first state (0077), written by a client id of its own, as any new
 * Y.Doc has. Two states made apart from one text are two histories: combined,
 * the text would be there twice. So a session is never combined with another.
 */
export function encodeDoc(doc: PMNode, features?: { person: string; seed: FeatureSeed }): Uint8Array {
  const ydoc = new Y.Doc();
  ydoc.transact(() => prosemirrorToYXmlFragment(doc, ydoc.getXmlFragment(FRAGMENT)));
  if (features) seedIn(ydoc, doc.type.schema, features.person, features.seed);
  return Y.encodeStateAsUpdate(ydoc);
}

/** What features keep in a room's state (one not loaded: kept to open, or unwritten), and where its anchors are (0082). */
export function featuresOfState(state: Uint8Array, schema: Schema): FeatureView {
  const ydoc = new Y.Doc();
  Y.applyUpdate(ydoc, state);
  return viewOf(ydoc, schema);
}

/** Apply a document to a saved room state as a minimal difference; returns the new state. */
export function patchState(state: Uint8Array, next: PMNode): Uint8Array {
  const ydoc = new Y.Doc();
  Y.applyUpdate(ydoc, state);
  const fragment = ydoc.getXmlFragment(FRAGMENT);
  ydoc.transact(() => updateYFragment(ydoc, fragment, next, { mapping: new Map(), isOMark: new Map() }), HOST_ORIGIN);
  return Y.encodeStateAsUpdate(ydoc);
}

/** Room states combined, as if every edit in each had been made in one room. */
export function combineStates(...states: Uint8Array[]): Uint8Array {
  return Y.mergeUpdates(states);
}

export function decodeDoc(state: Uint8Array, schema: Schema): PMNode {
  const ydoc = new Y.Doc();
  Y.applyUpdate(ydoc, state);
  return yXmlFragmentToProseMirrorRootNode(ydoc.getXmlFragment(FRAGMENT), schema);
}
