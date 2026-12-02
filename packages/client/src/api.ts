// The host's HTTP API. Client and host meet only over HTTP and WebSocket.
import type { ChunkRef, RunRecord, RunSessionInfo } from '@kuraa/session/model';
import type { PersonInfo } from './shell.js';
import { inFlightWhile } from './presentSigning.js';
import type { FeatureSettings, FeatureStatus, Json } from '@kuraa/feature-kit';
import type { NamedStyle, NamedTheme } from '@kuraa/feature-kit/theme';
import type { KeptDrawing } from './blockDrawings.js';
import type { CaptureView, DeviceDocument, DeviceLibraryEntry, DeviceOverview, DeviceMark, SentComment, CitedEntryView, ReferenceCollectionView, ReferenceItemView, ReferenceLinkView, ReferenceListItem, ReferenceNoteEditing, ReferenceNoteReadView, ReferenceNoteSaved, ReferenceNoteView } from '@kuraa/feature-kit/client';
import type { WorkspaceInfo, YouSettings, ComponentsInfo, PackageInfo, ToolsInfo, PackageResult, RunRequest, TreeFile, PeersInfo, FileAccess, PermissionsInfo, RulesInfo, PeopleInfo, OutsideLinkView, ReferenceAccountInfo, ReferenceMatchInfo, CredentialSharing, PairedDevicesInfo, ReferencesInfo, SyncInfo, InviteLinkInfo, RoomInfo, CommitInfo, RenderFormat, RenderState, RenderInfo } from './apiTypes.js';

/**
 * Where the person's reference libraries are searched, cited from, browsed and read, and documents kept in step with
 * notes (0196, step 10): the Library feature's routes, no longer the core's. Their keys, and which libraries are on,
 * are still the core's (/api/references).
 */
const LIBRARY = '/api/features/library';

/**
 * Where what is done with the person's devices is asked (0196, step 10): the Devices feature's routes, sending,
 * marks, the overview and library, notebooks. Their pairings are still the core's (/api/devices).
 */
const DEVICES = '/api/features/devices';

export type { WorkspaceInfo, RunInfo, YouSettings, ComponentsInfo, HostAllows, PackageInfo, ToolInfo, ToolsInfo, PackageResult, RunRequest, TreeFile, PeersInfo, FileAccess, PermissionsInfo, RulesInfo, PeopleInfo, ReferenceLibraryInfo, YourReferenceLibrary, OutsideLinkView, ReferenceAccountInfo, ReferenceMatchInfo, CredentialSharing, PairedDevicesInfo, ReferencesInfo, SyncTargetInfo, SyncInfo, InviteLinkInfo, RoomInfo, CommitInfo, RenderFormat, RenderState, RenderInfo } from './apiTypes.js';

export class ApiError extends Error {
  /** `body`: the whole answer, where it says more than its message. */
  constructor(readonly status: number, message: string, readonly body?: unknown) { super(message); }
}

export class HostApi {
  constructor(readonly baseUrl: string, protected readonly token: string) {}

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
      // A change (0174): it may wait for the person's present key, which the page is told to look for meanwhile.
      res = await (init.method && init.method !== 'GET' && !path.startsWith('/hub/api/signing') ? inFlightWhile(asked) : asked);
    } catch (err) {
      throw new ApiError(0, `Cannot reach the host at ${this.baseUrl}: ${(err as Error).message}`);
    }
    if (!res.ok) {
      let msg = res.statusText;
      let body: unknown;
      try {
        body = await res.json();
        const b = body as { error?: string; message?: string };
        msg = b.error ?? b.message ?? msg;
      } catch { /* not JSON */ }
      throw new ApiError(res.status, msg, body);
    }
    return res;
  }

  protected async json<T>(path: string, init?: RequestInit): Promise<T> {
    return (await (await this.req(path, init)).json()) as T;
  }

  workspace() { return this.json<WorkspaceInfo>('/api/workspace'); }
  /** Rename the workspace for everyone (0061): committed, and synced to every device. */
  async renameWorkspace(name: string, by: { name: string; email: string }) {
    return (await this.json<{ name: string }>('/api/workspace/name', { method: 'PATCH', body: JSON.stringify({ name, by }) })).name;
  }
  tree() { return this.json<{ files: TreeFile[]; folders?: { path: string; readers?: string; writers?: string }[]; orders?: Record<string, string[]> }>('/api/tree'); }
  /** A folder's order (0093): its files' and folders' names as arranged ('' the top level; none: by name). */
  /** A document's header fields set, open or not (0096). */
  setHeader(path: string, fields: Record<string, unknown>, by: { name: string; email: string; color: string }) { return this.json<{ path: string; commit: string | null }>('/api/documents/header', { method: 'POST', body: JSON.stringify({ path, fields, by }) }); }
  setOrder(folder: string, names: string[]) { return this.json<{ folder: string; names: string[] }>('/api/order', { method: 'POST', body: JSON.stringify({ folder, names }) }); }
  /** A file's or folder's permissions (0069). */
  permissions(path: string) { return this.json<PermissionsInfo>(`/api/permissions?path=${encodeURIComponent(path)}`); }
  /** Say a file's or folder's permissions: who may change it, who reads it (null: as its folder says; omitted: as it is). */
  setPermissions(path: string, change: { write?: string[] | null; read?: string[] | null }) { return this.json<PermissionsInfo>('/api/permissions', { method: 'POST', body: JSON.stringify({ path, ...change }) }); }
  /** A document's room; with `draft`, one with no file yet may open, empty (0097). */
  room(path: string, draft = false) { return this.json<RoomInfo>(`/api/rooms?path=${encodeURIComponent(path)}${draft ? '&draft=1' : ''}`); }
  async fileText(path: string) { return (await this.req(`/api/files?path=${encodeURIComponent(path)}`)).text(); }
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
  /** How much the workspace's history takes on the host's computer, in bytes (0108). */
  storage() { return this.json<{ history: number }>('/api/storage'); }
  /** Who made a commit, and when (ISO). */
  commitInfo(hash: string) { return this.json<{ author: string; date: string }>(`/api/commits/${encodeURIComponent(hash)}`); }
  createFolder(path: string) { return this.json('/api/folders', { method: 'POST', body: JSON.stringify({ path }) }); }
  createFile(path: string, content = '') { return this.json('/api/files', { method: 'POST', body: JSON.stringify({ path, content }) }); }
  /** Rename or move a file or folder; for a document, `title` also gives it a new title (`to` may then equal `from`). */
  renameFile(from: string, to: string, title?: string) { return this.json('/api/files', { method: 'PATCH', body: JSON.stringify({ from, to, title }) }); }
  deleteFile(path: string) { return this.json(`/api/files?path=${encodeURIComponent(path)}`, { method: 'DELETE' }); }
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
  rules() { return this.json<RulesInfo>('/api/rules'); }
  /** Make a clash's losing change again, on purpose, after both (0078). */
  redoClash(op: string) { return this.json<RulesInfo>(`/api/clashes/${encodeURIComponent(op)}/redo`, { method: 'POST' }); }
  /** Found a workspace from before 0066 again, as its owner (0078). */
  /** Who reads a file: everyone in the workspace (null), or an audience (people's IDs, `group:<name>`, `admins`) (0066). */
  setAudience(path: string, audience: string[] | null) { return this.json<FileAccess>('/api/audience', { method: 'POST', body: JSON.stringify({ path, audience }) }); }
  /** Say who may change a path (people's IDs, `group:<name>`, `admins`); none takes the rule away. */
  setRule(path: string, by: string[]) { return this.json<RulesInfo>('/api/rules', { method: 'POST', body: JSON.stringify({ path, by }) }); }
  /** Put someone in a group as admin or member, or take them out (null). */
  setGroupRole(group: string, who: string, role: 'admin' | 'member' | null) { return this.json<RulesInfo>(`/api/groups/${encodeURIComponent(group)}`, { method: 'POST', body: JSON.stringify({ who, role }) }); }
  /** Make someone of the workspace an admin or a member (an admin's to do, 0066). */
  setRole(id: string, role: 'admin' | 'member') { return this.json<PeopleInfo>(`/api/peers/people/${encodeURIComponent(id)}`, { method: 'POST', body: JSON.stringify({ role }) }); }
  /** Give the owner's role to someone in the workspace (the owner's to do, 0070). */
  makeOwner(id: string) { return this.json<PeopleInfo>(`/api/peers/owner/${encodeURIComponent(id)}`, { method: 'POST' }); }
  /** Take someone out of the workspace, with their devices (an admin's to do; or yourself). */
  removePerson(id: string) { return this.json<PeopleInfo>(`/api/peers/people/${encodeURIComponent(id)}`, { method: 'DELETE' }); }
  createLink(o: { hours: number | null; once: boolean; role?: 'admin' | 'member' | 'server' }) { return this.json<InviteLinkInfo & { link: string }>('/api/peers/links', { method: 'POST', body: JSON.stringify(o) }); }
  revokeLink(id: string) { return this.json(`/api/peers/links/${encodeURIComponent(id)}`, { method: 'DELETE' }); }
  /** Show an invite link made here, or your identity, as a pairing code (0171): its id, its words, and when it ends. */
  offerPairing(kind: 'invite' | 'identity', line?: string) { return this.json<PairingOffer>('/api/pair', { method: 'POST', body: JSON.stringify({ kind, line }) }); }
  /** How a pairing code shown here is going. */
  pairingState(id: string) { return this.json<{ state: PairingState }>(`/api/pair/${encodeURIComponent(id)}`).then((r) => r.state); }
  /** Stop showing a pairing code. */
  cancelPairing(id: string) { return this.json(`/api/pair/${encodeURIComponent(id)}`, { method: 'DELETE' }).then(() => undefined); }
  /** Remove a device from the workspace, for good (it keeps its copy). */
  /** Take a server out of the workspace, for good (0099): the owner's. */
  /** Take a server out (0099): invited back by a new link; `forGood` (its key lost or stolen), never with that key again. The owner's. */
  removeServer(key: string, forGood = false) { return this.json<PeopleInfo>(`/api/peers/servers/${encodeURIComponent(key)}${forGood ? '?for-good=1' : ''}`, { method: 'DELETE' }); }
  removeDevice(key: string) { return this.json<{ ok: boolean; revoked?: boolean }>(`/api/peers/devices/${encodeURIComponent(key)}`, { method: 'DELETE' }); }
  renameDevice(name: string) { return this.json<{ name: string }>('/api/peers/name', { method: 'POST', body: JSON.stringify({ name }) }); }
  /** Out of the workspace with no way back in (0138): this copy goes on as a workspace of its own, you its owner. */
  startAfresh() { return this.json<{ ok: boolean }>('/api/peers/afresh', { method: 'POST' }); }
  /** The syncs the host's components bring (the online copy), their targets, and whether people here may add and remove them. */
  syncs() { return this.json<{ canManage: boolean; syncs: SyncInfo[] }>('/api/syncs'); }
  addSyncTarget(sync: string, target: string) { return this.json<SyncInfo>(`/api/syncs/${encodeURIComponent(sync)}`, { method: 'POST', body: JSON.stringify({ target }) }); }
  removeSyncTarget(sync: string, name: string) { return this.json<SyncInfo>(`/api/syncs/${encodeURIComponent(sync)}/${encodeURIComponent(name)}`, { method: 'DELETE' }); }
  /** Devices (0181): whose account each reaches here (never the pairing), and what each can be sent. */
  pairedDevices() { return this.json<PairedDevicesInfo>('/api/devices'); }
  pairDevice(device: string, code: string) { return this.json<{ account: { name: string; limits?: string } }>('/api/devices/pair', { method: 'POST', body: JSON.stringify({ device, code }) }); }
  /** A pairing on all your computers or not, or allowed to be (0206). */
  shareDevice(device: string, change: { on?: boolean; allow?: boolean }) { return this.json<{ sharing: CredentialSharing }>('/api/devices/share', { method: 'POST', body: JSON.stringify({ device, ...change }) }); }
  unpairDevice(device: string) { return this.json<{ ok: boolean }>(`/api/devices/pair?device=${encodeURIComponent(device)}`, { method: 'DELETE' }); }
  /** A document's latest PDF (a folder compiled: its path ending in `/`) sent to a device: where it went. */
  /** What can be brought in from the devices paired here (0181, step 5). */
  deviceCaptures() { return this.json<{ captures: CaptureView[] }>(`${DEVICES}/captures`); }
  /** One brought in as a new document in `folder`: its path. */
  takeCapture(device: string, id: string, folder: string, by: { name: string; email: string }) {
    return this.json<{ path: string; files: number }>(`${DEVICES}/take`, { method: 'POST', body: JSON.stringify({ body: { device, id, folder }, by }) });
  }
  /** One brought in as a document linked to it (0191), kept in step from the device: its path. */
  linkCapture(device: string, id: string, folder: string, by: { name: string; email: string }) {
    return this.json<{ path: string; already?: boolean }>(`${DEVICES}/link`, { method: 'POST', body: JSON.stringify({ body: { device, id, folder }, by }) });
  }
  /** The Devices view (0181): each device, what was sent to it from here with its marks, its notebooks. */
  deviceOverview(fresh = false) { return this.json<{ devices: DeviceOverview[] }>(`${DEVICES}/overview${fresh ? '?fresh=1' : ''}`); }
  /** Every folder and document on a device, to browse. */
  deviceLibrary(device: string) { return this.json<{ entries: DeviceLibraryEntry[]; own: string | null }>(`${DEVICES}/library?device=${encodeURIComponent(device)}`); }
  /** One document of a device's library, read now: a file as it is there, or a notebook's pages. */
  async deviceDocument(device: string, id: string, o: { signal?: AbortSignal } = {}): Promise<DeviceDocument> {
    const res = await this.req(`${DEVICES}/document?device=${encodeURIComponent(device)}&id=${encodeURIComponent(id)}`, o.signal ? { signal: o.signal } : {});
    const type = res.headers.get('content-type') ?? '';
    if (type.startsWith('application/json')) return await res.json() as DeviceDocument;
    // Its name as the file is given (a feature's route names a file so: 0196, step 10).
    const name = decodeURIComponent(/filename\*=UTF-8''([^;]+)/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? '').replace(/\.epub$/, '');
    return { name, format: type === 'application/pdf' ? 'pdf' : 'epub', blob: await res.blob() };
  }
  /** The marks made on what was sent of a document (0181, step 2), each placed in its text now. */
  deviceMarks(path: string, fresh = false) { return this.json<{ marks: DeviceMark[]; problems: string[] }>(`${DEVICES}/marks?path=${encodeURIComponent(path)}${fresh ? '&fresh=1' : ''}`); }
  sendToDevice(device: string, path: string, comments?: SentComment[]) {
    return this.json<{ name: string; folder: string[]; device: string; inMargin?: number; atEnd?: number }>(`${DEVICES}/send`, { method: 'POST', body: JSON.stringify({ body: { device, path, ...(comments ? { comments } : {}) } }) });
  }
  /** Reference libraries (0177): the sources, whose key each has here (never the key), its libraries and which are on. */
  references() { return this.json<ReferencesInfo>('/api/references'); }
  connectReferences(source: string, key: string) { return this.json<{ account: ReferenceAccountInfo }>('/api/references/key', { method: 'POST', body: JSON.stringify({ source, key }) }); }
  /** A key on all your computers or not (0206). */
  shareReferences(source: string, on: boolean) { return this.json<{ sharing: CredentialSharing }>('/api/references/share', { method: 'POST', body: JSON.stringify({ source, on }) }); }
  disconnectReferences(source: string) { return this.json<{ ok: boolean }>(`/api/references/key?source=${encodeURIComponent(source)}`, { method: 'DELETE' }); }
  /** A library your key reaches switched on (searched when you type @) or off. */
  setReferenceLibrary(source: string, library: string, on: boolean) { return this.json<{ ok: boolean }>('/api/references/library', { method: 'POST', body: JSON.stringify({ source, library, on }) }); }
  /** Whether a library's notes may be edited in place from Kuraa (0191). */
  setReferenceEdits(source: string, library: string, edits: boolean) { return this.json<{ ok: boolean }>('/api/references/library', { method: 'POST', body: JSON.stringify({ source, library, edits }) }); }
  updateReferences(source?: string) { return this.json<{ libraries: { source: string; library: string; updated: string | null; size: number }[] }>('/api/references/update', { method: 'POST', body: JSON.stringify(source ? { source } : {}) }); }
  searchReferences(q: string, file: string | null, limit = 8) {
    return this.json<{ items: ReferenceMatchInfo[]; label?: string; reason?: string }>(`${LIBRARY}/search?q=${encodeURIComponent(q)}&limit=${limit}${file ? `&file=${encodeURIComponent(file)}` : ''}`);
  }
  cite(item: string, file: string | null, by: { name: string; email: string }) { return this.json<{ key: string; file: string }>(`${LIBRARY}/cite`, { method: 'POST', body: JSON.stringify({ body: { item, file: file ?? '' }, by }) }); }
  /** Browsing a library (0177, step 2): its collections, a page of its items, one item, what the workspace cites. */
  referenceCollections(source: string, library: string) {
    return this.json<{ collections: ReferenceCollectionView[]; updated: string | null; size: number; problem: string | null }>(`${LIBRARY}/collections?source=${encodeURIComponent(source)}&library=${encodeURIComponent(library)}`);
  }
  referenceItems(source: string, library: string, q: { collection?: string | null; text?: string; sort?: string; start: number; limit: number }) {
    const p = new URLSearchParams({ source, library, start: String(q.start), limit: String(q.limit) });
    if (q.collection) p.set('collection', q.collection);
    if (q.text) p.set('q', q.text);
    if (q.sort) p.set('sort', q.sort);
    return this.json<{ total: number; items: ReferenceListItem[] }>(`${LIBRARY}/items?${p}`);
  }
  referenceItem(id: string) { return this.json<ReferenceItemView>(`${LIBRARY}/item?id=${encodeURIComponent(id)}`); }
  citedReferences() { return this.json<{ cited: CitedEntryView[] }>(`${LIBRARY}/cited`); }
  /** Notes (0177, step 3): an item's, one read, one copied into the workspace. */
  referenceNotes(item: string) { return this.json<{ notes: ReferenceNoteView[]; read: boolean }>(`${LIBRARY}/notes?item=${encodeURIComponent(item)}`); }
  async referenceLibraryNotes(source: string, library: string) { return (await this.json<{ notes: ReferenceNoteView[] }>(`${LIBRARY}/notes?source=${encodeURIComponent(source)}&library=${encodeURIComponent(library)}`)).notes; }
  /** One of an item's files kept at its library (0179). */
  /** One of an item's files (0179), read as it comes, `progress` told how far (0185), stopped by `signal`. */
  async referenceFile(item: string, key: string, o: { progress?(got: number, total: number | null): void; signal?: AbortSignal } = {}) {
    const res = await this.req(`${LIBRARY}/file?item=${encodeURIComponent(item)}&key=${encodeURIComponent(key)}`, o.signal ? { signal: o.signal } : {});
    const said = Number(res.headers.get('content-length'));
    const total = res.headers.has('content-length') && Number.isFinite(said) ? said : null;
    const type = res.headers.get('content-type') ?? '';
    if (!res.body) return res.blob();
    const reader = res.body.getReader();
    const pieces: Uint8Array<ArrayBuffer>[] = [];
    let got = 0;
    o.progress?.(0, total);
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        pieces.push(value);
        got += value.length;
        o.progress?.(got, total);
      }
    } catch (e) {
      if (o.signal?.aborted) throw e;
      throw new ApiError(0, `The file stopped coming: ${(e as Error).message}`);
    }
    // Shorter than it was said to be: the source failed midway.
    if (total !== null && got < total) throw new ApiError(0, 'The file stopped coming before it was whole.');
    return new Blob(pieces, { type });
  }
  referenceNote(id: string) { return this.json<ReferenceNoteReadView>(`${LIBRARY}/note?id=${encodeURIComponent(id)}`); }
  copyReferenceNote(id: string, folder: string, by: { name: string; email: string }) {
    return this.json<{ path: string; lost: string[] }>(`${LIBRARY}/note/copy`, { method: 'POST', body: JSON.stringify({ body: { id, folder }, by }) });
  }
  newReferenceNote(item: string, file: string, by: { name: string; email: string }) {
    return this.json<{ note: ReferenceNoteView; linked: string | null }>(`${LIBRARY}/note/new`, { method: 'POST', body: JSON.stringify({ body: { item, file }, by }) });
  }
  /** A new note on an item, empty, to be written in place (0239). */
  async startReferenceNote(item: string) {
    return (await this.json<{ note: ReferenceNoteView }>(`${LIBRARY}/note/start`, { method: 'POST', body: JSON.stringify({ body: { item } }) })).note;
  }
  /** Linked documents (0177, step 3): one made from a note, how each stands (kept in step first, `now`), one unlinked. */
  linkReferenceNote(id: string, folder: string, by: { name: string; email: string }) {
    return this.json<{ path: string; already?: boolean }>(`${LIBRARY}/note/link`, { method: 'POST', body: JSON.stringify({ body: { id, folder }, by }) });
  }
  async referenceLinks(now = false) {
    return (await this.json<{ links: ReferenceLinkView[] }>(now ? `${LIBRARY}/links/sync` : `${LIBRARY}/links`, now ? { method: 'POST', body: JSON.stringify({ body: {} }) } : undefined)).links;
  }
  async unlinkReferenceNote(path: string, by: { name: string; email: string }) {
    await this.json<{ ok: boolean }>(`${LIBRARY}/links/unlink`, { method: 'POST', body: JSON.stringify({ body: { path }, by }) });
  }
  async takeOverReferenceLink(path: string, by: { name: string; email: string }) {
    return (await this.json<{ links: ReferenceLinkView[] }>(`${LIBRARY}/links/take-over`, { method: 'POST', body: JSON.stringify({ body: { path }, by }) })).links;
  }
  /** A document's link to something outside the workspace (0191), and how it stands; null where it has none. */
  async outsideLink(path: string) {
    return (await this.json<{ link: OutsideLinkView | null }>(`/api/outside-links?path=${encodeURIComponent(path)}`)).link;
  }
  /** A document unlinked: what it is linked to taken out of its header; the document stays, the workspace's own. */
  async unlinkOutside(path: string, by: { name: string; email: string }) {
    await this.json<{ ok: boolean }>('/api/outside-links/unlink', { method: 'POST', body: JSON.stringify({ path, by }) });
  }
  /** A note edited in place (0177, step 3): read to edit, what was typed sent, a key for an item cited in it. */
  editReferenceNote(id: string) { return this.json<ReferenceNoteEditing>(`${LIBRARY}/note/edit?id=${encodeURIComponent(id)}`); }
  saveReferenceNote(id: string, text: string, base: string, version: number) {
    return this.json<ReferenceNoteSaved>(`${LIBRARY}/note/save`, { method: 'POST', body: JSON.stringify({ body: { id, text, base, version } }) });
  }
  async referenceNoteKey(item: string) { return (await this.json<{ key: string }>(`${LIBRARY}/note/key?item=${encodeURIComponent(item)}`)).key; }
  linkDocumentToNote(id: string, path: string, by: { name: string; email: string }) {
    return this.json<{ path: string }>(`${LIBRARY}/note/link-document`, { method: 'POST', body: JSON.stringify({ body: { id, path }, by }) });
  }
  updateCitedReferences(entries: { file: string; key: string }[] | undefined, by: { name: string; email: string }) {
    return this.json<{ updated: number }>(`${LIBRARY}/cited/update`, { method: 'POST', body: JSON.stringify({ body: entries ? { entries } : {}, by }) });
  }
  /** You on this computer (keys), where the host lets people using the app manage them (else a 404). */
  person() { return this.json<{ person: PersonInfo }>('/api/person').then((r) => r.person); }
  revokeKey(key: string) { return this.json('/api/person/revoke', { method: 'POST', body: JSON.stringify({ key }) }); }
  createPerson(name: string) { return this.json('/api/person', { method: 'POST', body: JSON.stringify({ name }) }); }
  importPerson(line: string) { return this.json('/api/person/import', { method: 'POST', body: JSON.stringify({ line }) }); }
  exportPerson() { return this.json<{ line: string }>('/api/person/export').then((r) => r.line); }
  recoveryLine() { return this.json<{ line: string }>('/api/person/recovery').then((r) => r.line); }
  recoverySaved() { return this.json('/api/person/recovery/saved', { method: 'POST' }); }
  previewRecovery(line: string) { return this.json<{ id: string; name: string; keys: string[] }>('/api/person/recover/preview', { method: 'POST', body: JSON.stringify({ line }) }); }
  recover(line: string, drop: string[]) { return this.json('/api/person/recover', { method: 'POST', body: JSON.stringify({ line, drop }) }); }
  /** A code a browser on a server shows (0170): which server, and the key its seat for you would sign with. */
  askServer(address: string, code: string) { return this.json<ServerAsk>('/api/person/server/ask', { method: 'POST', body: JSON.stringify({ address, code }) }); }
  /** Approve it: your identity vouches for that key, there. */
  approveServer(address: string, code: string, key: string) { return this.json('/api/person/server/approve', { method: 'POST', body: JSON.stringify({ address, code, key }) }); }
  /** Sync; how many changes came in, and how many conflicts their merges kept. */
  sync() { return this.json<{ ok: boolean; message: string; brought?: number; conflicts?: number }>('/api/sync', { method: 'POST' }); }
  runs(path: string) { return this.json<{ runs: RunRecord[]; pending: RunRecord[]; session: RunSessionInfo }>(`/api/runs?path=${encodeURIComponent(path)}`); }
  run(req: RunRequest) { return this.json<RunRecord>('/api/runs', { method: 'POST', body: JSON.stringify(req) }); }
  interruptRuns(path: string) { return this.json('/api/runs/interrupt', { method: 'POST', body: JSON.stringify({ path }) }); }
  restartRuns(path: string) { return this.json('/api/runs/restart', { method: 'POST', body: JSON.stringify({ path }) }); }
  packages(engine: string) { return this.json<{ packages: PackageInfo[] }>(`/api/packages?engine=${encodeURIComponent(engine)}`).then((r) => r.packages); }
  installPackages(engine: string, refs: string[], by: { name: string; email: string; color: string }) { return this.json<PackageResult>('/api/packages/install', { method: 'POST', body: JSON.stringify({ engine, refs, by }) }); }
  removePackages(engine: string, names: string[], by: { name: string; email: string; color: string }) { return this.json<PackageResult>('/api/packages/remove', { method: 'POST', body: JSON.stringify({ engine, names, by }) }); }
  /** What a document can be rendered to here, and its latest renders. */
  renders(path: string) { return this.json<RenderInfo>(`/api/renders?path=${encodeURIComponent(path)}`); }
  /** Render a document (or join its render under way); a failure to start comes back as a failed state. */
  async render(path: string, format: RenderFormat, by: { name: string; email: string; color: string }, compile?: Json, comments?: SentComment[]): Promise<RenderState> {
    try {
      return await this.json<RenderState>('/api/renders', { method: 'POST', body: JSON.stringify({ path, format, by, ...(compile !== undefined ? { compile } : {}), ...(comments?.length ? { comments } : {}) }) });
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
  /** A font file one of them brings (0212, step 3), by its place in its `fontFiles`: its bytes, checked by the host. */
  async themeFont(id: string, n: number): Promise<ArrayBuffer> { return (await this.req(`/api/themes/${encodeURIComponent(id)}/fonts/${n}`)).arrayBuffer(); }
  /** Components' client halves the host serves (0196, step 6): each component's id, and where its module is. */
  componentClients() { return this.json<{ clients: { id: string; url: string }[] }>('/api/component-clients').then((r) => r.clients); }
  /** A block's drawing for renders (0196, step 12), drawn here and kept by the host, which checks it again. */
  keepDrawing(d: KeptDrawing) { return this.json<{ kept: boolean }>('/api/drawings', { method: 'POST', body: JSON.stringify(d) }); }
  /** Features (0082): how each the host has stands for this workspace. */
  features() { return this.json<{ features: FeatureStatus[] }>('/api/features').then((r) => r.features); }
  /** Features the workspace has on that this host lacks, by id (0201). */
  missingFeatures() { return this.json<{ missing?: string[] }>('/api/features').then((r) => r.missing ?? []); }
  /** Turn a feature on or off for this workspace, or change its settings there: committed, for everyone in it. */
  setFeature(id: string, change: { on?: boolean; settings?: FeatureSettings }, by: { name: string; email: string; color: string }) {
    return this.json<FeatureStatus>(`/api/features/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ ...change, by }) });
  }
  /** Everyone's own files beside a document by a companion suffix (0082), as they are or at a commit. */
  companions(path: string, suffix: string, commit?: string) {
    return this.json<{ companions: { person: string; path: string; text: string }[] }>(`/api/companions?path=${encodeURIComponent(path)}&suffix=${encodeURIComponent(suffix)}${commit ? `&commit=${encodeURIComponent(commit)}` : ''}`).then((r) => r.companions);
  }
  /** One of a feature's own routes (/api/features/<id>/<path>), as the person asking. */
  featureRequest(id: string, method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, body: Json | undefined, by: { name: string; email: string; color: string }) {
    const url = `/api/features/${encodeURIComponent(id)}/${path.replace(/^\/+/, '')}`;
    return this.json<Json>(url, method === 'GET' ? {} : { method, body: JSON.stringify({ body, by }) });
  }
  clearRuns(path: string, chunk?: ChunkRef) { return this.json('/api/runs/clear', { method: 'POST', body: JSON.stringify({ path, chunk }) }); }
}

/** A workspace of a hub (a host holding many; see the host's hub.ts). */
export interface HubWorkspace {
  id: string;
  name: string;
  /** Its folder, on the hub's computer. */
  path: string;
  /** It syncs with other devices. */
  peers: boolean;
  /** Why it is not open, if it is not. */
  error?: string;
  /** It is still opening (0103): what is asked of it waits until it has. */
  opening?: boolean;
  /** The cloud storage service keeping its folder ("iCloud Drive"), if one does (0103). */
  cloud?: string;
}

/** A pairing code shown (0171): waiting for the other computer, or how it ended. */
export type PairingState = 'waiting' | 'paired' | 'expired' | 'refused' | 'cancelled';
export interface PairingOffer { id: string; code: string; expires: number }
/** Where a pairing code comes from and is watched: for an invite link, or your identity. */
export interface PairingSource {
  start(): Promise<PairingOffer>;
  state(id: string): Promise<PairingState>;
  cancel(id: string): Promise<void>;
}

/**
 * How a join is going (the host's hub.ts, JoinStatus): waiting for the hub to
 * finish adding another workspace; looking for a computer the workspace is on;
 * connected to one and being let in; copying the workspace from it; opening it.
 * `slowNetwork`: this computer's network makes direct connections take a few tries.
 */
export interface JoinStatus {
  step: 'pairing' | 'waiting' | 'looking' | 'letting-in' | 'copying' | 'opening';
  slowNetwork: boolean;
  from?: string;
}

/** A hub's workspaces, and what people may do with them. */
export interface HubList {
  workspaces: HubWorkspace[];
  /** People may add workspaces, and take them off the list. */
  canAdd: boolean;
  /** People may invite others to its workspaces. */
  canInvite: boolean;
  /** Any folder on the host's computer may be opened as a workspace. */
  canOpenFolder?: boolean;
  /** The Preferences may be changed here. */
  canChangeSettings?: boolean;
  /** Why Preferences, opening folders and your identity are not available here, if they are not. */
  ownerOff?: string;
  /** Where new workspaces go (and one moved out of a cloud service's folder), where people may add them. */
  folder?: string;
}

/** The owner's settings (the host's settings.ts), as the Preferences dialog edits them. */
export interface HubSettings {
  bootstrap: string[];
  /** Relays to go through to computers that cannot be reached directly, by key. */
  relays: string[];
  runCode: boolean;
  environment: string | null;
  rImages: string[];
  memory: string | null;
  cpus: number | null;
  disk: string | null;
  allowWrite: boolean;
  allowNetwork: boolean;
  allowInstalls: boolean;
  renderWhereCodeRuns: boolean;
  dataDir: string | null;
  saveSeconds: number | null;
  versionSeconds: number | null;
  workspaces: string | null;
}

/** What the Preferences dialog shows. */
export interface SettingsView {
  settings: HubSettings;
  /** Those set by flags, which win over the settings. */
  fromFlags: (keyof HubSettings)[];
  defaults: { memory: string; cpus: number; disk: string; saveSeconds: number; versionSeconds: number };
  defaultWorkspaces: string;
  defaultDataDir: string;
  environments: { id: string; label: string; available: boolean; message: string }[];
  formats: { id: string; label: string }[];
  /** The features the host has loaded (0082). */
  features: { id: string; label: string; description: string }[];
  /** New workspaces can be added (where they go is a setting). */
  canAdd: boolean;
  /** Components from packages (0196, step 8), loaded or not, as each says it is. */
  components: ComponentInfo[];
  /** The Components folder, which Add from a folder… adds to; null where the host has none. */
  componentsFolder: string | null;
  /** Started without components from elsewhere (0196, §7). */
  withoutComponents: boolean;
}

/** A component from a package, as Settings shows it (the host's component-packages.ts). */
export interface ComponentInfo {
  id: string | null;
  label: string;
  version: string | null;
  description: string | null;
  author: string | null;
  homepage: string | null;
  funding: string | null;
  from: 'flag' | 'folder';
  path: string;
  brings: ('feature' | 'format' | 'theme' | 'style' | 'run' | 'client')[];
  problem: string | null;
  removed?: boolean;
}

/** The folders in one of the host's computer's folders, to choose one. */
export interface FolderListing {
  path: string;
  parent: string | null;
  home: string;
  folders: { name: string; path: string }[];
}

/** Opening a folder that is not yet a git repository: what to ask before making it one. */
export interface NotRepository {
  name: string;
  path: string;
  entries: number;
}

/** A hub's own API: its workspaces, and adding them. Each workspace is a host at `<hub>/w/<id>`. */
/** A signature a seat waits for (0174): what each of the person's present keys would sign (hex), and the change in words. */
export interface SigningAsked {
  id: string;
  messages: Record<string, string>;
  what: string;
  until: number;
}

export class HubApi extends HostApi {
  /** Signatures this seat waits for from the person's present key (0174); none where it has no such key. */
  signing() { return this.json<{ asked: SigningAsked[] }>('/hub/api/signing'); }
  answerSigning(id: string, answer: { key: string; signature: string }) { return this.json<{ ok: true }>(`/hub/api/signing/${encodeURIComponent(id)}`, { method: 'POST', body: JSON.stringify(answer) }); }
  refuseSigning(id: string) { return this.json<{ ok: true }>(`/hub/api/signing/${encodeURIComponent(id)}`, { method: 'POST', body: JSON.stringify({ refuse: true }) }); }

  /**
   * The hub's workspaces; null if the address is a host started on its own,
   * not a hub.
   */
  async workspaces(): Promise<HubList | null> {
    try {
      return await this.json<HubList>('/hub/api/workspaces');
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  }

  /** A new workspace: a folder made a git repository. */
  async create(name: string): Promise<HubWorkspace> {
    return (await this.json<{ workspace: HubWorkspace }>('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name }) })).workspace;
  }

  /** A workspace joined from an invite link, called what it calls itself (0061); `progress`: an id to ask how it is going by (joinStatus) meanwhile. */
  async join(invitation: string, progress?: string): Promise<HubWorkspace> {
    return (await this.json<{ workspace: HubWorkspace }>('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'join', invitation, progress }) })).workspace;
  }

  /** How a join is going, by the id given to join; null if it is not under way (yet, or any more). */
  async joinStatus(progress: string): Promise<JoinStatus | null> {
    try {
      return await this.json<JoinStatus>(`/hub/api/joins/${encodeURIComponent(progress)}`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  }

  /**
   * Open a folder of the host's computer as a workspace. One that is not yet a
   * repository is made one only with `init`; without, the answer is what to ask first.
   */
  async openFolder(path: string, init = false): Promise<{ workspace: HubWorkspace } | { notRepository: NotRepository }> {
    try {
      return await this.json<{ workspace: HubWorkspace }>('/hub/api/workspaces/open', { method: 'POST', body: JSON.stringify({ path, init }) });
    } catch (e) {
      const notRepository = e instanceof ApiError && e.status === 409 ? (e.body as { notRepository?: NotRepository } | undefined)?.notRepository : undefined;
      if (notRepository) return { notRepository };
      throw e;
    }
  }

  /** The folders in a folder of the host's computer (from home, if none is given). */
  folders(path: string | null, hidden = false) {
    return this.json<FolderListing>(`/hub/api/folders?${new URLSearchParams({ ...(path ? { path } : {}), ...(hidden ? { hidden: '1' } : {}) })}`);
  }

  /** The owner's settings, for Preferences. */
  settings() { return this.json<SettingsView>('/hub/api/settings'); }
  /** Save the settings; answers once every workspace has reopened with them. */
  saveSettings(s: HubSettings) { return this.json<SettingsView>('/hub/api/settings', { method: 'PUT', body: JSON.stringify(s) }); }
  /** Add a component from a folder of the host's computer (0196, step 8): answers once every workspace has reopened with it. */
  addComponent(path: string) { return this.json<SettingsView>('/hub/api/components', { method: 'POST', body: JSON.stringify({ path }) }); }
  /** Take a component out of the Components folder: in use until the app starts again. */
  removeComponent(id: string) { return this.json<SettingsView>(`/hub/api/components/${encodeURIComponent(id)}`, { method: 'DELETE' }); }
  /** Your settings, where the hub keeps them (0205); null where it does not (the page keeps them, as before). */
  async you(): Promise<YouSettings | null> {
    try {
      return (await this.json<{ settings: YouSettings }>('/hub/api/you')).settings;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }
  /** Change some of your settings (with `fill`, only those not set yet); what they are now. */
  changeYou(change: YouSettings, fill = false) {
    return this.json<{ settings: YouSettings }>('/hub/api/you', { method: 'PATCH', body: JSON.stringify({ change, ...(fill ? { fill } : {}) }) }).then((r) => r.settings);
  }

  /** Take a workspace off the list (its folder stays). */
  remove(id: string) {
    return this.json(`/hub/api/workspaces/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  /** Move a workspace's folder out of one a cloud storage service keeps, into the hub's folder for new workspaces (0103). */
  async move(id: string): Promise<HubWorkspace> {
    return (await this.json<{ workspace: HubWorkspace }>(`/hub/api/workspaces/${encodeURIComponent(id)}/move`, { method: 'POST' })).workspace;
  }

  /** The API of one of the hub's workspaces. */
  workspaceApi(id: string): HostApi {
    return new HostApi(`${this.baseUrl.replace(/\/$/, '')}/w/${encodeURIComponent(id)}`, this.token);
  }
}

/** What a server says of a code its sign-in page shows (0170), asked from your computer. */
export interface ServerAsk {
  /** What it is called, its domain and its own key. */
  name: string;
  domain: string;
  server: string;
  /** The key your seat there signs with: what your identity vouches for. */
  key: string;
  /** Your name, as your identity says it. */
  you: string;
  /** The browser waiting with the code, as it says (its kind and system), and when it asked: approve only your own. */
  browser?: string;
  asked?: number;
}
