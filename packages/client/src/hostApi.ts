// The host's HTTP API (api.ts's): a workspace's host, asked over HTTP, and its change feed over a WebSocket.
import type { ChunkRef, RunRecord } from '@kuraa-writer/run-kit';
import type { AccountAskFor, AccountGrant, AccountPasskeys, AccountServer, DeviceAsking, LostCredential, PersonInfo, ServerAccountInfo } from './shell.js';
import { ACCOUNT_GRANT_HEADER, identityHeaders, identityLineFor } from './identityLine.js';
import { ASKED_BY, RouteError, failureOf, isBytes, pathWith, queryString, type FeatureSettings, type FeatureStatus, type InputOptional, type Json, type RouteDef, type RouteInput, type RouteReply, type SlotChoices } from '@kuraa-writer/feature-kit';
import { addressOf, FILES, type Asker, type CoreRoute } from '@kuraa-writer/core-routes';
import type { NamedStyle, NamedTheme } from '@kuraa-writer/theme-kit';
import type { LanguagePack } from '@kuraa-writer/language-kit';
import type { OfferedLanguage } from './language.js';

import type { WorkspaceInfo, ComponentsInfo, PackageInfo, ToolsInfo, PackageResult, RunRequest, RunSessionInfo, PeersInfo, FileAccess, PermissionsInfo, PublicationsInfo, RulesInfo, PeopleInfo, SucceedsInfo, OutsideLinkView, CredentialsInfo, CredentialView, InviteLinkInfo, RoomInfo, CommitInfo, RenderFormat, RenderState, RenderInfo, BackupsInfo, WorkspaceHealthInfo, SignedLogInfo, ClaimPlan } from './apiTypes.js';
import type { DeletedElsewhere } from './types.js';
import type { KeptDrawing, PairingOffer, PairingState } from './apiTypes.js';
import type { SentComment } from '@kuraa-writer/page-kit';

/** Your backups as each kind's (0422): a kind as a sync was, its backups its targets. */

export class ApiError extends Error {
  /** `body`: the whole answer, where it says more than its message. */
  constructor(readonly status: number, message: string, readonly body?: unknown) { super(message); }
}

/** What an area of a hub's API (hubServers.ts and the others HubApi is made of) asks the hub by: HubApi's own requests. */
export interface HubAsk {
  json<T>(path: string, init?: RequestInit): Promise<T>;
  req(path: string, init?: RequestInit): Promise<Response>;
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
      const asked = fetch(this.baseUrl.replace(/\/$/, '') + path, {
        ...init,
        headers: { authorization: `Bearer ${this.token}`, 'content-type': 'application/json', ...(init.headers ?? {}) },
      });
      res = await asked;
    } catch (err) {
      throw new ApiError(0, `Cannot reach the host at ${this.baseUrl}: ${(err as Error).message}`);
    }
    if (!res.ok) {
      let msg = res.statusText;
      let body: unknown;
      try {
        body = await res.json();
        const b = body as { error?: string | { message?: string }; message?: string };
        msg = (typeof b.error === 'object' ? b.error?.message : b.error) ?? b.message ?? msg;
      } catch { /* not JSON */ }
      // An act needing your identity's key, kept nowhere here (0454): asked for the line, then asked again with it, once.
      const headers = (init.headers ?? {}) as Record<string, string>;
      // Where a server keeps your identity (0611), your passkey on its page instead (0643), for the server to sign the act (0702).
      if (res.status === 428 && (body as { needIdentity?: unknown } | undefined)?.needIdentity === true && !headers[ACCOUNT_GRANT_HEADER]) {
        const account = await this.serverAccount().catch(() => null);
        // The act the server is to sign, as the host named it (0702): its page shows it as your passkey approves it.
        const act = (body as { act?: unknown }).act;
        const given = await identityLineFor(msg, this.baseUrl, account, (o) => this.accountAsk({ ...o, ...(act && typeof act === 'object' ? { act } : {}) }).catch((e: Error) => e.message));
        if (given) return this.req(path, { ...init, headers: { ...headers, ...identityHeaders(given) } });
      }
      if (res.status === 404 && (body as { noWorkspace?: unknown } | undefined)?.noWorkspace === true) this.onGone?.();
      throw new ApiError(res.status, msg, body);
    }
    return res;
  }

  protected async json<T>(path: string, init?: RequestInit): Promise<T> {
    return (await (await this.req(path, init)).json()) as T;
  }

  /**
   * A core route asked as its definition says (0831 R10e): its params in its path, its query, its body as JSON; its
   * reply as JSON, or the response itself where it is bytes. Fails as every request here does (req).
   */
  protected async call<D extends CoreRoute>(def: D, ...[input]: InputOptional<D> extends true ? [RouteInput<D>?] : [RouteInput<D>]): Promise<RouteReply<D>> {
    const i = (input ?? {}) as { params?: Record<string, string>; query?: unknown; body?: unknown; signal?: AbortSignal };
    const res = await this.req(addressOf(def, i), {
      ...(def.method === 'GET' ? {} : { method: def.method }),
      ...(i.body !== undefined ? { body: JSON.stringify(i.body) } : {}),
      ...(i.signal ? { signal: i.signal } : {}),
    });
    if (isBytes(def.reply)) return res as RouteReply<D>;
    return (await res.json()) as RouteReply<D>;
  }

  workspace() { return this.json<WorkspaceInfo>('/api/workspace'); }
  /** Rename the workspace for everyone (0061): committed, and synced to every device. */
  /** A copy of the workspace to send (0701): its files and settings, as a zip, what is open committed first. */
  async workspaceCopy(): Promise<Blob> {
    return (await this.req('/api/workspace/copy')).blob();
  }
  async renameWorkspace(name: string, by: { name: string; email: string }) {
    return (await this.json<{ name: string }>('/api/workspace/name', { method: 'PATCH', body: JSON.stringify({ name, by }) })).name;
  }
  /** `shown`: the page's own workspace's, which its hub opens first the next time it starts. */
  tree(shown = false) { return this.call(FILES.tree, { query: shown ? { shown: '1' } : {} }); }
  /** A folder's order (0093): its files' and folders' names as arranged ('' the top level; none: by name). */
  /** A document's header fields set, open or not (0096). */
  setHeader(path: string, fields: Record<string, unknown>, by: Asker) { return this.call(FILES.header, { body: { path, fields, by } }); }
  setOrder(folder: string, names: string[]) { return this.call(FILES.order, { body: { folder, names } }); }
  /** A file's fields wherever it keeps them (0766): its header's, its own properties, or beside it; as YAML. */
  fields(path: string) { return this.call(FILES.fields, { query: { path } }); }
  /** A file's fields set (`text`: YAML, null for none), every one it had replaced, where it keeps them (not a header's). */
  setFields(path: string, text: string | null, by: Asker | null) { return this.call(FILES.setFields, { body: { path, text, ...(by ? { by } : {}) } }); }
  /** A file's or folder's permissions (0069). */
  permissions(path: string) { return this.json<PermissionsInfo>(`/api/permissions?path=${encodeURIComponent(path)}`); }
  /** Say a file's or folder's permissions: who may change it, who reads it (null: as its folder says; omitted: as it is). */
  setPermissions(path: string, change: { write?: string[] | null; read?: string[] | null }) { return this.json<PermissionsInfo>('/api/permissions', { method: 'POST', body: JSON.stringify({ path, ...change }) }); }
  /** A file's pages published (0268). */
  publications(path: string) { return this.json<PublicationsInfo>(`/api/publications?path=${encodeURIComponent(path)}`); }
  /** Publish a file as it is now; `update`: a page of it, shown as the file is now instead, at the same link. */
  publish(path: string, update?: string) { return this.json<PublicationsInfo>('/api/publications', { method: 'POST', body: JSON.stringify({ path, ...(update ? { update } : {}) }) }); }
  /** Take a page away, for good. */
  unpublish(path: string, id: string) { return this.json<PublicationsInfo>(`/api/publications?path=${encodeURIComponent(path)}&id=${id}`, { method: 'DELETE' }); }
  /** A document's room; with `draft`, one with no file yet may open, empty (0097). */
  room(path: string, draft = false) { return this.json<RoomInfo>(`/api/rooms?path=${encodeURIComponent(path)}${draft ? '&draft=1' : ''}`); }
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
  async rawFile(path: string, signal?: AbortSignal) { return (await this.req(`/api/raw?path=${encodeURIComponent(path)}`, signal ? { signal } : {})).blob(); }
  /**
   * A shown type's service's route (0219): /api/formats/<type>/<path>, the body JSON with who asks. The host's answer
   * whatever its status (the view says what went wrong); throws only where the host cannot be reached.
   */
  async formatRequest(type: string, method: 'GET' | 'POST', path: string, o: { query?: Record<string, string | number>; body?: unknown; by?: { name: string; email: string; color?: string }; signal?: AbortSignal } = {}): Promise<Response> {
    const q = o.query ? `?${new URLSearchParams(Object.entries(o.query).map(([k, v]) => [k, String(v)]))}` : '';
    try {
      return await fetch(`${this.baseUrl.replace(/\/$/, '')}/api/formats/${encodeURIComponent(type)}/${path}${q}`, {
        method,
        signal: o.signal,
        headers: { authorization: `Bearer ${this.token}`, ...(method === 'POST' ? { 'content-type': 'application/json' } : {}) },
        ...(method === 'POST' ? { body: JSON.stringify({ body: o.body ?? null, by: o.by ?? null }) } : {}),
      });
    } catch (err) {
      if ((err as Error).name === 'AbortError') throw err;
      throw new ApiError(0, `Cannot reach the host at ${this.baseUrl}: ${(err as Error).message}`);
    }
  }
  /** Keep an image beside a document (in images/ next to it); its path, and its address relative to the document. */
  uploadImage(doc: string, name: string, image: Blob, by: { name: string; email: string }) {
    const q = new URLSearchParams({ doc, name, by: by.name, email: by.email });
    return this.json<{ path: string; src: string; size: number; removed: string[] }>(`/api/images?${q}`, { method: 'POST', body: image, headers: { 'content-type': image.type || 'application/octet-stream' } });
  }
  /** Keep an image in a folder ('' the top) as a file of its own (0209); its path, and whether the same image was there already. */
  addFolderImage(folder: string, name: string, image: Blob, by: { name: string; email: string }) {
    const q = new URLSearchParams({ folder, name, by: by.name, email: by.email });
    return this.json<{ path: string; size: number; removed: string[]; existed: boolean }>(`/api/folder-images?${q}`, { method: 'POST', body: image, headers: { 'content-type': image.type || 'application/octet-stream' } });
  }
  /**
   * Keep files of any kind in a folder ('' the top) as they are (0297, 0301), in one commit: each at its path under the
   * folder (a dropped folder's files with its names, '/' between). Sent as the host reads them: a line saying each one's
   * path and size, then their bytes; `folders`, empty folders to make there too (a dropped folder's, its names' paths).
   * Each added (or there already), and each left out, with why.
   */
  addFolderFiles(folder: string, files: { path: string; file: Blob }[], by: { name: string; email: string }, folders: string[] = []) {
    const q = new URLSearchParams({ folder, by: by.name, email: by.email });
    const head = `${JSON.stringify({ files: files.map((f) => ({ path: f.path, size: f.file.size })), ...(folders.length ? { folders } : {}) })}\n`;
    return this.json<{ added: { from: string; path: string; size: number; existed: boolean }[]; skipped: { path: string; why: string }[] }>(`/api/folder-files?${q}`, { method: 'POST', body: new Blob([head, ...files.map((f) => f.file)]), headers: { 'content-type': 'application/octet-stream' } });
  }
  /** How a workspace file would be opened in this computer's own app (0301): in its app, or its folder shown (one that would run). */
  openFileHow(path: string) { return this.json<{ how: 'app' | 'folder' }>(`/api/open-file?path=${encodeURIComponent(path)}`); }
  /** Open a workspace file in this computer's own app for its kind, or show it in its folder (0301). */
  openFile(path: string) { return this.json<{ how: 'app' | 'folder' }>(`/api/open-file?path=${encodeURIComponent(path)}`, { method: 'POST' }); }
  /**
   * Open in… (0527): how it would be opened, and the apps on this computer that open it, the default first; `chooser`
   * where the system shows its own instead (Windows).
   */
  openWithApps(path: string) { return this.json<{ how: 'app' | 'folder'; apps?: { id: string; name: string; default: boolean }[]; chooser?: boolean }>(`/api/open-file?path=${encodeURIComponent(path)}&apps=1`); }
  /** The file opened in one of those apps (its id), or `chooser`, the system's own Open with dialog (0527). */
  openFileWith(path: string, app: string) { return this.json<{ how: 'app' | 'folder' }>(`/api/open-file?path=${encodeURIComponent(path)}&app=${encodeURIComponent(app)}`, { method: 'POST' }); }
  /** A text open here written to its file now, before the file is handed to another app (0527). */
  async writeOpen(path: string) { await this.req(`/api/write-open?path=${encodeURIComponent(path)}`, { method: 'POST' }); }
  /** A file or folder dragged out of the page into another app (0469): where it is on this computer, its open texts written first. */
  dragOut(path: string) { return this.json<{ path: string }>(`/api/drag-out?path=${encodeURIComponent(path)}`, { method: 'POST' }).then((r) => r.path); }
  /** A file, a folder or the whole workspace ('') shown in this computer's file manager, chosen there (0768); its open texts written first. */
  async reveal(path: string) { await this.req(`/api/reveal?path=${encodeURIComponent(path)}`, { method: 'POST' }); }
  /** How much the workspace's history takes on the host's computer, in bytes (0108). */
  storage() { return this.json<{ history: number }>('/api/storage'); }
  /** Who made a commit, and when (ISO). */
  commitInfo(hash: string) { return this.json<{ author: string; date: string }>(`/api/commits/${encodeURIComponent(hash)}`); }
  createFolder(path: string) { return this.call(FILES.folder, { body: { path } }); }
  /** Text added at a document's end, a paragraph of its own (0391: a `kuraa://add` link); made where it is not there. */
  appendToFile(path: string, text: string, by: Asker | null) { return this.call(FILES.append, { body: { path, text, by } }); }
  /** A new file; `private` (0687): read by its maker alone (and the owner, who reads everything: 0110). */
  createFile(path: string, content = '', o: { private?: boolean } = {}) { return this.call(FILES.create, { body: { path, content, ...(o.private ? { private: true as const } : {}) } }); }
  /** Rename or move a file or folder; for a document, `title` also gives it a new title (`to` may then equal `from`). */
  renameFile(from: string, to: string, title?: string) { return this.call(FILES.move, { body: { from, to, title } }); }
  /** Delete a file or folder; `undo`, what puts it back while the host holds it (0397), null where it could not. */
  deleteFile(path: string) { return this.call(FILES.delete, { query: { path } }); }
  /** A document deleted only if nothing is written in it (0682): `kept` where something is; neither where there is no file. */
  deleteIfUnwritten(path: string) { return this.call(FILES.delete, { query: { path, unwritten: '1' } }); }
  /** A delete undone (0397): what it took away put back, by the `undo` it gave. */
  restoreDeleted(undo: string) { return this.call(FILES.restore, { body: { undo } }); }
  version(path: string | null, message: string) { return this.json<{ commit: string | null }>('/api/versions', { method: 'POST', body: JSON.stringify({ path, message }) }); }
  history(path: string) { return this.json<{ commits: CommitInfo[] }>(`/api/history?path=${encodeURIComponent(path)}`).then((r) => r.commits); }
  async textAt(commit: string, path: string) { return (await this.req(`/api/history/${encodeURIComponent(commit)}?path=${encodeURIComponent(path)}`)).text(); }
  components() { return this.json<ComponentsInfo>('/api/components'); }
  /** Tools, and how each stands on the host's computer. */
  tools() { return this.json<ToolsInfo>('/api/tools'); }
  /** Start downloading a tool (or join its download); follow it with tools(). */
  downloadTool(id: string) { return this.json<{ ok: boolean; message: string }>('/api/tools/download', { method: 'POST', body: JSON.stringify({ id }) }); }
  removeTool(id: string) { return this.json<{ ok: boolean; message: string }>('/api/tools/remove', { method: 'POST', body: JSON.stringify({ id }) }); }
  peers() { return this.json<PeersInfo>('/api/peers'); }
  peerLinks() { return this.json<{ links: InviteLinkInfo[] }>('/api/peers/links').then((r) => r.links); }
  /** An invite link: for one person (`once`) or anyone, lasting `hours` (null: no expiry). Turns syncing on if it is not. */
  /** Who may change a file (0066). */
  access(path: string) { return this.json<FileAccess>(`/api/access?path=${encodeURIComponent(path)}`); }
  /** Whether you may make a file in a folder ('' the top), by the rules there (0508); a host from before says nothing: you may. */
  async mayMake(folder: string) { return (await this.json<{ may?: boolean }>(`/api/access/make?folder=${encodeURIComponent(folder)}`)).may !== false; }
  rules() { return this.json<RulesInfo>('/api/rules'); }
  /** What the workspace is made of, counted (0744): its owner's and admins'. */
  health() { return this.json<WorkspaceHealthInfo>('/api/health'); }
  /** Make a clash's losing change again, on purpose, after both (0078). */
  redoClash(op: string) { return this.json<RulesInfo>(`/api/clashes/${encodeURIComponent(op)}/redo`, { method: 'POST' }); }
  /** Found a workspace from before 0066 again, as its owner (0078). */
  /** Who reads a file: everyone in the workspace (null), or an audience (people's IDs, `group:<name>`, `admins`) (0066). */
  setAudience(path: string, audience: string[] | null) { return this.json<FileAccess>('/api/audience', { method: 'POST', body: JSON.stringify({ path, audience }) }); }
  /** Say who may change a path (people's IDs, `group:<name>`, `admins`); none takes the rule away. */
  /** Yes, as a reader of a file in a sealed workspace, to whom its audience proposes (0073, step 2b). */
  agreeToReaders(path: string) { return this.json<FileAccess>('/api/audience/agree', { method: 'POST', body: JSON.stringify({ path }) }); }
  /** No, as a reader of a file in a sealed workspace, to whom its audience proposes (0073, step 5). */
  declineReaders(path: string) { return this.json<FileAccess>('/api/audience/decline', { method: 'POST', body: JSON.stringify({ path }) }); }
  /** Whether the owner reads everything, as a sealed workspace's rule (0073, step 5): the owner's. */
  setOwnerReads(on: boolean) { return this.json<{ ownerReads: boolean }>('/api/workspace/owner-reads', { method: 'POST', body: JSON.stringify({ on }) }); }
  setRule(path: string, by: string[]) { return this.json<RulesInfo>('/api/rules', { method: 'POST', body: JSON.stringify({ path, by }) }); }
  /** Put someone in a group as admin or member, or take them out (null). */
  setGroupRole(group: string, who: string, role: 'admin' | 'member' | null) { return this.json<RulesInfo>(`/api/groups/${encodeURIComponent(group)}`, { method: 'POST', body: JSON.stringify({ who, role }) }); }
  /** Make someone of the workspace an admin or a member (an admin's to do, 0066). */
  setRole(id: string, role: 'admin' | 'member') { return this.json<PeopleInfo>(`/api/peers/people/${encodeURIComponent(id)}`, { method: 'POST', body: JSON.stringify({ role }) }); }
  /** Give the owner's role to someone in the workspace (the owner's to do, 0070). */
  makeOwner(id: string) { return this.json<PeopleInfo>(`/api/peers/owner/${encodeURIComponent(id)}`, { method: 'POST' }); }
  /** Take someone out of the workspace, with their devices (an admin's to do; or yourself). */
  /** Someone who lost their identity (`lost`) recognised in a new one already in (`id`), taking their place (0686). */
  recognise(id: string, lost: string) { return this.json<PeopleInfo & { spacesLeft: number }>(`/api/peers/people/${encodeURIComponent(id)}/continues`, { method: 'POST', body: JSON.stringify({ lost }) }); }
  /** Say you are someone here (`lost`) who lost their identity (0689): an admin gives you their place. */
  removePerson(id: string, closeLinks?: boolean) { return this.json<PeopleInfo>(`/api/peers/people/${encodeURIComponent(id)}`, { method: 'DELETE', ...(closeLinks ? { body: JSON.stringify({ closeLinks }) } : {}) }); }
  /** Who can change the workspace as a whole (0508): everyone in it, or the people chosen (the rest reading only). */
  setChangers(to: 'everyone' | 'chosen') { return this.json<PeopleInfo>('/api/peers/changers', { method: 'POST', body: JSON.stringify({ to }) }); }
  /** Whether someone may change the workspace, or only read it (0508; an admin's to do). */
  setChanges(id: string, may: boolean) { return this.json<PeopleInfo>(`/api/peers/people/${encodeURIComponent(id)}/changes`, { method: 'POST', body: JSON.stringify({ may }) }); }
  /** `changes`: whether whoever joins may change the workspace, or only read it (0508); may, if not said. */
  /** `place` (0738): whose place, of someone here who lost their identity, its holder is given as their join counts. */
  createLink(o: { hours: number | null; once: boolean; role?: 'admin' | 'member' | 'server'; changes?: boolean; place?: string }) { return this.json<InviteLinkInfo & { link: string }>('/api/peers/links', { method: 'POST', body: JSON.stringify(o) }); }
  revokeLink(id: string) { return this.json(`/api/peers/links/${encodeURIComponent(id)}`, { method: 'DELETE' }); }
  /**
   * Show a pairing code (0171): an invite link made here; this device asking to be vouched for (0454: `device`), or to
   * keep your identity (`move`). Its id, its words, and when it ends.
   */
  offerPairing(kind: 'invite' | 'device' | 'move', line?: string) { return this.json<PairingOffer>('/api/pair', { method: 'POST', body: JSON.stringify({ kind, line }) }); }
  /** How a pairing code shown here is going. */
  pairingState(id: string) { return this.json<{ state: PairingState }>(`/api/pair/${encodeURIComponent(id)}`).then((r) => r.state); }
  /** Stop showing a pairing code. */
  cancelPairing(id: string) { return this.json(`/api/pair/${encodeURIComponent(id)}`, { method: 'DELETE' }).then(() => undefined); }
  /** Remove a device from the workspace, for good (it keeps its copy). */
  /** Take a server out of the workspace, for good (0099): the owner's. */
  /** Take a server out (0099): invited back by a new link; `forGood` (its key lost or stolen), never with that key again. The owner's. */
  removeServer(key: string, forGood = false) { return this.json<PeopleInfo>(`/api/peers/servers/${encodeURIComponent(key)}${forGood ? '?for-good=1' : ''}`, { method: 'DELETE' }); }
  /** A device removed from the workspace; one of your own (0433): `secret`, it may be in someone else's hands, so the workspaces it is in get new secrets. */
  removeDevice(key: string, secret?: boolean, closeLinks?: boolean) {
    const said = { ...(secret === undefined ? {} : { secret }), ...(closeLinks ? { closeLinks } : {}) };
    return this.json<{ ok: boolean; revoked?: boolean }>(`/api/peers/devices/${encodeURIComponent(key)}`, { method: 'DELETE', ...(Object.keys(said).length ? { body: JSON.stringify(said) } : {}) });
  }
  renameDevice(name: string) { return this.json<{ name: string }>('/api/peers/name', { method: 'POST', body: JSON.stringify({ name }) }); }
  /**
   * Found the workspace again (0688): in its owner's place, who lost their identity; or alone (0138, 0740), out of it
   * with no way back in or beginning it again as its owner (0712), a workspace of your own. This copy the one founded.
   */
  /** Claim ownership (0753): a fork of this copy, you its owner; `reclaims`, you say you are its owner under a new identity. */
  /** What claiming ownership here would do (0753), for its dialog. */
  claimPlan() { return this.json<ClaimPlan>('/api/peers/claim'); }
  fork(o: { reclaims?: boolean; offer?: boolean } = {}) { return this.json<{ ok: boolean }>('/api/peers/fork', { method: 'POST', body: JSON.stringify(o) }); }
  /** What People proposes (0702, H5) done: spaces carried over, places given back. */
  acceptProposals() { return this.json<PeopleInfo>('/api/peers/proposals', { method: 'POST' }); }
  settleAgain() { return this.json<{ ok: boolean }>('/api/peers/settle-again', { method: 'POST' }); }
  /**
   * Your personal backups of this workspace (0422), by their kind (the kinds the features on for you describe), and
   * whether this host keeps them: from `/api/backups`, in the shape each sync had before.
   */
  backups() { return this.json<BackupsInfo>('/api/backups'); }
  /** Files deleted outside the app, many at once, held until you say whether they go for everyone (0821). */
  heldDeletions() { return this.json<{ held: string[] }>('/api/outside/held'); }
  /** Many files deleted on other devices, put away here (0822), not yet seen; and one seen. */
  deletedElsewhere() { return this.json<{ notices: DeletedElsewhere[] }>('/api/deleted-elsewhere'); }
  /** This device's history as last checked (0826): what could not be mended, if anything. */
  historyChecked() { return this.json<{ checked: { at: string; full: boolean; mended: number; problem: string | null } | null }>('/api/history-check'); }
  /** Them put back for everyone: those this person may change (0824). */
  putBackDeletedElsewhere(id: string) { return this.json<{ back: string[] }>('/api/deleted-elsewhere/put-back', { method: 'POST', body: JSON.stringify({ id }) }); }
  seenDeletedElsewhere(id: string) { return this.json<{ ok: boolean }>('/api/deleted-elsewhere/seen', { method: 'POST', body: JSON.stringify({ id }) }); }
  /** Your answer to them: they go for everyone, or are put back as last saved. */
  answerHeldDeletions(answer: 'delete' | 'restore') { return this.json<{ done: string[] }>('/api/outside/held', { method: 'POST', body: JSON.stringify({ answer }) }); }
  /** A personal backup added, of a kind: kept in your settings for this workspace, on each of your computers. */
  addBackup(kind: string, target: string) { return this.json<BackupsInfo>('/api/backups', { method: 'POST', body: JSON.stringify({ kind, target }) }); }
  /** One removed; with `repository`, the repository Kuraa made for it deleted on its site first (0544). */
  removeBackup(name: string, repository = false) { return this.json<BackupsInfo>(`/api/backups/${encodeURIComponent(name)}${repository ? '?repository=1' : ''}`, { method: 'DELETE' }); }
  /**
   * The person's credentials (0298): every one a component here asks for, whose account each reaches (never the
   * credential), and how it stands for sharing; with an address, the one by site for its site too (an online copy's).
   */
  credentials(url?: string) { return this.json<CredentialsInfo>(`/api/credentials${url ? `?url=${encodeURIComponent(url)}` : ''}`); }
  /** What was entered, checked by its component and kept on this computer. */
  /** In a server device (0587): one your computers share, as this browser opened it, kept there for that server only. */
  keepCredential(name: string, secret: string, user?: string) { return this.json<CredentialView>('/api/credentials', { method: 'POST', body: JSON.stringify({ name, secret, ...(user ? { user } : {}) }) }); }
  removeCredential(name: string) { return this.json<CredentialView>(`/api/credentials?name=${encodeURIComponent(name)}`, { method: 'DELETE' }); }
  /** On all your computers, or taken off them (0206); where its component asks first, allowed or not. */
  shareCredential(name: string, change: { on?: boolean; allow?: boolean }) { return this.json<CredentialView>('/api/credentials/share', { method: 'POST', body: JSON.stringify({ name, ...change }) }); }
  /** A document's link to something outside the workspace (0191), and how it stands; null where it has none. */
  async outsideLink(path: string) {
    return (await this.json<{ link: OutsideLinkView | null }>(`/api/outside-links?path=${encodeURIComponent(path)}`)).link;
  }
  /** A document unlinked: what it is linked to taken out of its header; the document stays, the workspace's own. */
  async unlinkOutside(path: string, by: { name: string; email: string }) {
    await this.json<{ ok: boolean }>('/api/outside-links/unlink', { method: 'POST', body: JSON.stringify({ path, by }) });
  }
  /** A link kept in step from another computer, kept in step from this one instead (by the feature whose it is: 0298). */
  async takeOverOutside(path: string, by: { name: string; email: string }) {
    await this.json<{ ok: boolean }>('/api/outside-links/take-over', { method: 'POST', body: JSON.stringify({ path, by }) });
  }
  /** You on this computer (keys), where the host lets people using the app manage them (else a 404). */
  /** You on this computer, through the host; null where it is not the host's to manage (one open to the network). */
  person() { return this.json<{ person: PersonInfo | null }>('/api/person').then((r) => r.person); }
  /** What this device signed (0743, step 5); null where its signer keeps no list. */
  personSigned() { return this.json<{ signed: SignedLogInfo | null }>('/api/person/signed').then((r) => r.signed); }
  revokeKey(key: string, elsewhere = false) { return this.json('/api/person/revoke', { method: 'POST', body: JSON.stringify({ key, elsewhere }) }); }
  personAgainHere() { return this.json('/api/person/again/here', { method: 'POST', body: '{}' }); }
  createPerson(name: string) { return this.json('/api/person', { method: 'POST', body: JSON.stringify({ name }) }); }
  /** The device showing these words, asking to be yours (0454): what it is called and its key, for you to answer (0473 W4). */
  addDevice(words: string) { return this.json<DeviceAsking>('/api/person/devices/add', { method: 'POST', body: JSON.stringify({ line: words }) }); }
  /** The device showing these words, asking to keep your identity (0454): what it is called, for you to answer (0473 W4). */
  moveIdentity(words: string) { return this.json<DeviceAsking>('/api/person/move', { method: 'POST', body: JSON.stringify({ line: words }) }); }
  /** A device's request answered (0473 W4): yes, what it is called and its signing key once added (or moved to); no, `declined`. */
  answerAsking(asking: string, yes: boolean) { return this.json<{ key: string; name: string } | { declined: true }>('/api/person/asking', { method: 'POST', body: JSON.stringify({ asking, yes }) }); }
  /** Keep your identity on this device alone (0454), moved to a key made here. */
  /** Stop a move of your identity this device never made (0702, M6), by a move of its own at the same place. */
  stopMove() { return this.json('/api/person/stop-move', { method: 'POST' }); }
  /** The server keeping your identity (0611), where one does; else null. */
  serverAccount() { return this.json<{ account: ServerAccountInfo | null }>('/api/person/account').then((r) => r.account); }
  accountServer(server: string) { return this.json<AccountServer>('/api/person/account/server', { method: 'POST', body: JSON.stringify({ server }) }); }
  /** An ask for a server's page to approve by your passkey (0643): the page's address, the ask's id, and the server. */
  accountAsk(o: { server?: string; for: AccountAskFor; hash: string; act?: object }) { return this.json<{ id: string; url: string; server: string }>('/api/person/account/ask', { method: 'POST', body: JSON.stringify(o) }); }
  accountPasscode(email: string) { return this.json<{ id: string }>('/api/person/account/passcode', { method: 'POST', body: JSON.stringify({ email }) }); }
  accountConfirm(id: string, code: string) { return this.json<{ proof: string }>('/api/person/account/confirm', { method: 'POST', body: JSON.stringify({ id, code }) }); }
  accountSignIn(o: { server: string; grant: AccountGrant; again?: boolean }) { return this.json('/api/person/account/sign-in', { method: 'POST', body: JSON.stringify(o) }); }
  accountMoveIn(o: { server: string; grant: AccountGrant }) { return this.json('/api/person/account/move-in', { method: 'POST', body: JSON.stringify(o) }); }
  accountChangeEmail(o: { proof: string; grant: AccountGrant }) { return this.json<{ account: ServerAccountInfo | null }>('/api/person/account/email', { method: 'POST', body: JSON.stringify(o) }); }
  accountPasskeys() { return this.json<AccountPasskeys>('/api/person/account/passkeys'); }
  accountPasskeyLink() { return this.json<{ url: string }>('/api/person/account/passkeys/link', { method: 'POST', body: '{}' }); }
  accountRemovePasskey(id: string, label: string) { return this.json<AccountPasskeys>('/api/person/account/passkeys/remove', { method: 'POST', body: JSON.stringify({ id, label }) }); }
  accountEmailPasskeys(on: boolean) { return this.json<AccountPasskeys>('/api/person/account/email-passkeys', { method: 'POST', body: JSON.stringify({ on }) }); }
  accountMoveOut(grant: AccountGrant) { return this.json<{ recoveryMade: boolean; leftOnServer?: string }>('/api/person/account/move-out', { method: 'POST', body: JSON.stringify({ grant }) }); }
  /** Your new name said by your identity (0578), asking that it is you. */
  sayName() { return this.json('/api/person/name', { method: 'POST' }); }
  recoveryLine() { return this.json<{ line: string }>('/api/person/recovery').then((r) => r.line); }
  recoverySaved() { return this.json('/api/person/recovery/saved', { method: 'POST' }); }
  /** No recovery key to renew your identity with (0736): asked no more. */
  renewDeclined() { return this.json('/api/person/renew/declined', { method: 'POST' }); }
  /** Your backup key's X-Wing half named once (0806): with the recovery key pasted, or the one on this device. */
  nameBackupXwing(line?: string) { return this.json('/api/person/backup-xwing', { method: 'POST', body: JSON.stringify(line ? { line } : {}) }); }
  /** The lost identity this one took the place of here (0752), or null. */
  succeeds() { return this.json<{ succeeds: SucceedsInfo | null }>('/api/person/succeeds').then((r) => r.succeeds); }
  previewRecovery(line: string) { return this.json<{ id: string; name: string; keys: string[]; suggested?: string[]; vouched?: { key: string; by: string; at: number }[]; revoked?: { key: string; names: string[] }[] }>('/api/person/recover/preview', { method: 'POST', body: JSON.stringify({ line }) }); }
  recover(line: string, keep: string[], undo: string[] = []) { return this.json('/api/person/recover', { method: 'POST', body: JSON.stringify({ line, keep, undo }) }); }
  /** The credentials kept here, by component and account (0454): never the credential itself. */
  personCredentials() { return this.json<{ credentials: LostCredential[] }>('/api/person/credentials').then((r) => r.credentials); }
  /** A server made one of your devices by its address (0702): its link for a passkey there. */
  makeServerDevice(address: string) { return this.json<{ link: string; expires: number; name: string }>('/api/person/server/device', { method: 'POST', body: JSON.stringify({ address }) }); }
  nameKey(key: string, name: string, server: string | null) { return this.json<{ said: number }>('/api/person/keys/name', { method: 'POST', body: JSON.stringify({ key, name, server }) }); }
  /** Sync; how many changes came in, and how many conflicts their merges kept. */
  sync() { return this.json<{ ok: boolean; message: string; brought?: number; conflicts?: number }>('/api/sync', { method: 'POST' }); }
  runs(path: string) { return this.json<{ runs: RunRecord[]; pending: RunRecord[]; session: RunSessionInfo; asked?: string[] }>(`/api/runs?path=${encodeURIComponent(path)}`); }
  run(req: RunRequest) { return this.json<RunRecord>('/api/runs', { method: 'POST', body: JSON.stringify(req) }); }
  interruptRuns(path: string) { return this.json('/api/runs/interrupt', { method: 'POST', body: JSON.stringify({ path }) }); }
  restartRuns(path: string) { return this.json('/api/runs/restart', { method: 'POST', body: JSON.stringify({ path }) }); }
  packages(engine: string) { return this.json<{ packages: PackageInfo[] }>(`/api/packages?engine=${encodeURIComponent(engine)}`).then((r) => r.packages); }
  installPackages(engine: string, refs: string[], by: { name: string; email: string; color: string }) { return this.json<PackageResult>('/api/packages/install', { method: 'POST', body: JSON.stringify({ engine, refs, by }) }); }
  removePackages(engine: string, names: string[], by: { name: string; email: string; color: string }) { return this.json<PackageResult>('/api/packages/remove', { method: 'POST', body: JSON.stringify({ engine, names, by }) }); }
  /** What a document can be rendered to here, and its latest renders. */
  renders(path: string) { return this.json<RenderInfo>(`/api/renders?path=${encodeURIComponent(path)}`); }
  /**
   * Render a document (or join its render under way); a failure to start comes back as a failed state. `author`: the
   * name its file gives as its author where the document names none (0458); none, none given.
   */
  async render(path: string, format: RenderFormat, by: { name: string; email: string; color: string }, compile?: Json, comments?: SentComment[], author?: string | null): Promise<RenderState> {
    try {
      return await this.json<RenderState>('/api/renders', { method: 'POST', body: JSON.stringify({ path, format, by, ...(compile !== undefined ? { compile } : {}), ...(comments?.length ? { comments } : {}), ...(author ? { author } : {}) }) });
    } catch (e) {
      if (e instanceof ApiError && e.status === 422) return { path, format, state: 'failed', message: e.message, progress: null, log: '', by: by.name, startedAt: '', finishedAt: null, output: null };
      throw e;
    }
  }
  /** A document's latest output in a format. */
  async renderOutput(path: string, format: RenderFormat): Promise<Blob> {
    return (await this.req(`/api/renders/file?path=${encodeURIComponent(path)}&format=${encodeURIComponent(format)}`)).blob();
  }
  /** The files a document's latest output in a format was made from, as they were, in a zip (0081). */
  async renderMadeFrom(path: string, format: RenderFormat): Promise<Blob> {
    return (await this.req(`/api/renders/made-from?path=${encodeURIComponent(path)}&format=${encodeURIComponent(format)}`)).blob();
  }
  /** Search the workspace's text files, and open documents as they are now. */
  /** The themes the host's owner added (0196, step 4), for each person to choose from. */
  themes() { return this.json<{ themes: NamedTheme[] }>('/api/themes').then((r) => r.themes); }
  /** The styles the host's owner added (0212, step 4): CSS, full access, for each person to choose to show. */
  styles() { return this.json<{ styles: NamedStyle[] }>('/api/styles').then((r) => r.styles); }
  /** A style's CSS. */
  async styleCss(id: string): Promise<string> { return (await this.req(`/api/styles/${encodeURIComponent(id)}`)).text(); }
  /** The language packs the host offers (0269), by language: Kuraa's own English, and those its owner added. */
  languages() { return this.json<{ languages: OfferedLanguage[] }>('/api/languages').then((r) => r.languages); }
  /** One of them, whole: its messages, checked again by the page as it uses them. */
  languagePack(id: string, locale: string) { return this.json<LanguagePack>(`/api/languages/${encodeURIComponent(id)}/${encodeURIComponent(locale)}`); }
  /** A font file one of them brings (0212, step 3), by its place in its `fontFiles`: its bytes, checked by the host. */
  async themeFont(id: string, n: number): Promise<ArrayBuffer> { return (await this.req(`/api/themes/${encodeURIComponent(id)}/fonts/${n}`)).arrayBuffer(); }
  /** Components' client halves the host serves (0196, step 6): each component's id, and where its module is. */
  componentClients() { return this.json<{ clients: { id: string; url: string; requires?: { [point: string]: string }; uses?: { [point: string]: string } }[] }>('/api/component-clients').then((r) => r.clients); }
  /** A block's drawing for renders (0196, step 12), drawn here and kept by the host, which checks it again. */
  keepDrawing(d: KeptDrawing) { return this.json<{ kept: boolean }>('/api/drawings', { method: 'POST', body: JSON.stringify(d) }); }
  /** Features (0082): how each the host has stands for this workspace. */
  features() { return this.json<{ features: FeatureStatus[] }>('/api/features').then((r) => r.features); }
  /** Features the workspace has on that this host lacks, by id (0201). */
  missingFeatures() { return this.json<{ missing?: string[] }>('/api/features').then((r) => r.missing ?? []); }
  /** What the workspace chose for its slots (0417 §7), by slot: a feature's id; one not named is Kuraa's own. */
  slots() { return this.json<{ slots: SlotChoices }>('/api/slots').then((r) => r.slots); }
  /** Choose the feature a slot of the workspace's takes, or (null) Kuraa's own, for everyone in it: the choices as they are then. */
  setSlot(slot: string, feature: string | null, by: { name: string; email: string; color: string }) {
    return this.json<{ slots: SlotChoices }>('/api/slots', { method: 'PATCH', body: JSON.stringify({ slot, feature, by }) }).then((r) => r.slots);
  }
  /** Turn a feature on or off for this workspace, or change its settings there: committed, for everyone in it. */
  setFeature(id: string, change: { on?: boolean; settings?: FeatureSettings }, by: { name: string; email: string; color: string }) {
    return this.json<FeatureStatus>(`/api/features/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ ...change, by }) });
  }
  /** Everyone's own files beside a document by a companion suffix (0082), as they are or at a commit. */
  companions(path: string, suffix: string, commit?: string) {
    return this.json<{ companions: { person: string; path: string; text: string }[] }>(`/api/companions?path=${encodeURIComponent(path)}&suffix=${encodeURIComponent(suffix)}${commit ? `&commit=${encodeURIComponent(commit)}` : ''}`).then((r) => r.companions);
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
   * URL, its body as JSON or bytes, who asks in a header; its reply as JSON, or the response itself for bytes. Fails
   * with a RouteError, in the one shape whatever the host said.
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
    let res: Response;
    try {
      const asked = fetch(url, { method: def.method, headers, ...(body !== undefined ? { body } : {}), ...(input.signal ? { signal: input.signal } : {}) });
      res = await asked;
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e;
      throw new RouteError('unavailable', `Cannot reach the host at ${this.baseUrl}: ${(e as Error).message}`, 0);
    }
    if (!res.ok) {
      const said = await res.json().catch(() => null);
      throw failureOf(res.status, said, res.statusText || `The host answered ${res.status}`);
    }
    if (isBytes(def.reply)) return res;
    if (!def.reply) return undefined;
    return res.json();
  }
  clearRuns(path: string, chunk?: ChunkRef) { return this.json('/api/runs/clear', { method: 'POST', body: JSON.stringify({ path, chunk }) }); }
}
