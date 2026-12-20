// What a hub hands its workspaces' hosts (hub.ts; 0497): a request under /w/<id>/… at the host's own path, and the
// WebSockets of its rooms and change feed, in this process, as if each had come to a port of the host's own; and the
// app's render page's socket (0300). One still opening is waited for (0103), a request's body held meanwhile for whoever
// may ask (0613 L3), and none is handed on once the hub closes.
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Socket } from 'node:net';
import { Readable } from 'node:stream';
import { RENDER_PAGE_PATH } from '@kuraa-writer/kernel/render-wire';
import { HOST_OPEN } from './http.js';
import { MAX_BODY, requestUrl, sameToken, send, tokenOf } from './http-core.js';
import { openPathOf } from './open-paths.js';
import { corsHeaders, upgradeAllowed, type RequestGate } from './origins.js';
import type { RenderPage } from './render-page.js';
import type { Entry, HubOptions } from './hub-types.js';
import type { HubProfile } from './hub-profile.js';
import type { KeptHost } from './host-start.js';

/**
 * What a workspace still opening answers before it has opened (its host told the hub it can): what is read of it from
 * disk, for a page to draw as it starts (its workspace, its file list, a file's text). The rest waits for it to open.
 */
const EARLY = new Set(['/api/workspace', '/api/tree', '/api/files']);

/** What handing on is given of the hub. */
export interface HubPassPort {
  readonly o: Pick<HubOptions, 'hosts'>;
  /** What kind of hub (hub-profile.ts): a headless one hands on no WebSocket, nor waits for an opening to. */
  readonly profile: Pick<HubProfile, 'headless'>;
  /** The access code, which a workspace's host asks too. */
  readonly token: string;
  /** Who may talk to it from a web page (origins.ts). */
  readonly gate: RequestGate;
  /** Where its renders' programs run, where they run in the app's render page (0300). */
  readonly renderPage: RenderPage | null;
  /** The workspaces' hosts open now, by id. */
  readonly hosts: ReadonlyMap<string, KeptHost>;
  /** Why a workspace on the list is not open: in full to the hub's owner, else its kind alone (errorKindOf). */
  error(id: string): string | undefined;
  /** The same, its kind alone, for a request without the access code. */
  errorKind(id: string): string | undefined;
  /** The workspaces on its list. */
  entries(): Entry[];
  /** A workspace's host that answers what is read from disk while it opens (EARLY): told the hub so as it opened. */
  early(id: string): { answer(req: IncomingMessage, res: ServerResponse): void } | undefined;
  /** Once a workspace opening answers what is read from disk (early), or has opened, or could not. */
  whenEarly(id: string): Promise<void>;
  /** A page's own workspace, its file list asked for (`?shown=1`): opened now if it waits its turn, and first the next time the hub starts. */
  shown(id: string): void;
  /** Opening, at start or as it is copied here: what is handed on waits for it. */
  openingWait(id: string): Promise<void> | undefined;
  /** The hub closing: nothing handed on. */
  closing(): boolean;
}

export class HubPass {
  constructor(private readonly p: HubPassPort) {}

  /** WebSockets handed to workspaces, and those waiting for theirs to open: closed with the hub (the server does not track them). */
  readonly sockets = new Set<Socket>();

  /** Hand a request to a workspace's host, in this process (0497): at its own path, as if it had come to its port. */
  pass(req: IncomingMessage, res: ServerResponse, id: string, path: string): void {
    const h = this.p.hosts.get(id);
    // A path that is no URL's ('//', '//['): handed on as it is, for its host to answer 400 (nothing thrown here).
    const asked = URL.canParse(path, 'http://hub') ? new URL(path, 'http://hub') : null;
    // Noted only for whoever may ask (the token checked here first, as the host checks it): a request anyone can make
    // (a web page's <img src>) neither writes the note nor gives a workspace its turn.
    if (req.method === 'GET' && asked?.pathname === '/api/tree' && asked.searchParams.get('shown') === '1' && sameToken(tokenOf(req), this.p.token)) this.p.shown(id);
    // Still opening, and already answering what is read from disk (EARLY): handed on now; its host checks the token.
    const early = !h && req.method === 'GET' && asked && EARLY.has(asked.pathname) ? this.p.early(id) : undefined;
    if (early) {
      req.url = path;
      return early.answer(req, res);
    }
    // Still opening (0103): handed on once the workspace has opened, or told why it could not. Its body read meanwhile
    // and handed on whole, in a request of its own (heldRequest): under Bare (a phone's host, 0275) a request no one
    // reads as it ends is let go of, and whoever reads it after never hears it end.
    const opening = this.p.openingWait(id);
    if (!h && opening) {
      // Held only for whoever may ask (0613 L3): the token checked first, as the workspace's host checks it (its token
      // is the hub's), of all but what it answers without (HOST_OPEN, 0792 A5); and no more held than a request may send (MAX_BODY).
      const at = asked?.pathname ?? path;
      const git = at === '/git' || at.startsWith('/git/');
      if (!openPathOf(HOST_OPEN, req.method ?? 'GET', at, { req, res, clients: this.p.o.hosts?.clients }) && !sameToken(tokenOf(req, { git }), this.p.token)) {
        corsHeaders(req, res, this.p.gate);
        if (git) res.setHeader('www-authenticate', 'Basic realm="kuraa"');
        return send(res, 401, { error: 'Unauthorized' });
      }
      const tooLarge = () => {
        res.setHeader('connection', 'close');
        send(res, 413, { error: 'Request too large' });
        res.once('finish', () => req.destroy());
      };
      if (Number(req.headers['content-length'] ?? 0) > MAX_BODY) return tooLarge();
      const parts: Buffer[] = [];
      let size = 0;
      let over = false;
      req.on('data', (b: Buffer) => {
        if (over) return;
        size += b.length;
        if (size <= MAX_BODY) return void parts.push(b);
        over = true;
        parts.length = 0;
        tooLarge();
      });
      const body = new Promise<Buffer>((done) => {
        req.once('end', () => done(Buffer.concat(parts)));
        req.once('close', () => done(Buffer.concat(parts)));
      });
      // What it answers early (EARLY) handed on as soon as it does (0917: one asked for before it had begun to open).
      const ready = req.method === 'GET' && asked && EARLY.has(asked.pathname) ? Promise.race([opening, this.p.whenEarly(id)]) : opening;
      return void Promise.all([ready, body]).then(([, b]) => {
        if (!over && !res.destroyed) this.pass(heldRequest(req, b), res, id, path);
      });
    }
    // Not the hub's (any longer: taken off, or left, since the page read the list): said so (noWorkspace), for the page
    // to read the list again, not to keep asking a workspace that is gone.
    if (!h) {
      const listed = this.p.entries().some((e) => e.id === id);
      // Why, in full only to whoever gave the access code (it names this computer's folders).
      const why = sameToken(tokenOf(req), this.p.token) ? this.p.error(id) : this.p.errorKind(id);
      return send(res, listed ? 503 : 404, { error: why ?? `No workspace ${id}`, ...(listed ? {} : { noWorkspace: true }) });
    }
    // The same request and answer: a client gone (a clone cancelled, a page left with a long poll open) is the
    // workspace's to hear, and its work for it (git's http-backend, a format service's poll) stops then.
    req.url = path;
    h.host.answer(req, res);
  }

  /** WebSockets (a workspace's rooms, its change feed): handed to its host, in this process (0497), at its own path. */
  upgrade(req: IncomingMessage, socket: Socket, head: Buffer): void {
    const url = requestUrl(req);
    if (!url) return void socket.destroy();
    // The app's render page (0300), let in by the access code it gives.
    if (url.pathname === RENDER_PAGE_PATH) {
      if (!this.p.renderPage || this.p.closing() || !upgradeAllowed(req, this.p.gate)) return void socket.destroy();
      return this.p.renderPage.take(req, socket, head);
    }
    const w = /^\/w\/([a-z0-9-]+)(\/.*)$/.exec(url.pathname);
    const h = w && this.p.hosts.get(w[1]!);
    // Still opening (0103): let in once it has opened. Kept with the others meanwhile, so that closing ends it: one
    // handed on after close() began would hold its host's closing, and with it the hub's, until the page let go (a server device
    // started again as a browser signed in, its request waiting with it: 0174).
    const opening = w && !h && !this.p.profile.headless ? this.p.openingWait(w[1]!) : undefined;
    if (opening && !this.p.closing()) {
      this.sockets.add(socket);
      // A client gone while it waits: no one else listens for its error yet.
      socket.on('error', () => socket.destroy());
      return void opening.then(() => {
        this.sockets.delete(socket);
        if (!socket.destroyed) this.upgrade(req, socket, head);
      });
    }
    // A server is headless (0099): no rooms for anyone. Nor a hub closing.
    if (this.p.profile.headless || this.p.closing() || !h || !upgradeAllowed(req, this.p.gate)) return void socket.destroy();
    this.sockets.add(socket);
    socket.once('close', () => this.sockets.delete(socket));
    req.url = `${w[2]}${url.search}`;
    h.host.take(req, socket, head);
  }

  /** The hub closing: every WebSocket handed on, or waiting, closed. */
  closeSockets(): void {
    for (const s of this.sockets) s.destroy();
    this.sockets.clear();
  }
}

/**
 * A request whose body was read while its workspace opened (0103), made again for the workspace's host to read: its
 * method, headers and socket, its body whole. What a host reads of a request (`for await`, a pipe, `data`) it reads of
 * this; its client gone, it hears from the answer, as ever.
 */
function heldRequest(req: IncomingMessage, body: Buffer): IncomingMessage {
  return Object.assign(Readable.from(body.length ? [body] : []), {
    method: req.method,
    url: req.url,
    headers: req.headers,
    rawHeaders: req.rawHeaders,
    httpVersion: req.httpVersion,
    socket: req.socket,
    complete: true,
    aborted: false,
  }) as unknown as IncomingMessage;
}
