// The workspace's change feed (docs/decisions/0204-a-change-feed-for-every-page.md): every page of the
// workspace is told when its files change, whether or not it has a document open (a PDF shown, a
// component's page, a folder's view, nothing at all). Rooms told only the pages with a document open.
//
// A WebSocket of its own, at /changes beside the rooms' /collab: a page holds it as long as it shows the
// workspace, and a WebSocket is not one of the few connections a browser keeps to an address for requests
// (six, over HTTP/1.1), as a response streamed for as long would be, one per tab. Through a hub and a
// server's web side as the rooms' WebSocket is: they pass any upgrade on.
//
// What is said, as JSON text:
//   page → host  { token }                     first, the workspace's token (no page can set a WebSocket's
//                                              headers); not needed where the upgrade had it as a bearer
//                                              token (0170: a server's web side puts the server device's there)
//   host → page  { type: 'ready', says }       let in: what changes from now on is said; `says`, what the feed
//                                              says the changes of besides files and your settings (0622:
//                                              peers, backups, downloads), for a page to read those only as it is
//                                              told, not every few seconds; a host of an earlier release says none
//                { type: 'files', at, paths }   files changed: their paths from the top (folders too), or
//                                              null when any may have (a branch switched, too many to say)
//                { type: 'alive' }              every half minute, so a page can tell a host gone quiet
//                { type: 'you' }                your settings changed (0205: here, or on another computer
//                                              of yours), for the page to ask for them again
//                { type: 'feature', feature, message }
//                                              what a component tells its client halves about no document in
//                                              particular (WorkspaceContext.tell, 0305; PersonContext.tell, 0298: a
//                                              device synced): every page, a document open or not
//                { type: 'peers' }             the workspace's devices and people changed as /api/peers says them
//                                              (one connected or gone, its branches moved, members, offers, whether
//                                              it holds this device's work; 0622), to be read again
//                { type: 'backups' }           your backups changed as /api/backups says them (one synced, failing,
//                                              added, removed, a commit not yet in them; 0622)
//                { type: 'downloads' }         a download changed (fetched, under way, failed, removed; 0475, 0622)
// A burst of changes is said once (a tenth of a second's), each kind once. A page that comes again after the host or the
// network was away asks for the file list once: what changed meanwhile was said to no one.
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, type WebSocket } from 'ws';
import type { Json } from '@kuraa-writer/host-kit';

/** Where the feed is, on the host's address (under /w/<id> on a hub). */
export const CHANGES_PATH = '/changes';

/**
 * What else the feed says the changes of (0622), each as a message of that type: named in its `ready`. `notifications`:
 * the device's list of them (1113), the hub's, said to every workspace's pages as it changes.
 */
export const FEED_SAYS = ['peers', 'backups', 'downloads', 'notifications'] as const;
export type FeedTopic = (typeof FEED_SAYS)[number];

/** What the host says of files that changed (0204). */
export interface FilesChanged {
  type: 'files';
  at: string;
  /** Paths from the top (files and folders), or null: any may have changed. */
  paths: string[] | null;
}

export interface ChangeFeedOptions {
  /** Whether a token given (the first message's, or the upgrade's bearer token) is the workspace's. */
  allowed(token: string | null): boolean;
  /** Told of each topic said changed, a page listening or not: what the host itself works out from it. */
  told?(what: FeedTopic): void;
  /** How long a burst of changes is gathered before it is said. */
  gatherMs?: number;
  /** How often a page is told the host is there (and a page that did not answer the last time let go of). */
  aliveMs?: number;
  /** How long a page has to give its token. */
  tokenMs?: number;
}

/** More paths than this in one burst are said as "any" (null): the page asks for the list either way. */
const MOST_PATHS = 500;

export class ChangeFeed {
  private readonly server = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
  /** Pages let in, and whether each answered the last ping. */
  private readonly pages = new Map<WebSocket, { answered: boolean }>();
  /** Paths gathered for the next message; null once any may have changed. */
  private gathered: Set<string> | null = new Set();
  /** Whether files changed since the last message (gathered alone cannot say "any" from "none"). */
  private filesGathered = false;
  /** The other kinds of change gathered for the next messages (0622). */
  private readonly topics = new Set<FeedTopic>();
  private gathering: NodeJS.Timeout | null = null;
  private readonly alive: NodeJS.Timeout;
  private closed = false;

  constructor(private readonly o: ChangeFeedOptions) {
    this.alive = setInterval(() => this.beat(), o.aliveMs ?? 30_000);
    this.alive.unref();
  }

  /** How many pages are let in now. */
  get size(): number {
    return this.pages.size;
  }

  /** A WebSocket upgrade to the feed's path: taken, and the page let in once its token is given. */
  take(req: IncomingMessage, socket: Duplex, head: Buffer): boolean {
    if (this.closed) return false;
    const auth = req.headers.authorization;
    const byHeader = typeof auth === 'string' && auth.startsWith('Bearer ') && this.o.allowed(auth.slice(7));
    this.server.handleUpgrade(req, socket, head, (ws) => this.welcome(ws, byHeader));
    return true;
  }

  private welcome(ws: WebSocket, byHeader: boolean): void {
    if (this.closed) return void ws.terminate();
    ws.on('error', () => ws.terminate());
    if (byHeader) return this.letIn(ws);
    const late = setTimeout(() => ws.close(4401, 'No token'), this.o.tokenMs ?? 10_000);
    ws.once('message', (data, binary) => {
      clearTimeout(late);
      let token: unknown = null;
      try {
        token = binary ? null : (JSON.parse(String(data)) as { token?: unknown }).token;
      } catch { /* refused below */ }
      if (typeof token !== 'string' || !this.o.allowed(token)) return ws.close(4401, 'Unauthorized');
      this.letIn(ws);
    });
    ws.on('close', () => clearTimeout(late));
  }

  private letIn(ws: WebSocket): void {
    if (this.closed || ws.readyState !== ws.OPEN) return;
    const page = { answered: true };
    this.pages.set(ws, page);
    ws.on('pong', () => (page.answered = true));
    // Anything else a page says is passed over: it only listens.
    ws.on('message', () => undefined);
    ws.on('close', () => this.pages.delete(ws));
    ws.send(JSON.stringify({ type: 'ready', says: FEED_SAYS }));
  }

  /** Files changed (null: any may have): said to every page, gathered with others that come within a moment. */
  changed(paths: readonly string[] | null): void {
    if (this.closed || (paths && !paths.length)) return;
    this.filesGathered = true;
    if (!paths) this.gathered = null;
    else if (this.gathered) {
      for (const p of paths) this.gathered.add(p);
      if (this.gathered.size > MOST_PATHS) this.gathered = null;
    }
    this.gather();
  }

  /**
   * The workspace's devices and people, your backups or the downloads changed (0622): said to every page, once for a
   * burst, for those showing them to read them again. Nothing gathered while no page listens: one that comes reads them.
   */
  told(what: FeedTopic): void {
    if (this.closed) return;
    this.o.told?.(what);
    if (!this.pages.size) return;
    this.topics.add(what);
    this.gather();
  }

  private gather(): void {
    this.gathering ??= setTimeout(() => this.say(), this.o.gatherMs ?? 100);
  }

  private say(): void {
    this.gathering = null;
    const paths = this.gathered ? [...this.gathered].sort() : null;
    const files = this.filesGathered;
    const topics = [...this.topics];
    this.gathered = new Set();
    this.filesGathered = false;
    this.topics.clear();
    if (!this.pages.size) return;
    const texts = [
      ...(files ? [JSON.stringify({ type: 'files', at: new Date().toISOString(), paths } satisfies FilesChanged)] : []),
      ...topics.map((type) => JSON.stringify({ type })),
    ];
    for (const ws of this.pages.keys()) if (ws.readyState === ws.OPEN) for (const text of texts) ws.send(text);
  }

  /** Your settings changed (0205): said to every page at once, for it to ask the hub for them again. */
  youChanged(): void {
    if (this.closed || !this.pages.size) return;
    const text = JSON.stringify({ type: 'you' });
    for (const ws of this.pages.keys()) if (ws.readyState === ws.OPEN) ws.send(text);
  }

  /**
   * A component's host half tells its client halves something about no document in particular (0305: a folder made a
   * document set, a folder's set moved; 0298: its part for the person, a device synced): said to every page at once, as it may be showing that component's folder view
   * or page with no document open, and a room reaches only pages with one.
   */
  feature(feature: string, message: Json): void {
    if (this.closed || !this.pages.size) return;
    const text = JSON.stringify({ type: 'feature', feature, message });
    for (const ws of this.pages.keys()) if (ws.readyState === ws.OPEN) ws.send(text);
  }

  /** Each page told the host is there; one that did not answer the ping before is gone (a network that dropped it). */
  private beat(): void {
    for (const [ws, page] of this.pages) {
      if (!page.answered) {
        ws.terminate();
        this.pages.delete(ws);
        continue;
      }
      page.answered = false;
      ws.ping();
      ws.send('{"type":"alive"}');
    }
  }

  /** Every page let go of (they come again, to whatever host is there next). */
  close(): void {
    this.closed = true;
    clearInterval(this.alive);
    if (this.gathering) clearTimeout(this.gathering);
    for (const ws of this.pages.keys()) ws.terminate();
    this.pages.clear();
    for (const ws of this.server.clients) ws.terminate();
    this.server.close();
  }
}
