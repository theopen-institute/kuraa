// The host's HTTP API (api.ts's): a workspace's host, asked over HTTP, and its change feed over a WebSocket.
import type { ChunkRef } from '@kuraa-writer/run-kit';
import { askAgain } from './askAgain.js';
import { inLane } from './openingLane.js';
import { lastOr } from './lastAnswers.js';
import { ACCOUNT_GRANT_HEADER, identityHeaders, identityLineFor } from './identityLine.js';
import { ASKED_BY, ROUTE_ERRORS, RouteError, codeOfStatus, failureOf, isBytes, isStream, pathWith, queryString, type FeatureSettings, type Json, type RouteDef, type RouteErrorCode, type StreamLine } from '@kuraa-writer/feature-kit';
import { ACCESS, ACCOUNT, addressOf, BACKUPS, CREDENTIALS, DRAWINGS, FEATURES, FILES, HISTORY, LANGUAGES, OPENING, OUTSIDE_LINKS, PAIRING, PEERS, PERSON, RENDERS, RUNS, STYLES, THEMES, TOOLS, WORKSPACE, WRITING, type AccountAskFor, type AccountGrant, type Asker, type CoreInput, type CoreInputOptional, type CoreReply, type CoreRoute, type KeptDrawing, type OutsideLinkView, type ParametersChange, type RenderFormat, type RenderState, type RunRequest } from '@kuraa-writer/core-routes';

import type { SentComment } from '@kuraa-writer/page-kit';

/** Your backups as each kind's (0422): a kind as a sync was, its backups its targets. */

/**
 * What the client's calls throw (0831 L8): one class, whether a core route was asked (a workspace's host's, a hub's) or a
 * feature's own. A feature-kit RouteError, its code and status as the host answered: the one shape
 * (`{ error, code, kind? }`, 1000 K7) or a core route's (`{ error, kind? }`) read alike (failureOf); status 0 and `unavailable` where
 * the host could not be reached. `body`: the whole answer, where it says more than its message (its `kind`, `onlyHere`,
 * `notRepository`, …).
 */
export class ApiError extends RouteError {
  constructor(status: number, message: string, readonly body?: unknown, code: RouteErrorCode = status === 0 ? 'unavailable' : codeOfStatus(status)) {
    super(code, message, status);
  }

  /** A host's answer that was not ok, as it came: its status, and what came with it (none where it was not JSON). */
  static of(status: number, body: unknown, statusText: string): ApiError {
    const said = failureOf(status, body ?? null, statusText || `The host answered ${status}`);
    return new ApiError(status, said.message, body, said.code);
  }
}

/** Where the host says a file it no longer has went (`FileWent`, 1125), where it does. */
export const wentOf = (e: unknown): { to: string | null } | null => (e instanceof ApiError ? (e.body as { went?: { to: string | null } } | undefined)?.went ?? null : null);

/** The host not reached at all (0): said as every call says it. */
const unreached = (baseUrl: string, err: unknown) => new ApiError(0, `Cannot reach the host at ${baseUrl}: ${(err as Error).message}`);

/** An answer's JSON; cut off on its way, the host not reached, as before it began. */
const jsonOf = (baseUrl: string, res: Response): Promise<unknown> =>
  res.json().catch((e: Error) => {
    throw e instanceof SyntaxError || e.name === 'AbortError' ? e : unreached(baseUrl, e);
  });

/**
 * A stream's chunks as they come (0907): a line of JSON each (`StreamLine`), read from the response as it arrives, on
 * every device alike (the page reaches its host by fetch everywhere, a phone's on loopback). Its failure on the way is
 * thrown as an ApiError, as a failure before it would have been; one stopped short, as `failed`. Left before its end
 * (the loop broken, the page's signal aborted), the response is cancelled, which aborts the handler's signal.
 */
async function* streamed(res: Response, baseUrl: string): AsyncGenerator<unknown> {
  const reader = res.body?.getReader();
  const decoder = new TextDecoder();
  let held = '';
  let over = false;
  try {
    for (;;) {
      let done: boolean;
      try {
        if (reader) {
          const got = await reader.read();
          done = got.done;
          held += got.done ? decoder.decode() : decoder.decode(got.value, { stream: true });
        } else {
          // A body this engine cannot read as it comes: read whole, its chunks given at its end.
          held = await res.text();
          done = true;
        }
      } catch (e) {
        if ((e as Error).name === 'AbortError') throw e;
        throw unreached(baseUrl, e);
      }
      for (let nl = held.indexOf('\n'); nl >= 0; nl = held.indexOf('\n')) {
        const text = held.slice(0, nl).trim();
        held = held.slice(nl + 1);
        if (!text) continue;
        let line: StreamLine;
        try {
          line = JSON.parse(text) as StreamLine;
        } catch {
          throw new ApiError(200, 'The stream sent a line that is not JSON', undefined, 'failed');
        }
        if ('end' in line) {
          over = true;
          return;
        }
        if ('error' in line) {
          over = true;
          throw ApiError.of(ROUTE_ERRORS[line.code as keyof typeof ROUTE_ERRORS] ?? 500, line, '');
        }
        yield line.chunk;
      }
      if (done) break;
    }
    over = true;
    throw new ApiError(200, 'The stream stopped before its end', undefined, 'failed');
  } finally {
    if (!over) await reader?.cancel().catch(() => undefined);
  }
}

/** What a core route is asked with (`call`): its params, query, body and signal, as its definition says; none where it needs none. */
export type CallInput<D extends CoreRoute> = CoreInputOptional<D> extends true ? [CoreInput<D>?] : [CoreInput<D>];

/**
 * What an area of a hub's API (hubServers.ts and the others HubApi is made of) asks the hub by: HubApi's own `call`, each
 * route asked as its definition says (0831 L8: core-routes' HUB_*).
 */
export interface HubAsk {
  call<D extends CoreRoute>(def: D, ...input: CallInput<D>): Promise<CoreReply<D>>;
}

/**
 * Whom the file tree's changes are credited to (0902): files made, moved, deleted and put back, each commit naming the
 * person, as every other change made in the app does; without it, git's author for the device alone. Said once by the
 * window, whose person it is (App.vue); none where no window says.
 */
let credited: () => Asker | null = () => null;
export function creditChangesTo(who: () => Asker | null): void {
  credited = who;
}

/** How long a reading on its way is shared with whoever asks the same (HostApi.call): after it, asked afresh. */
export const SHARED_FOR_MS = 10_000;

/** The same in a query, for a delete, which has no body. */
function creditedQuery(): { by?: string; email?: string } {
  const who = credited();
  return who?.name ? { by: who.name, email: who.email } : {};
}

export class HostApi {
  /** `onGone`: told as the hub answers that this workspace is not one of its (any longer), so its list is read again. */
  constructor(readonly baseUrl: string, protected readonly token: string, private readonly onGone?: () => void) {}

  get collabUrl(): string {
    return this.baseUrl.replace(/\/$/, '').replace(/^http/, 'ws') + '/collab';
  }

  /**
   * The workspace's change feed (0204, changes.ts): a WebSocket of its own beside the rooms', the token its
   * first message (no page can set a WebSocket's headers).
   */
  changesSocket(): WebSocket {
    const ws = new WebSocket(this.baseUrl.replace(/\/$/, '').replace(/^http/, 'ws') + '/changes');
    ws.addEventListener('open', () => ws.send(JSON.stringify({ token: this.token })), { once: true });
    return ws;
  }

  protected async req(path: string, init: RequestInit = {}): Promise<Response> {
    let res: Response;
    try {
      res = await inLane(this.baseUrl, init.method ?? 'GET', path, () => fetch(this.baseUrl.replace(/\/$/, '') + path, {
        ...init,
        headers: { authorization: `Bearer ${this.token}`, 'content-type': 'application/json', ...(init.headers ?? {}) },
      }));
    } catch (err) {
      throw unreached(this.baseUrl, err);
    }
    if (!res.ok) {
      let body: unknown;
      try {
        body = await res.json();
      } catch { /* not JSON */ }
      const headers = (init.headers ?? {}) as Record<string, string>;
      const again = await this.recovered(res, body, headers, (h) => this.req(path, { ...init, headers: h }));
      if (again) return again;
      throw ApiError.of(res.status, body, res.statusText);
    }
    return res;
  }

  /**
   * What every request here does with an answer that is not ok, however it was asked (req; a feature's route; a shown
   * type's service's, 1000 K7): an act needing your identity's key asked for its line, then asked again with it, once
   * (`ask`, given the headers to ask with); a workspace the hub no longer has told to its list (`onGone`). The answer asked
   * again, or null where it is not. `body`: what came with the answer (read already).
   */
  private async recovered(res: Response, body: unknown, headers: Record<string, string>, ask: (headers: Record<string, string>) => Promise<Response>): Promise<Response | null> {
    // An act needing your identity's key, kept nowhere here (0454). Where a server keeps your identity (0611), your
    // passkey on its page instead (0643), for the server to sign the act (0702).
    if (res.status === 428 && (body as { needIdentity?: unknown } | undefined)?.needIdentity === true && !headers[ACCOUNT_GRANT_HEADER]) {
      const msg = ApiError.of(res.status, body, res.statusText).message;
      const account = await this.serverAccount().catch(() => null);
      // The act the server is to sign, as the host named it (0702): its page shows it as your passkey approves it.
      const act = (body as { act?: unknown }).act;
      const given = await identityLineFor(msg, this.baseUrl, account, (o) => this.accountAsk({ ...o, ...(act && typeof act === 'object' ? { act: act as Record<string, unknown> } : {}) }).catch((e: Error) => e.message));
      if (given) return ask({ ...headers, ...identityHeaders(given) });
    }
    if (res.status === 404 && (body as { noWorkspace?: unknown } | undefined)?.noWorkspace === true) this.onGone?.();
    return null;
  }

  /**
   * A core route asked as its definition says (0831 R10e): its params in its path, its query, its body as JSON (or
   * bytes, as their type says, else as bytes); its reply as JSON, the response itself where it is bytes, nothing where
   * it says none. Fails as every request here does (req); a reading of this device's own host, only once it was asked
   * again for a while (1153).
   */
  protected call<D extends CoreRoute>(def: D, ...[input]: CallInput<D>): Promise<CoreReply<D>> {
    const { signal } = (input ?? {}) as { signal?: AbortSignal };
    return askAgain(this.baseUrl, def.method, () => this.callOnce(def, ...([input] as CallInput<D>)), signal);
  }

  /** The same asked once, failing at once: for what asks whether the host is there. */
  private callOnce<D extends CoreRoute>(def: D, ...[input]: CallInput<D>): Promise<CoreReply<D>> {
    // A reading asked again while the same one is on its way shares its answer, each its own copy (0911): a page's
    // parts starting together ask for the same thing, and on a slow line each asking costs a round trip. Anything
    // else asked forgets those on their way, as it may change what they would say.
    if (def.method !== 'GET') this.reading.clear();
    else if (def.reply && !isBytes(def.reply) && !(input as { signal?: AbortSignal } | undefined)?.signal) {
      const key = addressOf(def, (input ?? {}) as { params?: Record<string, string>; query?: unknown });
      const on = this.reading.get(key);
      // One on its way for long is shared no further (0985): were it never answered, nothing that asks the same would
      // ever be either (the file list, a workspace's link), until the page was loaded anew. It is asked afresh.
      if (on && Date.now() - on.since < SHARED_FOR_MS) return on.asked.then((r) => structuredClone(r) as CoreReply<D>);
      const asked = this.sent(def, input).finally(() => { if (this.reading.get(key)?.asked === asked) this.reading.delete(key); });
      this.reading.set(key, { asked, since: Date.now() });
      return asked as Promise<CoreReply<D>>;
    }
    return this.sent(def, input);
  }

  private readonly reading = new Map<string, { asked: Promise<unknown>; since: number }>();

  /**
   * The change feed said something changed (1000 A4): the readings on their way are shared no further, as a change
   * made here forgets them (call). One asked because of it (the file list, its devices and people, your backups) is
   * then asked afresh, not given an answer the host began before the change and may have read before it.
   */
  changeHeard(): void {
    this.reading.clear();
  }

  private async sent<D extends CoreRoute>(def: D, input: CallInput<D>[0]): Promise<CoreReply<D>> {
    const i = (input ?? {}) as { params?: Record<string, string>; query?: unknown; body?: unknown; signal?: AbortSignal };
    const bytes = isBytes(def.body) ? (i.body as Blob | Uint8Array<ArrayBuffer>) : undefined;
    const res = await this.req(addressOf(def, i), {
      ...(def.method === 'GET' ? {} : { method: def.method }),
      ...(bytes ? { body: bytes, headers: { 'content-type': (bytes instanceof Blob && bytes.type) || 'application/octet-stream' } } : i.body !== undefined ? { body: JSON.stringify(i.body) } : {}),
      ...(i.signal ? { signal: i.signal } : {}),
    });
    if (isBytes(def.reply)) return res as CoreReply<D>;
    if (!def.reply) return undefined as CoreReply<D>;
    return (await jsonOf(this.baseUrl, res)) as CoreReply<D>;
  }

  /**
   * A question of the page's first screen (1100): answered from what the page last had of it, the first time it asks, and
   * asked all the same (lastAnswers.ts).
   */
  protected first<D extends CoreRoute>(def: D, ...[input]: CallInput<D>): Promise<CoreReply<D>> {
    const at = this.baseUrl.replace(/\/$/, '') + addressOf(def, (input ?? {}) as { params?: Record<string, string>; query?: unknown });
    return lastOr(at, () => this.call(def, ...([input] as CallInput<D>)));
  }

  workspace() { return this.first(WORKSPACE.info); }
  /** How the page's start went, for the host's log (0981): its steps in milliseconds from `origin`, when it began to load. */
  async started(origin: number, marks: Record<string, number>) { await this.call(WORKSPACE.started, { body: { origin, marks } }); }
  /** Rename the workspace for everyone (0061): committed, and synced to every device. */
  async renameWorkspace(name: string, by: { name: string; email: string }) {
    return (await this.call(WORKSPACE.rename, { body: { name, by } })).name;
  }
  /** How the workspace behaves, changed for everyone (0878, 1154): what is given of it. */
  async setParameters(set: ParametersChange, by: Asker) { return (await this.call(WORKSPACE.parameters, { body: { set, by } })).parameters; }
  /** `shown`: the page's own workspace's, which its hub opens first the next time it starts. */
  tree(shown = false) { return shown ? this.first(FILES.tree, { query: { shown: '1' } }) : this.call(FILES.tree, { query: {} }); }
  /** A folder's order (0093): its files' and folders' names as arranged ('' the top level; none: by name). */
  /** A document's header fields set, open or not (0096). */
  setHeader(path: string, fields: Record<string, unknown>, by: Asker) { return this.call(FILES.header, { body: { path, fields, by } }); }
  setOrder(folder: string, names: string[]) { return this.call(FILES.order, { body: { folder, names } }); }
  /** A folder's icon (1131); null: none. */
  setFolderIcon(folder: string, icon: string | null) { return this.call(FILES.folderIcon, { body: { folder, icon } }); }
  /** A file's fields wherever it keeps them (0766): its header's, its own properties, or beside it; as YAML. */
  fields(path: string) { return this.call(FILES.fields, { query: { path } }); }
  /** A file's fields set (`text`: YAML, null for none), every one it had replaced, where it keeps them (not a header's). */
  setFields(path: string, text: string | null, by: Asker | null) { return this.call(FILES.setFields, { body: { path, text, ...(by ? { by } : {}) } }); }
  /** A file's or folder's permissions (0069). */
  permissions(path: string) { return this.call(ACCESS.permissions, { query: { path } }); }
  /** Say a file's or folder's permissions: who may change it, who reads it (null: as its folder says; omitted: as it is). */
  setPermissions(path: string, change: { write?: string[] | null; read?: string[] | null }) { return this.call(ACCESS.setPermissions, { body: { path, ...change } }); }
  /** A file's pages published (0268). */
  publications(path: string) { return this.call(ACCESS.publications, { query: { path } }); }
  /** Publish a file as it is now; `update`: a page of it, shown as the file is now instead, at the same link. */
  publish(path: string, update?: string) { return this.call(ACCESS.publish, { body: { path, ...(update ? { update } : {}) } }); }
  /** Take a page away, for good. */
  unpublish(path: string, id: string) { return this.call(ACCESS.unpublish, { query: { path, id } }); }
  /** A document's room; with `draft`, one with no file yet may open, empty (0097) or as its folder's template begins it for whoever makes it, today (0211). */
  room(path: string, draft: { name: string; date: string } | null = null) { return this.call(WORKSPACE.room, { query: { path, ...(draft ? { draft: '1' as const, ...draft } : {}) } }); }
  /**
   * A file's text; refused (404) where there is no such file. Asked `if-any`, so a file not there (often: a bibliography
   * not made yet) is said as nothing there (204), not as a failure in the page's console; an older host's 404 is as before.
   */
  async fileText(path: string) {
    const res = await this.call(FILES.text, { query: { path, 'if-any': '1' } });
    if (res.status === 204) throw new ApiError(404, 'No such file');
    return res.text();
  }
  /** A workspace file as it is (an image to show), with its type. */
  async rawFile(path: string, signal?: AbortSignal) { return (await this.call(WRITING.raw, { query: { path }, ...(signal ? { signal } : {}) })).blob(); }
  /**
   * A shown type's service's route (0219): /api/formats/<type>/<path>, the body JSON with who asks. The host's answer
   * whatever its status (the view says what went wrong), once what every request here does with one not ok is done
   * (recovered: asked again with your identity's line, a workspace gone told); throws only where the host cannot be reached.
   */
  async formatRequest(type: string, method: 'GET' | 'POST', path: string, o: { query?: Record<string, string | number>; body?: unknown; by?: { name: string; email: string; color?: string }; signal?: AbortSignal } = {}): Promise<Response> {
    const q = o.query ? `?${new URLSearchParams(Object.entries(o.query).map(([k, v]) => [k, String(v)]))}` : '';
    const ask = async (headers: Record<string, string>): Promise<Response> => {
      let res: Response;
      try {
        res = await fetch(`${this.baseUrl.replace(/\/$/, '')}/api/formats/${encodeURIComponent(type)}/${path}${q}`, {
          method,
          signal: o.signal,
          headers: { authorization: `Bearer ${this.token}`, ...(method === 'POST' ? { 'content-type': 'application/json' } : {}), ...headers },
          ...(method === 'POST' ? { body: JSON.stringify({ body: o.body ?? null, by: o.by ?? null }) } : {}),
        });
      } catch (err) {
        if ((err as Error).name === 'AbortError') throw err;
        throw unreached(this.baseUrl, err);
      }
      // What came with one not ok read from a copy: the answer itself is the view's to read.
      if (res.ok || (res.status !== 428 && res.status !== 404)) return res;
      const body = await res.clone().json().catch(() => undefined);
      return (await this.recovered(res, body, headers, ask)) ?? res;
    };
    return askAgain(this.baseUrl, method, () => ask({}), o.signal);
  }
  /** Keep an image beside a document (in images/ next to it); its path, and its address relative to the document. */
  uploadImage(doc: string, name: string, image: Blob, by: { name: string; email: string }) {
    return this.call(WRITING.image, { query: { doc, name, by: by.name, email: by.email }, body: image });
  }
  /** Keep a file of any kind with a document, as one of its own (1111); its path, and its address relative to the document. */
  addOwnFile(doc: string, name: string, file: Blob, by: { name: string; email: string }) {
    return this.call(WRITING.ownFile, { query: { doc, name, by: by.name, email: by.email }, body: file });
  }
  /** Keep an image in a folder ('' the top) as a file of its own (0209); its path, and whether the same image was there already. */
  addFolderImage(folder: string, name: string, image: Blob, by: { name: string; email: string }) {
    return this.call(WRITING.folderImage, { query: { folder, name, by: by.name, email: by.email }, body: image });
  }
  /**
   * Keep files of any kind in a folder ('' the top) as they are (0297, 0301), in one commit: each at its path under the
   * folder (a dropped folder's files with its names, '/' between). Sent as the host reads them: a line saying each one's
   * path and size, then their bytes; `folders`, empty folders to make there too (a dropped folder's, its names' paths).
   * Each added (or there already), and each left out, with why.
   */
  addFolderFiles(folder: string, files: { path: string; file: Blob }[], by: { name: string; email: string }, folders: string[] = []) {
    const head = `${JSON.stringify({ files: files.map((f) => ({ path: f.path, size: f.file.size })), ...(folders.length ? { folders } : {}) })}\n`;
    return this.call(WRITING.folderFiles, { query: { folder, by: by.name, email: by.email }, body: new Blob([head, ...files.map((f) => f.file)]) });
  }
  /** How a workspace file would be opened in this computer's own app (0301): in its app, or its folder shown (one that would run). */
  openFileHow(path: string) { return this.call(OPENING.how, { query: { path } }); }
  /** Open a workspace file in this computer's own app for its kind, or show it in its folder (0301). */
  openFile(path: string, copy?: string) { return this.call(OPENING.open, { query: copy ? { copy } : { path } }); }
  /** A file that is not the workspace's (1152: a PDF of a library) kept as a copy on this computer: what the calls about opening one take as `copy`. */
  copyToOpen(name: string, data: Blob | Uint8Array<ArrayBuffer>) { return this.call(OPENING.copy, { query: { name }, body: data as Blob }).then((r) => r.copy); }
  /**
   * Open in… (0527): how it would be opened, and the apps on this computer that open it, the default first; `chooser`
   * where the system shows its own instead (Windows), `others` where the other apps installed can be listed.
   */
  openWithApps(path: string, copy?: string) { return this.call(OPENING.how, { query: { ...(copy ? { copy } : { path }), apps: '1' } }); }
  /** Every app installed on this computer (1131: Other app…). */
  allApps(path: string, copy?: string) { return this.call(OPENING.how, { query: { ...(copy ? { copy } : { path }), apps: 'all' } }).then((r) => r.apps ?? []); }
  /** The file opened in one of those apps (its id), or `chooser`, the system's own Open with dialog (0527). */
  openFileWith(path: string, app: string, copy?: string) { return this.call(OPENING.open, { query: { ...(copy ? { copy } : { path }), app } }); }
  /** A text open here written to its file now, before the file is handed to another app (0527). */
  async writeOpen(path: string) { await this.call(OPENING.writeOpen, { query: { path } }); }
  /** A file or folder dragged out of the page into another app (0469): where it is on this computer, its open texts written first. */
  dragOut(path: string) { return this.call(OPENING.dragOut, { query: { path } }).then((r) => r.path); }
  /** A file, a folder or the whole workspace ('') shown in this computer's file manager, chosen there (0768); its open texts written first. */
  async reveal(path: string) { await this.call(OPENING.reveal, { query: { path } }); }
  /** How much the workspace's history takes on the host's computer, in bytes (0108). */
  storage() { return this.call(HISTORY.storage); }
  /** Who made a commit, and when (ISO). */
  commitInfo(hash: string) { return this.call(HISTORY.commit, { params: { hash } }); }
  /** A new folder; `private` (1111): what is made in it read by its maker alone, as a private file is. */
  createFolder(path: string, o: { private?: boolean } = {}) { return this.call(FILES.folder, { body: { path, ...(o.private ? { private: true as const } : {}), by: credited() } }); }
  /** Text added at a document's end, a paragraph of its own (0391: a `kuraa://add` link); made where it is not there. */
  appendToFile(path: string, text: string, by: Asker | null = credited()) { return this.call(FILES.append, { body: { path, text, by } }); }
  /** A new file; `private` (0687): read by its maker alone (and the owner, who reads everything: 0110). */
  createFile(path: string, content = '', o: { private?: boolean } = {}) { return this.call(FILES.create, { body: { path, content, ...(o.private ? { private: true as const } : {}), by: credited() } }); }
  /** Rename or move a file or folder; for a document, `title` also gives it a new title (`to` may then equal `from`). */
  /** Whether other devices' work is still coming in (1156); no, where the host cannot say. */
  arriving() { return this.call(FILES.arriving).then((r) => r.arriving, () => false); }
  /** Files and folders copied into a folder ('' the top) of the workspace (1111): where each copy is. */
  copyFiles(paths: string[], folder: string) { return this.call(FILES.copy, { body: { paths, folder, by: credited() } }); }
  renameFile(from: string, to: string, title?: string) { return this.call(FILES.move, { body: { from, to, title, by: credited() } }); }
  /** Delete a file or folder; `undo`, what puts it back while the host holds it (0397), null where it could not. */
  deleteFile(path: string) { return this.call(FILES.delete, { query: { path, ...creditedQuery() } }); }
  /** A document deleted only if nothing is written in it (0682): `kept` where something is; neither where there is no file. */
  deleteIfUnwritten(path: string) { return this.call(FILES.delete, { query: { path, unwritten: '1', ...creditedQuery() } }); }
  /** A delete undone (0397): what it took away put back, by the `undo` it gave. */
  restoreDeleted(undo: string) { return this.call(FILES.restore, { body: { undo, by: credited() } }); }
  version(path: string | null, message: string) { return this.call(HISTORY.version, { body: { path, message } }); }
  history(path: string) { return this.call(HISTORY.commits, { query: { path } }).then((r) => r.commits); }
  /** The same, any file's, as it is (a picture's). */
  async bytesAt(commit: string, path: string, signal?: AbortSignal) { return (await this.call(HISTORY.textAt, { params: { commit }, query: { path }, ...(signal ? { signal } : {}) })).blob(); }
  /** A file shown as it is made what it was in a commit (1167); `was`, its path then. */
  restoreFile(commit: string, was: string, path: string) { return this.call(HISTORY.restore, { params: { commit }, body: { path, was, by: credited() } }); }
  async textAt(commit: string, path: string) { return (await this.call(HISTORY.textAt, { params: { commit }, query: { path } })).text(); }
  components() { return this.call(WORKSPACE.components); }
  /** Tools, and how each stands on the host's computer. */
  tools() { return this.call(TOOLS.list); }
  /** Start downloading a tool (or join its download); follow it with tools(). */
  downloadTool(id: string) { return this.call(TOOLS.download, { body: { id } }); }
  removeTool(id: string) { return this.call(TOOLS.remove, { body: { id } }); }
  peers() { return this.call(PEERS.status); }
  /** The same asked once: what the connection to the host is told by (navigation.ts's peersForLink), so said at once where it is lost. */
  peersNow() { return this.callOnce(PEERS.status); }
  peerLinks() { return this.call(PEERS.links).then((r) => r.links); }
  /** An invite link: for one person (`once`) or anyone, lasting `hours` (null: no expiry). Turns syncing on if it is not. */
  /** Who may change a file (0066). */
  access(path: string) { return this.first(ACCESS.file, { query: { path } }); }
  /** Whether you may make a file in a folder ('' the top), by the rules there (0508); a host from before says nothing: you may. */
  async mayMake(folder: string) { return (await this.call(ACCESS.mayMake, { query: { folder } })).may !== false; }
  /** Your changes that were not kept lately (1084), in every file. */
  notKept() { return this.call(ACCESS.notKept); }
  rules() { return this.call(ACCESS.rules); }
  /** What the workspace is made of, counted (0744): its owner's and admins'. */
  health() { return this.call(ACCESS.health); }
  historyFiles() { return this.call(ACCESS.historyFiles); }
  /** Make a clash's losing change again, on purpose, after both (0078). */
  redoClash(op: string) { return this.call(ACCESS.redo, { params: { op } }); }
  dismissClash(op: string) { return this.call(ACCESS.dismissClash, { params: { op } }); }
  /** Found a workspace from before 0066 again, as its owner (0078). */
  /** Who reads a file: everyone in the workspace (null), or an audience (people's IDs, `group:<name>`, `admins`) (0066). */
  setAudience(path: string, audience: string[] | null) { return this.call(ACCESS.audience, { body: { path, audience } }); }
  /** Say who may change a path (people's IDs, `group:<name>`, `admins`); none takes the rule away. */
  /** Yes, as a reader of a file in a sealed workspace, to whom its audience proposes (0073, step 2b). */
  agreeToReaders(path: string) { return this.call(ACCESS.agree, { body: { path } }); }
  /** No, as a reader of a file in a sealed workspace, to whom its audience proposes (0073, step 5). */
  declineReaders(path: string) { return this.call(ACCESS.decline, { body: { path } }); }
  /** Whether the owner reads everything, as a sealed workspace's rule (0073, step 5): the owner's. */
  setOwnerReads(on: boolean) { return this.call(ACCESS.ownerReads, { body: { on } }); }
  /** Private files sealed in a workspace not sealed (0938), or new ones no longer: the owner's. */
  setPrivateSealed(on: boolean) { return this.call(ACCESS.privateSealed, { body: { on } }); }
  /** Seal an unsealed workspace (0914): the owner's, for good. */
  seal() { return this.call(ACCESS.seal); }
  setRule(path: string, by: string[]) { return this.call(ACCESS.setRule, { body: { path, by } }); }
  /** Put someone in a group as admin or member, or take them out (null). */
  setGroupRole(group: string, who: string, role: 'admin' | 'member' | null) { return this.call(ACCESS.group, { params: { group }, body: { who, role } }); }
  /** Make someone of the workspace an admin or a member (an admin's to do, 0066). */
  setRole(id: string, role: 'admin' | 'member') { return this.call(PEERS.setRole, { params: { id }, body: { role } }); }
  /** Give the owner's role to someone in the workspace (the owner's to do, 0070). */
  orderHere(here: boolean, to?: string) { return this.call(PEERS.order, { body: { here, ...(to ? { to } : {}) } }); }
  /** Where the workspace can be taken back to (1020), and taking it back there. */
  beginAgain() { return this.call(PEERS.beginAgain); }
  makeOwner(id: string) { return this.call(PEERS.owner, { params: { id } }); }
  /** Take someone out of the workspace, with their devices (an admin's to do; or yourself). */
  /** Someone who lost their identity (`lost`) recognised in a new one already in (`id`), taking their place (0686). */
  recognise(id: string, lost: string) { return this.call(PEERS.continues, { params: { id }, body: { lost } }); }
  /** Say you are someone here (`lost`) who lost their identity (0689): an admin gives you their place. */
  removePerson(id: string, closeLinks?: boolean) { return this.call(PEERS.removePerson, { params: { id }, body: closeLinks ? { closeLinks } : undefined }); }
  /** Who can change the workspace as a whole (0508): everyone in it, or the people chosen (the rest reading only). */
  setChangers(to: 'everyone' | 'chosen') { return this.call(PEERS.changers, { body: { to } }); }
  /** Whether someone may change the workspace, or only read it (0508; an admin's to do). */
  setChanges(id: string, may: boolean) { return this.call(PEERS.changes, { params: { id }, body: { may } }); }
  /** `changes`: whether whoever joins may change the workspace, or only read it (0508); may, if not said. */
  /**
   * `place` (0738): whose place, of someone here who lost their identity, its holder is given as their join counts.
   * `owner` (0862): a claim made in its owner's place handed back to its holder, their new identity, as their join counts.
   */
  createLink(o: { hours: number | null; once: boolean; role?: 'admin' | 'member' | 'server'; changes?: boolean; place?: string; owner?: boolean }) { return this.call(PEERS.createLink, { body: o }); }
  revokeLink(id: string) { return this.call(PEERS.revokeLink, { params: { id } }); }
  /**
   * Show a pairing code (0171): an invite link made here; this device asking to be vouched for (0454: `device`), or to
   * keep your identity (`move`). Its id, its words, and when it ends.
   */
  offerPairing(kind: 'invite' | 'device' | 'move', line?: string) { return this.call(PAIRING.offer, { body: { kind, line } }); }
  /** A pairing code about to be asked for (0837): the host makes ready for it ahead, so the words come sooner. */
  async pairAhead(): Promise<void> { await this.call(PAIRING.ahead); }
  /** How a pairing code shown here is going. */
  pairingState(id: string) { return this.call(PAIRING.state, { params: { id } }).then((r) => r.state); }
  /** Stop showing a pairing code. */
  cancelPairing(id: string) { return this.call(PAIRING.cancel, { params: { id } }).then(() => undefined); }
  /** Remove a device from the workspace, for good (it keeps its copy). */
  /** Take a server out of the workspace, for good (0099): the owner's. */
  /** Take a server out (0099): invited back by a new link; `forGood` (its key lost or stolen), never with that key again. The owner's. */
  removeServer(key: string, forGood = false) { return this.call(PEERS.removeServer, { params: { key }, query: forGood ? { 'for-good': '1' } : {} }); }
  /** A device removed from the workspace; one of your own (0433). `closeLinks`: it may be in someone else's hands, so every invite link still open is closed too (0676). */
  removeDevice(key: string, closeLinks?: boolean) {
    return this.call(PEERS.removeDevice, { params: { key }, body: closeLinks ? { closeLinks } : undefined });
  }
  renameDevice(name: string) { return this.call(PEERS.rename, { body: { name } }); }
  /**
   * Found the workspace again (0688): in its owner's place, who lost their identity; or alone (0138, 0740), out of it
   * with no way back in or beginning it again as its owner (0712), a workspace of your own. This copy the one founded.
   */
  /** Claim ownership (0753): a fork of this copy, you its owner; `reclaims`, you say you are its owner under a new identity. */
  /** What claiming ownership here would do (0753), for its dialog. */
  claimPlan() { return this.call(PEERS.claim); }
  fork(o: { reclaims?: boolean; offer?: boolean } = {}) { return this.call(PEERS.fork, { body: o }); }
  /** What People proposes (0702, H5) done: spaces carried over, places given back. */
  acceptProposals() { return this.call(PEERS.proposals); }
  /** This device, the owner's, made the one that confirms changes to who is in (1013). */
  /**
   * Your personal backups of this workspace (0422), by their kind (the kinds the features on for you describe), and
   * whether this host keeps them: from `/api/backups`, in the shape each sync had before.
   */
  backups() { return this.call(BACKUPS.list); }
  /** Files deleted outside the app, many at once, held until you say whether they go for everyone (0821). */
  /** Many files deleted on other devices, put away here (0822), not yet seen; and one seen. */
  /** This device's history as last checked (0826): what could not be mended, if anything. */
  /** Them put back for everyone: those this person may change (0824). */
  /** Your answer to them: they go for everyone, or are put back as last saved. */
  /** A personal backup added, of a kind: kept in your settings for this workspace, on each of your computers. */
  addBackup(kind: string, target: string) { return this.call(BACKUPS.add, { body: { kind, target } }); }
  /** One removed; with `repository`, the repository Kuraa made for it deleted on its site first (0544). */
  removeBackup(name: string, repository = false) { return this.call(BACKUPS.remove, { params: { name }, query: repository ? { repository: '1' } : {} }); }
  /**
   * The person's credentials (0298): every one a component here asks for, whose account each reaches (never the
   * credential), and how it stands for sharing; with an address, the one by site for its site too (an online copy's).
   */
  credentials(url?: string) { return this.call(CREDENTIALS.list, { query: url ? { url } : {} }); }
  /** What was entered, checked by its component and kept on this computer. */
  /** In a server device (0587): one your computers share, as this browser opened it, kept there for that server only. */
  keepCredential(name: string, secret: string, user?: string) { return this.call(CREDENTIALS.keep, { body: { name, secret, ...(user ? { user } : {}) } }); }
  removeCredential(name: string) { return this.call(CREDENTIALS.remove, { query: { name } }); }
  /** On all your computers, or taken off them (0206); where its component asks first, allowed or not. */
  shareCredential(name: string, change: { on?: boolean; allow?: boolean }) { return this.call(CREDENTIALS.share, { body: { name, ...change } }); }
  /** A document's link to something outside the workspace (0191), and how it stands; null where it has none. */
  async outsideLink(path: string): Promise<OutsideLinkView | null> {
    const said = await this.call(OUTSIDE_LINKS.status, { query: { path } });
    return 'link' in said ? said.link : null;
  }
  /** A document unlinked: what it is linked to taken out of its header; the document stays, the workspace's own. */
  async unlinkOutside(path: string, by: { name: string; email: string }) {
    await this.call(OUTSIDE_LINKS.unlink, { body: { path, by } });
  }
  /** A link kept in step from another computer, kept in step from this one instead (by the feature whose it is: 0298). */
  async takeOverOutside(path: string, by: { name: string; email: string }) {
    await this.call(OUTSIDE_LINKS.takeOver, { body: { path, by } });
  }
  /** You on this computer (keys), where the host lets people using the app manage them (else a 404). */
  /** You on this computer, through the host; null where it is not the host's to manage (one open to the network). */
  person() { return this.call(PERSON.info).then((r) => r.person); }
  /** What this device signed (0743, step 5); null where its signer keeps no list. */
  personSigned() { return this.call(PERSON.signed).then((r) => r.signed); }
  revokeKey(key: string, elsewhere = false) { return this.call(PERSON.revoke, { body: { key, elsewhere } }); }
  createPerson(name: string) { return this.call(PERSON.create, { body: { name } }); }
  /** The device showing these words, asking to be yours (0454): what it is called and its key, for you to answer (0473 W4). */
  addDevice(words: string) { return this.call(PERSON.addDevice, { body: { line: words } }); }
  /** The device showing these words, asking to keep your identity (0454): what it is called, for you to answer (0473 W4). */
  moveIdentity(words: string) { return this.call(PERSON.move, { body: { line: words } }); }
  /** A device's request answered (0473 W4): yes, what it is called and its signing key once added (or moved to); no, `declined`. */
  answerAsking(asking: string, yes: boolean) { return this.call(PERSON.answer, { body: { asking, yes } }); }
  /** Keep your identity on this device alone (0454), moved to a key made here. */
  /** The server keeping your identity (0611), where one does; else null. */
  serverAccount() { return this.call(ACCOUNT.info).then((r) => r.account); }
  accountServer(server: string) { return this.call(ACCOUNT.server, { body: { server } }); }
  /** An ask for a server's page to approve by your passkey (0643): the page's address, the ask's id, and the server. */
  accountAsk(o: { server?: string; for: AccountAskFor; hash: string; act?: Record<string, unknown> }) { return this.call(ACCOUNT.ask, { body: o }); }
  accountPasscode(email: string) { return this.call(ACCOUNT.passcode, { body: { email } }); }
  accountConfirm(id: string, code: string) { return this.call(ACCOUNT.confirm, { body: { id, code } }); }
  accountSignIn(o: { server: string; grant: AccountGrant; again?: boolean }) { return this.call(ACCOUNT.signIn, { body: o }); }
  accountMoveIn(o: { server: string; grant: AccountGrant }) { return this.call(ACCOUNT.moveIn, { body: o }); }
  accountChangeEmail(o: { proof: string; grant: AccountGrant }) { return this.call(ACCOUNT.email, { body: o }); }
  accountPasskeys() { return this.call(ACCOUNT.passkeys); }
  accountPasskeyLink() { return this.call(ACCOUNT.passkeyLink, { body: {} }); }
  accountRemovePasskey(id: string, label: string) { return this.call(ACCOUNT.removePasskey, { body: { id, label } }); }
  accountMoveOut(grant: AccountGrant) { return this.call(ACCOUNT.moveOut, { body: { grant } }); }
  /** Your new name said by your identity (0578), asking that it is you. */
  sayName() { return this.call(PERSON.sayName); }
  confirmKey() { return this.call(PERSON.confirmKey); }
  recoveryLine() { return this.call(PERSON.recovery).then((r) => r.line); }
  recoverySaved() { return this.call(PERSON.recoverySaved); }
  /** Your backup key's X-Wing half named once (0806): with the recovery key pasted, or the one on this device. */
  nameBackupXwing(line?: string) { return this.call(PERSON.backupXwing, { body: line ? { line } : {} }); }
  /** The lost identity this one took the place of here (0752), or null. */
  succeeds() { return this.call(PERSON.succeeds).then((r) => r.succeeds); }
  previewRecovery(line: string) { return this.call(PERSON.recoverPreview, { body: { line } }); }
  recover(line: string, keep: string[], undo: string[] = []) { return this.call(PERSON.recover, { body: { line, keep, undo } }); }
  /** The credentials kept here, by component and account (0454): never the credential itself. */
  personCredentials() { return this.call(PERSON.credentials).then((r) => r.credentials); }
  /** A server made one of your devices by its address (0702): its link for a passkey there. */
  makeServerDevice(address: string) { return this.call(PERSON.serverDevice, { body: { address } }); }
  nameKey(key: string, name: string, server: string | null) { return this.call(PERSON.nameKey, { body: { key, name, server } }); }
  /** Sync; how many changes came in, and how many conflicts their merges kept. */
  sync() { return this.call(WORKSPACE.sync); }
  runs(path: string) { return this.call(RUNS.list, { query: { path } }); }
  run(req: RunRequest) { return this.call(RUNS.run, { body: req }); }
  /** The files a run's output was made from, as they were, in a zip (0081, 1155). */
  async runMadeFrom(path: string, id: string): Promise<Blob> {
    return (await this.call(RUNS.madeFrom, { query: { path, id } })).blob();
  }
  interruptRuns(path: string) { return this.call(RUNS.interrupt, { body: { path } }); }
  restartRuns(path: string) { return this.call(RUNS.restart, { body: { path } }); }
  packages(engine: string) { return this.call(RUNS.packages, { query: { engine } }).then((r) => r.packages); }
  installPackages(engine: string, refs: string[], by: Asker) { return this.call(RUNS.install, { body: { engine, refs, by } }); }
  removePackages(engine: string, names: string[], by: Asker) { return this.call(RUNS.remove, { body: { engine, names, by } }); }
  /** What a document can be rendered to here, and its latest renders. */
  renders(path: string) { return this.call(RENDERS.info, { query: { path } }); }
  /**
   * Render a document (or join its render under way); a failure to start comes back as a failed state. `author`: the
   * name its file gives as its author where the document names none (0458); none, none given.
   */
  async render(path: string, format: RenderFormat, by: { name: string; email: string; color: string }, compile?: Json, comments?: SentComment[] | 'everyone' | 'mine', author?: string | null): Promise<RenderState> {
    try {
      return await this.call(RENDERS.render, { body: { path, format, by, ...(compile !== undefined ? { compile } : {}), ...(comments?.length ? { comments } : {}), ...(author ? { author } : {}) } });
    } catch (e) {
      if (e instanceof ApiError && e.status === 422) return { path, format, state: 'failed', message: e.message, progress: null, log: '', by: by.name, startedAt: '', finishedAt: null, output: null };
      throw e;
    }
  }
  /** A document's latest output in a format. */
  async renderOutput(path: string, format: RenderFormat): Promise<Blob> {
    return (await this.call(RENDERS.file, { query: { path, format } })).blob();
  }
  /** The files a document's latest output in a format was made from, as they were, in a zip (0081). */
  async renderMadeFrom(path: string, format: RenderFormat): Promise<Blob> {
    return (await this.call(RENDERS.madeFrom, { query: { path, format } })).blob();
  }
  /** Search the workspace's text files, and open documents as they are now. */
  /** The themes the host's owner added (0196, step 4), for each person to choose from. */
  themes() { return this.call(THEMES.list).then((r) => r.themes); }
  /** The styles the host's owner added (0212, step 4): CSS, full access, for each person to choose to show. */
  styles() { return this.call(STYLES.list).then((r) => r.styles); }
  /** A style's CSS. */
  async styleCss(id: string): Promise<string> { return (await this.call(STYLES.css, { params: { id } })).text(); }
  /** The language packs the host offers (0269), by language: Kuraa's own English, and those its owner added. */
  languages() { return this.call(LANGUAGES.list).then((r) => r.languages); }
  /** One of them, whole: its messages, checked again by the page as it uses them. */
  languagePack(id: string, locale: string) { return this.call(LANGUAGES.pack, { params: { id, locale } }); }
  /** A font file one of them brings (0212, step 3), by its place in its `fontFiles`: its bytes, checked by the host. */
  async themeFont(id: string, n: number): Promise<ArrayBuffer> { return (await this.call(THEMES.font, { params: { id, n: String(n) } })).arrayBuffer(); }
  /** Components' client halves the host serves (0196, step 6): each component's id, and where its module is. */
  componentClients() { return this.first(FEATURES.clients).then((r) => r.clients); }
  /** A block's drawing for renders (0196, step 12), drawn here and kept by the host, which checks it again. */
  keepDrawing(d: KeptDrawing) { return this.call(DRAWINGS.keep, { body: d }); }
  /** Features (0082): how each the host has stands for this workspace. */
  features() { return this.first(FEATURES.list).then((r) => r.features); }
  /** Features the workspace has on that this host lacks, by id (0201). */
  missingFeatures() { return this.call(FEATURES.list).then((r) => r.missing ?? []); }
  /** What the workspace chose for its slots (0417 §7), by slot: a feature's id; one not named is Kuraa's own. */
  slots() { return this.first(FEATURES.slots).then((r) => r.slots); }
  /** Choose the feature a slot of the workspace's takes, or (null) Kuraa's own, for everyone in it: the choices as they are then. */
  setSlot(slot: string, feature: string | null, by: { name: string; email: string; color: string }) {
    return this.call(FEATURES.setSlot, { body: { slot, feature, by } }).then((r) => r.slots);
  }
  /** Turn a feature on or off for this workspace, or change its settings there: committed, for everyone in it. */
  setFeature(id: string, change: { on?: boolean; settings?: FeatureSettings }, by: { name: string; email: string; color: string }) {
    return this.call(FEATURES.set, { params: { id }, body: { ...change, by } });
  }
  /** Everyone's own files beside a document by a companion suffix (0082), as they are or at a commit. */
  companions(path: string, suffix: string, commit?: string) {
    return this.call(FEATURES.companions, { query: { path, suffix, ...(commit ? { commit } : {}) } }).then((r) => r.companions);
  }
  /**
   * Where one of a feature's routes is asked, and with which headers, as `featureRoute` asks it: for the app's player,
   * which asks it itself (0811). Its token in them: given to the app, never to a feature's page.
   */
  featureRouteAddress(id: string, def: RouteDef, input: { params?: Record<string, string>; query?: unknown }, by: { name: string; email: string; color: string }): { url: string; headers: Record<string, string> } {
    return {
      url: `${this.baseUrl.replace(/\/$/, '')}/api/features/${encodeURIComponent(id)}/${pathWith(def.path, input.params)}${queryString(input.query)}`,
      headers: { authorization: `Bearer ${this.token}`, [ASKED_BY]: encodeURIComponent(JSON.stringify(by)) },
    };
  }
  /**
   * One of a feature's typed routes (0417 §8), as its definition says: its path's params filled in, its query in the
   * URL, its body as JSON or bytes, who asks in a header; its reply as JSON, the response itself for bytes, or its
   * chunks as they come for a stream (0907). Fails
   * as every call here does (ApiError, a RouteError), in the one shape whatever the host said.
   */
  async featureRoute(id: string, def: RouteDef, input: { params?: Record<string, string>; query?: unknown; body?: unknown; signal?: AbortSignal }, by: { name: string; email: string; color: string }): Promise<unknown> {
    const { url, headers } = this.featureRouteAddress(id, def, input, by);
    let body: BodyInit | undefined;
    if (def.body && isBytes(def.body)) {
      headers['content-type'] = 'application/octet-stream';
      body = input.body as Uint8Array<ArrayBuffer> | Blob;
    } else if (def.body) {
      headers['content-type'] = 'application/json';
      body = JSON.stringify(input.body ?? null);
    }
    // Asked as every request here is (recovered, 1000 K7): again with your identity's line where an act needs its key, a
    // workspace gone told to the hub's list.
    const ask = async (h: Record<string, string>): Promise<Response> => {
      let res: Response;
      try {
        res = await inLane(this.baseUrl, def.method, `/api/features/${id}/`, () => fetch(url, { method: def.method, headers: h, ...(body !== undefined ? { body } : {}), ...(input.signal ? { signal: input.signal } : {}) }));
      } catch (e) {
        if ((e as Error).name === 'AbortError') throw e;
        throw unreached(this.baseUrl, e);
      }
      if (res.ok) return res;
      const said = await res.json().catch(() => undefined);
      const again = await this.recovered(res, said, h, ask);
      if (again) return again;
      throw ApiError.of(res.status, said, res.statusText);
    };
    return askAgain(this.baseUrl, def.method, async () => {
      const res = await ask(headers);
      if (isBytes(def.reply)) return res;
      if (isStream(def.reply)) return streamed(res, this.baseUrl);
      if (!def.reply) return undefined;
      return jsonOf(this.baseUrl, res);
    }, input.signal);
  }
  clearRuns(path: string, chunk?: ChunkRef) { return this.call(RUNS.clear, { body: { path, chunk } }); }
}
