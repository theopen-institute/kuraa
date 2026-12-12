// The host's HTTP surface. Every /api and /git request needs the workspace token.
//
// The API is a table of routes, grouped by what they are about (the workspace,
// running code, files, history, devices). A route is a method, a path (exact, or
// a pattern whose groups the handler reads), and a handler given the request in
// a context.
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { hashing, randomBytes, sameSecret } from './crypto.js';
import { constants, existsSync, lstatSync, readFileSync, statSync } from 'node:fs';
import { mkdir, open, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, join, resolve, sep } from 'node:path';
import sirv from 'sirv';
import type { ChunkRef } from '@kuraa-writer/run-kit';
import { personFileOf, type Host } from './host.js';
import type { PersonHere } from './person-scope.js';
import type { RunDescription } from './runner.js';
import { isoTime } from './repository.js';
import { z } from 'zod';
import { body, checked, given, opaque, passOver, personOf, query } from './input.js';
import { MERGE_AUTHOR } from './merging.js';
import { oneLine } from './messages.js';
import { HttpError, NotAllowed } from './errors.js';
import { hasGitProgram } from './repositoryLibgit.js';
import { renameOver } from './files.js';
import { checkPortable, commitRestored, deleteFile, lexists, renameFile } from './file-moves.js';
import { nothingWritten } from './nothing-written.js';
import { renderRoutes } from './render-routes.js';
import { toolRoutes } from './tool-routes.js';
import { credentialRoutes } from './credential-routes.js';
import { accountRoutes } from './account-routes.js';
import { accountAct, callAccount, forgetAccount, handYouAgain, readAccount, tellDeviceGone } from './serverAccount.js';
import { keepSealKey } from './sealing.js';
import { personRoute } from './person-parts.js';
import { serveTyped } from './feature-routes.js';
import { outsideLinkRoutes } from './outside-links.js';
import { writingRoutes } from './writing.js';
import { openFileRoutes } from './open-files.js';
import { FormatServices } from './format-services.js';
import { SIGN_IN_WORDS, isPairCode, parseWords } from './peers/words.js';
import { corsHeaders, hostAllowed, refuseHost } from './origins.js';
import { clientUrl, serveComponentFile } from './component-packages.js';
import { forSeat } from './youStore.js';
import type { BytesReply } from '@kuraa-writer/feature-kit';
import { ownerOf } from '@kuraa-writer/host-kit';
import { fontType } from '@kuraa-writer/theme-kit';
import { ORDER_FILE, followOrders, ordersAfterRestore, readOrders, writeOrders } from './order.js';
import { HELD_ID } from './deleted-files.js';
import { errorBody } from './error-kinds.js';
import { RepositoryNotDeleted } from './backups.js';
import { create as contentDisposition } from 'content-disposition';
import { isHexKey } from './peers/shapes.js';
import { SLOW_MS } from './serial.js';

/** The most a JSON request body may be. Files are made with their content in one, so it is generous. */
export const MAX_BODY = 64 * 1024 * 1024;

/** Nothing there (204): asked where there may be none, and there is none. */
function send204(res: ServerResponse): void {
  res.writeHead(204, { 'cache-control': 'no-store' });
  res.end();
}

export function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

/** A media type as a response names one: type/subtype, and parameters; anything else is sent as bytes. */
const MEDIA_TYPE = /^[a-z0-9][a-z0-9!#$&^_.+-]{0,126}\/[a-z0-9][a-z0-9!#$&^_.+-]{0,126}(?:\s*;\s*[a-z0-9-]+=[a-z0-9._-]+)*$/i;

/**
 * A file a feature's route answers with (0196, step 10): its bytes, or streamed. Sent so that, opened alone on the
 * host's address, it runs nothing and reaches nothing, whatever its type says (as a rendered page is sent), and is
 * never read as another type than it says.
 */
export async function sendFeatureFile(res: ServerResponse, status: number, file: BytesReply): Promise<void> {
  const type = MEDIA_TYPE.test(file.type) ? file.type : 'application/octet-stream';
  const name = file.name?.replace(/[\u0000-\u001f\u007f/\\]/g, '').slice(0, 200);
  res.writeHead(status, {
    'content-type': type,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'content-security-policy': "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline' data:; font-src data:; media-src data:",
    ...(file.size !== undefined ? { 'content-length': file.size } : {}),
    // Its name as RFC 6266 says (the content-disposition library: a plain name where one will do, else one encoded
    // with a plain fallback; by hand, a name with an apostrophe was not one a browser could read).
    ...(file.download || name ? { 'content-disposition': contentDisposition(name || undefined, { type: file.download ? 'attachment' : 'inline' }) } : {}),
  });
  if (file.data instanceof Uint8Array) {
    res.end(file.data);
    return;
  }
  // The page gone stops it; one failing midway ends the answer short, which the page takes for a failure.
  try {
    await pipeline(Readable.from(file.data), res);
  } catch (e) {
    if (!res.destroyed) res.destroy(e as Error);
  }
}

/**
 * A request's body, as JSON. Only one that says it is JSON (0136): a page anywhere can send a body as
 * a form's or as plain text without the browser asking this host first, and one that is JSON only
 * when it says so is never such a request. A request with no body need not say what it is.
 */
export async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  if ((req.headers['content-type'] ?? '').split(';')[0]!.trim().toLowerCase() !== 'application/json') {
    const none = req.headers['transfer-encoding'] === undefined && (req.headers['content-length'] === undefined || Number(req.headers['content-length']) === 0);
    if (none) return {};
    throw new HttpError(415, 'A request with a body says it is JSON (content-type: application/json)');
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > MAX_BODY) throw new HttpError(413, 'Request too large');
    chunks.push(c as Buffer);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  if (!text) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new HttpError(400, 'Invalid JSON');
  }
}

/** A request's body, as JSON, checked against a schema (input.ts): refused (400) with what is wrong first. */
export async function readChecked<S extends z.ZodType>(req: IncomingMessage, schema: S): Promise<z.output<S>> {
  return checked(schema, await readBody(req));
}

/** The URL to reach a server listening at an address, from this computer. */
export function localUrl(addr: AddressInfo): string {
  const hostname = addr.address.includes(':') ? `[${addr.address}]` : addr.address;
  return `http://${hostname === '0.0.0.0' ? '127.0.0.1' : hostname}:${addr.port}`;
}

/**
 * The token a request gives. As a password (`git`: HTTP basic auth) only where git's clients ask,
 * under /git (0136): a browser keeps a name and password once given and sends them by itself, with
 * requests a page elsewhere makes too, so the API takes the token only as a header a page must set.
 */
export function tokenOf(req: IncomingMessage, o: { git?: boolean } = {}): string | null {
  const auth = req.headers.authorization ?? '';
  if (auth.startsWith('Bearer ')) return auth.slice(7);
  if (o.git && auth.startsWith('Basic ')) {
    // git sends the token as the password of HTTP basic auth.
    const decoded = Buffer.from(auth.slice(6), 'base64').toString('utf8');
    return decoded.slice(decoded.indexOf(':') + 1);
  }
  return null;
}

/** Whether a token given matches, in time that does not depend on where they differ. Nothing matches an empty one. */
export function sameToken(given: string | null | undefined, token: string): boolean {
  if (typeof given !== 'string' || !token) return false;
  const digest = (s: string) => hashing('sha256').update(s).digest();
  return sameSecret(digest(given), digest(token));
}

/**
 * What this host runs, for the page: as the runner describes it, and where code cannot run here (off, or where it runs
 * not there), which other device could (0368), in words.
 */
async function runInfo(host: Host): Promise<RunDescription & { elsewhere?: string; runsFor?: RunsFor[] }> {
  const run = await host.runner.describe();
  // The devices that would run code for this one (0368): chunks they run get controls here too, sent to them.
  const runsFor = (await host.peers?.runningFor().catch(() => []) ?? []).map((d) => ({
    device: d.name,
    online: d.online,
    engines: d.offers.flatMap((o) => (o.work === 'run' ? o.engines : [])),
  }));
  const withThem = runsFor.length ? { ...run, runsFor } : run;
  if (run.enabled && run.environment?.available) return withThem;
  const elsewhere = await host.whoRuns(run.engines.flatMap((e) => e.handles)).catch(() => null);
  return elsewhere ? { ...withThem, elsewhere } : withThem;
}

/** A device that would run code for this one (0368), as the page is told: online now or not, and what it runs. */
interface RunsFor {
  device: string;
  online: boolean;
  engines: { id: string; label: string; handles: string[] }[];
}

// ---------------------------------------------------------------------------
// What requests send (input.ts): the shapes routes share.

/** A query (or body) naming a path. */
const PathIn = z.object({ path: given('path') });
/** A rule's path (0069): a file, a folder (with its /), or '' (or /) for everything in the workspace; there, but maybe empty. */
const rulePath = z.string({ error: 'Missing path' });
const RulePathIn = z.object({ path: rulePath });

/** A chunk a request names, to clear its outputs; absent (or null) for every chunk. Anything else is refused. */
const notChunk = { error: 'Not a chunk' };
const ChunkRefIn = z.object({ label: z.string(notChunk).nullable(), index: z.number(notChunk), codeHash: z.string(notChunk) }, notChunk)
  .nullish().transform((c): ChunkRef | undefined => c ?? undefined);

/** A chunk to run: where it is in its document and its code's hash; its label and whether it is part of one, if said. */
const RunChunkIn = z.object({
  index: z.number({ error: 'Missing chunk' }),
  codeHash: z.string({ error: 'Missing chunk' }),
  label: z.string().nullable().catch(null),
  partial: z.boolean().catch(false),
}, { error: 'Missing chunk' });

/** A list of names some people, groups or admins, as a permission or a rule names them. */
const whom = (message: string) => z.array(z.string({ error: message }), { error: message });

// ---------------------------------------------------------------------------
// Routes

/** What a route is given; `H`, what it answers through: a workspace's host, or for your identity's routes, PersonHere. */
export interface Context<H = Host> {
  host: H;
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  q: URLSearchParams;
  /** The groups of a pattern path. */
  params: string[];
}

export interface Route<H = Host> {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  path: string | RegExp;
  handle(c: Context<H>): Promise<void> | void;
}

const route = <H = Host>(method: Route['method'], path: Route['path'], handle: Route<H>['handle']): Route<H> => ({ method, path, handle });

/** Whether a workspace path is a file that is there (itself, not a link to one) and of a kind this host opens. */
function isDocument(host: Host, path: string): boolean {
  try {
    return lstatSync(host.resolvePath(path)).isFile() && host.typeFor(path) !== undefined;
  } catch {
    return false;
  }
}

/** A workspace's name as a file's and its folder's in a zip (0701): what no system takes in a name made something else. */
export function copyName(name: string): string {
  return name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 100) || 'Workspace';
}

function requireRunning(host: Host, hint = ''): void {
  if (!host.runner.enabled) throw new HttpError(403, `Running code is turned off on this host.${hint}`);
}

const workspaceRoutes: Route[] = [
  route('GET', '/api/workspace', async ({ host, res }) => send(res, 200, {
    // Its own name, the same on every device (0061), read again in case it was changed outside the app.
    name: (await host.refreshName()) ?? host.name,
    named: host.sharedName !== null,
    branch: (await host.branchName()) ?? 'HEAD',
    head: await host.git.head(),
    // The formats on: document types, then shown types (0198).
    types: [...host.registry.all(), ...host.shown].map((t) => ({ id: t.id, label: t.label, version: t.version })),
    run: await runInfo(host),
    // Whether a file may be opened in this computer's own app for its kind (0301).
    opensFiles: !!host.options.opensFiles,
  })),

  // Rename the workspace for everyone (0061): a commit, synced to every device.
  route('PATCH', '/api/workspace/name', async ({ host, req, res }) => {
    const b = await readChecked(req, body({ name: opaque, by: opaque }));
    send(res, 200, { name: await host.rename(b.name, personOf(b.by) ?? undefined) });
  }),

  // A copy to send (0701): its files as everyone in it has them (the branch's last commit, what is open committed
  // first) and its settings (.kuraa/) with them, under a folder of its name, as a zip. Not its history, nor a space's
  // files (on refs of their own, never on a branch: spaces.ts), nor who is in it (.git/kuraa).
  route('GET', '/api/workspace/copy', async ({ host, res }) => {
    await host.serial(() => host.commitAll());
    const head = await host.git.head();
    const tree = head ? await host.git.treeAt(head) : null;
    if (!tree) throw new HttpError(409, 'There is nothing in it to copy yet');
    const name = copyName((await host.refreshName()) ?? host.name);
    const bytes = await host.git.zip(tree, name);
    res.writeHead(200, {
      'content-type': 'application/zip', 'content-length': bytes.length, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
      'content-disposition': contentDisposition(`${name}.zip`),
    });
    res.end(bytes);
  }),

  // Components: which engines and formats are on. Set by the host's flags; the app only shows them.
  route('GET', '/api/components', async ({ host, res }) => send(res, 200, await host.components())),

  route('GET', '/api/rooms', async ({ host, res, q }) => {
    // A new document with no file yet (draft=1, 0097): opened empty, its file made when there is first something
    // in it; only where a file could be made by this person (a name that travels, a folder they may change).
    const asked = query(z.object({ path: given('path'), draft: z.string().optional() }), q);
    const draft = asked.draft === '1';
    if (draft) {
      const path = host.relPath(asked.path);
      checkPortable(path);
      if (host.peers && !existsSync(host.resolvePath(path)) && !(await host.peers.access(path)).canWrite) throw new NotAllowed(`You may not make ${path}`);
    }
    const rec = await host.room(asked.path, { draft });
    send(res, 200, host.describe(rec));
  }),

  route('POST', '/api/versions', async ({ host, req, res }) => {
    // A message, if one is said; a document's own version, if a path is.
    const { message, path } = await readChecked(req, body({
      message: z.string().trim().min(1).optional().catch(undefined),
      path: z.string().min(1).optional().catch(undefined),
    }));
    if (path) {
      const rec = await host.room(path);
      return send(res, 200, { commit: await host.commitRoom(rec, message) });
    }
    await host.serial(() => host.commitAll(message));
    send(res, 200, { commit: await host.git.head() });
  }),

  route('POST', '/api/sync', async ({ host, res }) => {
    const result = await host.syncNow();
    send(res, result.ok ? 200 : 409, result);
  }),
];

// Running chunks (see runner.ts): progress and outputs reach clients as room
// messages. Packages for an engine (R): declared per workspace, stored once per host.
const runRoutes: Route[] = [
  route('GET', '/api/packages', async ({ host, res, q }) => {
    requireRunning(host);
    send(res, 200, { packages: await host.runner.listPackages(query(z.object({ engine: given('engine') }), q).engine) });
  }),

  ...(['install', 'remove'] as const).map((op) => route('POST', `/api/packages/${op}`, async ({ host, req, res }) => {
    requireRunning(host);
    // Packages by `refs` (or `names`, as older clients say), each a name or reference under 200 characters; others passed over.
    const ref = z.string().min(1).max(199);
    const b = await readChecked(req, body({ engine: given('engine'), refs: z.array(z.unknown()).optional().catch(undefined), names: opaque, by: opaque }));
    const engine = b.engine;
    const names = checked(passOver(ref), b.refs ?? b.names);
    const user = personOf(b.by);
    const result = op === 'install' ? await host.runner.installPackages(engine, names, user) : await host.runner.removePackages(engine, names, user);
    send(res, result.ok ? 200 : 422, result);
  })),

  route('GET', '/api/runs', async ({ host, res, q }) => {
    const path = host.relPath(query(PathIn, q).path);
    // With the runs this host asked other devices for (0368): the page's to stop, though it was loaded since.
    send(res, 200, { runs: await host.runsOf(path), pending: await host.pendingOf(path), session: host.runner.session(path), asked: host.askedOf(path) });
  }),

  route('POST', '/api/runs', async ({ host, req, res }) => {
    const b = await readChecked(req, body({ path: given('path'), engine: opaque, chunk: opaque, code: z.string().catch(''), header: z.string().catch('r'), by: opaque }));
    const path = host.relPath(b.path);
    // Only for a document that is there (0136): every path code is run for gets a session of its own,
    // a process with the memory a session may use, so a name alone must not start one.
    if (!isDocument(host, path)) throw new HttpError(404, `There is no document ${path} to run code for.`);
    const language = String(b.engine ?? '');
    const engine = host.runner.enabled ? host.runner.engineFor(language) : undefined;
    const { environment } = await host.runner.describe();
    const chunk = checked(RunChunkIn, b.chunk);
    const by = personOf(b.by, 'Anonymous')!;
    // Saving battery (0389): a device of the workspace that offers to run it asked first; where none does, run here.
    if (engine && environment?.available && host.budget.budget().battery === 'save' && host.peers) {
      const there = await host.runElsewhere({ path, language, code: b.code, chunk, color: by.color }, { name: by.name, color: by.color });
      if ('record' in there) {
        send(res, 202, there.record);
        return;
      }
    }
    if (engine && environment?.available) {
      send(res, 202, host.runner.run(path, { engine, code: b.code, header: b.header, chunk, by }));
      return;
    }
    // Not here: a device of the workspace that offers to run it, asked (0368). Its run comes back as that device's.
    const there = await host.runElsewhere({ path, language, code: b.code, chunk, color: by.color }, { name: by.name, color: by.color });
    if ('record' in there) {
      send(res, 202, there.record);
      return;
    }
    // Nowhere: why not here, and why not there (or who could, once online).
    const here = !host.runner.enabled ? 'Running code is off on this host.' : !engine ? `Nothing on this host runs ${language} chunks.` : environment?.message ?? 'No environment to run code in.';
    throw new HttpError(host.runner.enabled && engine ? 503 : 403, [here, there.why].filter(Boolean).join(' '));
  }),

  ...(['interrupt', 'restart', 'clear'] as const).map((op) => route('POST', `/api/runs/${op}`, async ({ host, req, res }) => {
    // Clearing outputs runs nothing: those another device published can be cleared on a device that runs no code. And
    // an interrupt reaches the devices this one asked to run code for the document (0368), code running here or not.
    if (op === 'restart') requireRunning(host, ' Whoever runs the host can turn it on.');
    const b = await readChecked(req, body({ path: given('path'), chunk: ChunkRefIn }));
    const path = host.relPath(b.path);
    if (op === 'interrupt') {
      if (host.runner.enabled) host.runner.interrupt(path);
      host.peers?.stopElsewhere(path);
    } else if (op === 'restart') await host.runner.restart(path);
    else await host.clearRuns(path, b.chunk);
    send(res, 200, { ok: true });
  })),
];

const fileRoutes: Route[] = [
  route('GET', '/api/tree', async ({ host, res }) => {
    const branch = (await host.branchName()) ?? 'HEAD';
    // With the files of the spaces this device holds (plain git is kept off them: spaces.ts).
    const paths = await host.listFiles();
    // Documents are shown by their title: null if one has none, absent for files that are not documents.
    const files = await host.treeEntries(paths, branch);
    // Companions (0082) and a document's own files (0109) say which document they are kept beside, when it is there:
    // the list shows them with it, not on their own.
    const listed = new Set(paths);
    for (const f of files) {
      const doc = host.belongsTo(f.path);
      if (doc && listed.has(doc)) f.of = doc;
    }
    // Who reads, and who may change, each file (where not everyone may), and folders with permissions of their own, in words (0066, 0069).
    const marks = host.peers ? await host.peers.marks(paths) : { files: new Map<string, object>(), folders: [] };
    for (const f of files) {
      const m = marks.files.get(f.path);
      if (m) Object.assign(f, m);
    }
    // The owner holds every space (0110) but their list shows only what its audience gives them (0687): the rest are
    // marked, kept from the list but known (a tab opened on one from Settings › Workspace stays).
    const left = host.peers ? await host.peers.notListed(paths) : new Set<string>();
    for (const f of files) if (left.has(f.path)) f.unlisted = true;
    // Folders in the order people arranged them (0093), by folder ('' for the top).
    const orders = Object.fromEntries(await readOrders(host.workspaceFiles, paths));
    send(res, 200, { files, folders: marks.folders, orders });
  }),

  // A document's header fields set (0096: a corkboard's synopsis, an outline's
  // status), open or not; committed, credited to whoever asked.
  route('POST', '/api/documents/header', async ({ host, req, res }) => {
    const fieldsAre = { error: 'fields: the header fields to set' };
    const b = await readChecked(req, body({
      path: given('path'),
      fields: z.record(z.string(), z.unknown(), fieldsAre).refine((f) => Object.keys(f).length > 0, fieldsAre),
      by: opaque,
    }));
    const path = host.relPath(b.path);
    const fields = b.fields;
    if (!existsSync(host.resolvePath(path))) throw new HttpError(404, 'No such file');
    if (host.peers && !(await host.peers.access(path)).canWrite) throw new NotAllowed(`You may not change ${path}`);
    // Committed with the header changes asked for while it waited its turn (0540): boxes ticked one after another.
    const commit = await host.setHeaderCommitted(path, fields, personOf(b.by));
    send(res, 200, { path, commit });
  }),

  // A folder's order (0093): the names of its files and folders, in the order
  // people arranged them; none, the folder's own order file removed.
  route('POST', '/api/order', async ({ host, req, res }) => {
    const namesAre = { error: 'names: the names of the folder’s files and folders' };
    const b = await readChecked(req, body({
      // The top level, unless a folder is named.
      folder: z.string().catch('').transform((f) => f.replace(/\/+$/, '')),
      names: z.array(z.string(namesAre).regex(/^[^/]+$/, namesAre), namesAre),
    }));
    const folder = b.folder ? host.relPath(b.folder) : '';
    if (folder && !existsSync(host.resolvePath(folder))) throw new HttpError(404, 'No such folder');
    // Only what is there, each once.
    const names = [...new Set(b.names)].filter((n) => n !== ORDER_FILE && lexists(host.resolvePath(folder ? `${folder}/${n}` : n, { link: 'self' })));
    const commit = await writeOrders(host, new Map([[folder, names]]), `Order ${folder ? `${folder}/` : 'the top level'}`, { check: true });
    send(res, 200, { folder, names, commit });
  }),

  route('GET', '/api/files', async ({ host, res, q }) => {
    const path = host.relPath(query(PathIn, q).path);
    const abs = host.resolvePath(path);
    // A read that may find nothing (a workspace's bibliography, not made yet): `if-any=1` has none answered as nothing
    // there (204), not as a failure, which a page's console shows as an error each time it reads.
    const none = () => {
      if (q.get('if-any') === '1') return void send204(res);
      throw new HttpError(404, 'No such file');
    };
    // Opened refusing a link, then read from what was opened: a link put there since it was checked is not followed (0037).
    let fh;
    try {
      fh = await open(abs, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (code === 'ELOOP') throw new HttpError(403, `${path} is a link to somewhere else: the app does not open or follow links`);
      if (code === 'ENOENT' || code === 'ENOTDIR') return none();
      throw e;
    }
    if (!(await fh.stat()).isFile()) {
      await fh.close();
      return none();
    }
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
    // A read that fails half-way ends the answer, not the host.
    fh.createReadStream().on('error', () => res.destroy()).pipe(res);
  }),

  route('POST', '/api/files', async ({ host, req, res }) => {
    const b = await readChecked(req, body({ path: given('path'), content: z.string().catch(''), private: z.boolean().optional().catch(undefined) }));
    const path = host.relPath(b.path);
    checkPortable(path);
    const abs = host.resolvePath(path);
    if (existsSync(abs)) throw new HttpError(409, 'File exists');
    const content = b.content;
    // Private (0687): into a space of its own that its maker alone reads, made first, so nothing of it, not even its
    // name, is on the workspace's own branch. Else made in a folder fewer read: into their space, never onto the
    // workspace's own branch (0069). A workspace no one else shares is private as it is.
    const peers = host.peers;
    const space = peers ? (b.private ? await allowed(() => peers.privateSpace()) : await peers.spaceForNew(path)) : null;
    const commit = await host.serial(async () => {
      await host.requireWritable();
      // Written whole and committed, or not left there (0136).
      return host.makeFiles([{ path, abs, data: content }], () => (space ? host.commitIntoSpace(space, [path], `Create ${path}`) : host.commitPaths([path], `Create ${path}`)));
    });
    // At the top of an arranged folder, and kept there (0306).
    await host.placeNew([path]);
    send(res, 201, { path, commit });
  }),

  // A folder. git keeps no empty folders, so it gets a .gitkeep (which clients
  // hide) and is committed, so collaborators and other clones have it too.
  route('POST', '/api/folders', async ({ host, req, res }) => {
    const path = host.relPath((await readChecked(req, PathIn)).path).replace(/\/+$/, '');
    if (!path) throw new HttpError(400, 'Missing path');
    checkPortable(path);
    const abs = host.resolvePath(path);
    if (existsSync(abs)) throw new HttpError(409, 'A file or folder with that name exists');
    const space = host.peers ? await host.peers.spaceForNew(`${path}/.gitkeep`) : null;
    const commit = await host.serial(async () => {
      await host.requireWritable();
      if (lexists(abs)) throw new HttpError(409, 'A file or folder with that name exists');
      const keep = `${path}/.gitkeep`;
      // Made and committed, or not left there (0136).
      return host.makeFiles([{ path: keep, abs: join(abs, '.gitkeep'), data: '' }], () => (space ? host.commitIntoSpace(space, [keep], `Create folder ${path}`) : host.commitPaths([keep], `Create folder ${path}`)));
    });
    await host.placeNew([path]);
    send(res, 201, { path, commit });
  }),

  // Rename or move a file or folder; for a document, optionally give it a new
  // title too (with `to` the same as `from`, only that).
  route('PATCH', '/api/files', async ({ host, req, res }) => {
    const b = await readChecked(req, body({
      from: given('from'),
      to: given('to'),
      // On one line, its spaces one each.
      title: z.string().transform((t) => t.replace(/\s+/g, ' ').trim()).optional().catch(undefined),
    }));
    const from = host.relPath(b.from, { link: 'self' });
    const to = host.relPath(b.to);
    // As the file tree renames, so a feature's part (0465): file-moves.ts.
    const { commit, left } = await renameFile(host, from, to, b.title !== undefined ? { title: b.title } : {});
    send(res, 200, { from, to, commit, ...(left.length ? { left } : {}) });
  }),

  route('DELETE', '/api/files', async ({ host, res, q }) => {
    const asked = query(PathIn.extend({ unwritten: z.literal('1').optional().catch(undefined) }), q);
    const path = host.relPath(asked.path, { link: 'self' });
    // Only where nothing is written in it (0682: a document New file made, left empty): kept, said so, where something
    // is, or it cannot be told; nothing done where it was never made.
    if (asked.unwritten) {
      const abs = host.resolvePath(path, { link: 'self' });
      // Never made (a draft, its room open still): nothing to delete.
      if (!lexists(abs)) return send(res, 200, { path, commit: null, undo: null, kept: false });
      const type = host.typeFor(path);
      const text = (await host.liveTextOf(path).catch(() => undefined)) ?? (await readFile(abs, 'utf8').catch(() => null));
      if (text === null) return send(res, 200, { path, commit: null, undo: null, kept: true });
      if (!type || !nothingWritten(type, text, (await host.features.draftText(path)) ?? '')) return send(res, 200, { path, commit: null, undo: null, kept: true });
      const { commit, undo } = await deleteFile(host, path, { message: `Delete ${path} (nothing written in it)` });
      return send(res, 200, { path, commit, undo });
    }
    // As the file tree deletes, so a feature's part (0465): file-moves.ts.
    const { commit, undo } = await deleteFile(host, path);
    send(res, 200, { path, commit, undo });
  }),

  // A delete undone (0397): what it took away put back where it was, from where the host held it, and committed; in
  // its folder's order where it stood. Refused where it is no longer held (410), or something is there again (409).
  // Text added at a document's end (0391: a `kuraa://add` link, a capture from another app): a paragraph of its own,
  // through its room where it is open; made where it is not there yet. Committed as the person's.
  route('POST', '/api/files/append', async ({ host, req, res }) => {
    const b = await readChecked(req, body({ path: given('path'), text: z.string().min(1).max(1_000_000), by: opaque }));
    const path = host.relPath(b.path);
    checkPortable(path);
    // Only to a document of a type this host reads as text: never into a PDF's or an image's bytes.
    if (!host.typeFor(path)) throw new HttpError(415, `${path} is not a document text can be added to`);
    const changed = await host.editFile(path, (text) => appended(text, b.text), { message: `Add to ${path}`, by: personOf(b.by) });
    send(res, 200, { path, changed });
  }),
  route('POST', '/api/files/restore', async ({ host, req, res }) => {
    const { undo } = await readChecked(req, body({ undo: z.string().regex(HELD_ID) }));
    const held = await host.deleted.held(undo);
    if (!held) throw new HttpError(410, 'That delete can no longer be undone');
    if (host.peers) {
      for (const p of held.paths) if (!(await host.peers.access(p)).canWrite) throw new NotAllowed(`You may not make ${p}`);
    }
    const commit = await host.serial(async () => {
      await host.requireWritable();
      const clashes = await host.deleted.clashes(undo);
      if (clashes.length) throw new HttpError(409, `${clashes[0]} is there again`);
      // Each file into the history it was in: a space's never onto the workspace's own branch (0613 H1).
      return commitRestored(host, undo, held);
    });
    const place = held.place;
    if (place) await followOrders(host, (orders) => ordersAfterRestore(orders, place.folder, place.name, place.after), `Order after restoring ${held.path}`);
    send(res, 200, { path: held.path, paths: held.paths, commit });
  }),
];

/** Text at the end of a document's, a paragraph of its own (a blank line before it, one newline after). */
export function appended(text: string | null, added: string): string {
  const body = added.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  if (!text?.trim()) return `${body}\n`;
  return `${text.replace(/\n*$/, '')}\n\n${body}\n`;
}

const historyRoutes: Route[] = [
  route('GET', '/api/history', async ({ host, res, q }) => {
    const path = host.relPath(query(PathIn, q).path);
    // --follow crosses renames, so each entry also gives the path the file had in that commit
    // (from --name-only, which git prints after the formatted header).
    // A space's file, from its space's history (0066).
    const ref = host.refFor(path);
    // The file of this name alone (0136): `a*.md` is not every file beginning with a.
    const log = await host.git.fileLog(ref, path, { max: 200 });
    const commits = log.map((c) => {
      const { subject, body } = subjectAndBody(c.message);
      const coAuthors = [...body.matchAll(/^Co-authored-by:\s*(.+?)\s*<([^>]*)>\s*$/gim)].map((m) => ({ name: m[1], email: m[2] }));
      // Saves the host made on its own, merges it made, or commits made otherwise (named versions, outside).
      const kind = c.author.email === MERGE_AUTHOR.email ? 'merge' : /^Kuraa-Kind:\s*autosave\s*$/im.test(body) ? 'autosave' : 'commit';
      return { hash: c.oid, author: c.author.name, email: c.author.email, date: isoTime(c.author), subject, coAuthors, path: c.path, kind } as { hash: string; author: string; email: string; date: string; subject: string; coAuthors: { name: string | undefined; email: string | undefined }[]; path: string; kind: string };
    });
    // Changes not kept (0072): made by someone who may not change the file; in its history, to read and take up.
    const refused = await host.notKept(path);
    if (refused.length) {
      for (const { commit } of refused) {
        const c = await host.git.commit(commit);
        if (!c) continue;
        const [author, email, date, { subject }] = [c.author.name, c.author.email, isoTime(c.author), subjectAndBody(c.message)];
        // Put in by date, the history's own order otherwise as git gives it.
        const at = commits.findIndex((c) => c.date <= date);
        commits.splice(at < 0 ? commits.length : at, 0, { hash: commit, author, email, date, subject, coAuthors: [], path, kind: 'not-kept' });
      }
    }
    send(res, 200, { commits });
  }),

  route('GET', /^\/api\/history\/([0-9a-f]{4,40})$/, async ({ host, res, q, params }) => {
    const path = host.relPath(query(PathIn, q).path);
    const text = await host.textAt(params[0]!, path);
    if (text === null) throw new HttpError(404, 'Not found at that commit');
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(text);
  }),
];

// The workspace's devices, as the app shows them: who this device is, and which are
// paired and connected. Where invites are on (canInvite: every hub's workspace, 0047), people using
// the app make and revoke invite links, remove devices and rename this one: every
// member has the same say (0038).
// You on this computer (peers/person.ts, 0035), where the one running the host uses it
// (managePerson: a hub on loopback, 0047): this computer's signing key, your identity if it is here, and your keys
// the workspace knows of.
/** person.ts and holder.ts, their acts on keys bound to the host's person (personAt, 0479): never a default, which would be the first person's. */
export const personKeys = async (host: Pick<PersonHere, 'options'>) => {
  const m = await import('./peers/person.js');
  const holder = await import('./peers/holder.js');
  return { ...m, ...holder, ...m.personAt(personFileOf(host)) };
};
export const hostPerson = async (host: PersonHere) => {
  if (!host.options.managePerson) throw new HttpError(404, 'Your identity is managed only on the computer running this host, while it is not open to the network');
  const keys = await personKeys(host);
  const p = await keys.readPerson();
  return keys.personInfo(p ? await knownKeys(host, p.id) : [], p ? await keysSeen(host, p.id) : undefined);
};
/** What workspaces know of this identity's keys (0433): every workspace on a hub, else this one (PersonScope). */
const keysSeen = (host: PersonHere, id: string) => host.person.keysSeen(id);
/** Your settings key made anew (0454: a device removed as lost or stolen, or a recovery), where a hub keeps your store. */
export const settingsKeyAnew = async (host: PersonHere, except: string[]) => {
  await host.person.settingsKeyAnew(except).catch((e: Error) => host.log(`your settings' key: ${e.message}`));
};
/**
 * The secret made anew where a device that signs with `key` is (0433: one removed that may be in someone else's
 * hands): every workspace on a hub, else this one (PersonScope).
 */
export const secretsAnew = async (host: PersonHere, key: string, o: { besides?: boolean } = {}) => {
  // `besides`: in the others only, this one's made anew already (removeDevice).
  await host.person.secretsAnew(key, o.besides ? host : undefined);
};
/** The signing keys workspaces know to be this identity's: every workspace on a hub, else this one (PersonScope). */
const knownKeys = (host: PersonHere, id: string): Promise<string[]> => host.person.knownKeys(id);
/**
 * Made, imported or revoked: said now by every workspace that syncs (the hub tells
 * them all), or by this one alone if the host is on its own (PersonScope).
 */
export const personChanged = (host: PersonHere): Promise<void> => host.person.personChanged();
/** Your signing keys a move of your identity keeps (0454): those workspaces know to be yours and this device's, and `more`, but those revoked. */
export const keysKept = async (host: PersonHere, id: string, more: string[] = []): Promise<string[]> => {
  const keys = await personKeys(host);
  const gone = new Set((await keys.revokedKeys()).map((r) => r.key));
  const own = (await keys.signingKey()).publicKey.toString('hex');
  return [...new Set([...(await knownKeys(host, id)), own, ...more])].filter((k) => !gone.has(k));
};
/** Your settings' workspace as a device of it here knows it (0205), for the identity's line; none where not kept here. */
export const youSource = async (host: PersonHere) => (await host.person.youSource().catch(() => null)) ?? undefined;
/**
 * Where a server kept your identity, in an account (0611), and this device holds it now (recovered by
 * your recovery key): the account, worth nothing since, deleted by the server on the log that shows it, and
 * this device no longer its. Where the server cannot be told, said in the log (what it kept acts as no one now).
 */
async function serverLeft(host: PersonHere): Promise<void> {
  const file = personFileOf(host);
  const account = await readAccount(file);
  const p = await (await personKeys(host)).readPerson();
  if (!account || !p) return;
  try {
    await callAccount(account.server, '/remove', { email: account.email, person: p.id, events: p.events });
  } catch (e) {
    host.log(`your account on ${account.server} was not deleted: ${(e as Error).message}`);
  }
  await forgetAccount(file);
}

export const keysDo = async (fn: () => Promise<unknown>) => {
  try {
    await fn();
  } catch (e) {
    // The identity's key asked for (0454) stays a 428, for the page to ask for its line.
    throw e instanceof HttpError ? e : new HttpError(400, (e as Error).message);
  }
};

/**
 * Ask a server's web side about a code a browser there shows (0170): GET, or POST
 * with `body`. Only over HTTPS (or to this computer, for trying it out); its answer,
 * or why not, in its words.
 */
async function askServer(address: string, code: string, query: string, body?: unknown): Promise<Record<string, unknown>> {
  let origin: string;
  try {
    const u = new URL(/^[a-z]+:\/\//i.test(address.trim()) ? address.trim() : `https://${address.trim()}`);
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname))) throw new Error();
    origin = u.origin;
  } catch {
    throw new HttpError(400, 'The server’s address, as the page there shows it (https://…)');
  }
  const words = parseWords(code, SIGN_IN_WORDS);
  if (!words) throw new HttpError(400, `The code is ${SIGN_IN_WORDS} words, as the server’s page shows them`);
  let r: Response;
  try {
    r = await fetch(`${origin}/auth/api/approve/${words.join('-')}${query}`, body === undefined ? { signal: AbortSignal.timeout(20_000) } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000) });
  } catch (e) {
    throw new HttpError(502, `${origin} did not answer: ${(e as Error).message}`);
  }
  const answer = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  // A first sign-in there, asked by a device without the identity's key (0473 W3): its line asked for, as elsewhere.
  if (r.status === 409 && answer.firstHere === true) throw new (await import('./peers/person.js')).IdentityKeyNeeded(String(answer.error ?? ''));
  if (!r.ok) throw new HttpError(r.status === 404 || r.status === 403 || r.status === 400 ? r.status : 502, String(answer.error ?? `${origin} answered ${r.status}`));
  return answer;
}

/**
 * A server's word about a code (askServer, GET), and then, with this identity's word for this code there (0453, L1),
 * whether it has you in and your seat's key. Refused where the server is too old to say its code's key. Where the
 * identity's key is not here, this device's own word, vouched for (`device`, 0473 W3): the server takes it only into a
 * place your identity approved there before.
 */
async function askServerAs(host: PersonHere, held: import('./peers/person.js').Person, address: string, code: string): Promise<Record<string, unknown> & { server: string; code: string; key: string; device: import('./peers/person.js').DeviceSigner | null; person: import('./peers/person.js').Person }> {
  const keys = await personKeys(host);
  // The identity, where this device holds it: its key read for the act in hand (0578: identityAct), else this device.
  const device = keys.holdsIdentity(held) ? null : await deviceSigner(host, held);
  const p = device ? held : await keys.unlocked(held);
  const answer = await askServer(address, code, '');
  const hex = (v: unknown): v is string => isHexKey(v);
  if (!hex(answer.server) || !hex(answer.code)) throw new HttpError(409, 'This server is older than this app and cannot take its approval: update the server');
  const who = device ? keys.deviceWhoFor(p, device, answer.server, answer.code) : keys.whoFor(p, answer.server, answer.code);
  const { key } = await askServer(address, code, '', { who }).catch((e: unknown) => {
    // A server from before 0473 W3 reads a device's word as no one's: said so, with the identity's line asked for.
    if (device && e instanceof HttpError && e.status === 403) throw new keys.IdentityKeyNeeded(`${e.message}. Approve it from the device keeping your identity, or paste your identity line here (or update the server)`);
    throw e;
  });
  if (!hex(key)) throw new HttpError(502, 'The server did not say which key your place there has');
  return { ...answer, server: answer.server, code: answer.code, key, device, person: p };
}

/** A sign-in on a server by its code (0578): what asking about it and approving it share, the identity's key read once. */
const signInTag = (address: string, code: string): string => `${address.trim().toLowerCase()}\0${(parseWords(code, SIGN_IN_WORDS) ?? [code.trim()]).join('-')}`;

/** A server's address as the system's dialog says it (0578): its host name. */
const serverName = (address: string): string => {
  try {
    return new URL(/^[a-z]+:\/\//i.test(address.trim()) ? address.trim() : `https://${address.trim()}`).hostname || address.trim();
  } catch {
    return address.trim();
  }
};

/** This device's key and your identity's vouch for it, to sign as a device of yours (0473 W3); IdentityKeyNeeded where none. */
async function deviceSigner(host: PersonHere, p: import('./peers/person.js').Person): Promise<import('./peers/person.js').DeviceSigner> {
  const keys = await personKeys(host);
  const vouched = await keys.vouchedHere();
  if (!vouched || vouched.held || vouched.id !== p.id) throw new keys.IdentityKeyNeeded();
  return { key: await keys.signingKey(), vouched };
}

/** A body with a line of keys (an identity's, or its recovery key). */
const LineIn = body({ line: given('line') });

const personRoutes: Route<PersonHere>[] = [
  // Asked by every page as it opens: where the identity is not this host's to manage, none (null), not a refusal (an
  // error in the page's console each time); what is done to it is refused there as before.
  route('GET', '/api/person', async ({ host, res }) => send(res, 200, { person: host.options.managePerson ? await hostPerson(host) : null })),
  route('POST', '/api/person', async ({ host, req, res }) => {
    await hostPerson(host);
    const { name } = await readChecked(req, body({ name: given('name') }));
    await keysDo(async () => (await personKeys(host)).createPerson(name));
    await personChanged(host);
    send(res, 201, { person: await hostPerson(host) });
  }),
  route('POST', '/api/person/import', async ({ host, req, res }) => {
    await hostPerson(host);
    const { line } = await readChecked(req, LineIn);
    // A line pasted: words are shown on this device now, for the one holding your identity to type (0454).
    if (isPairCode(line)) throw new HttpError(400, WORDS_SHOWN_HERE);
    await keysDo(async () => (await personKeys(host)).importPerson(line));
    // Your settings' workspace, where the line carries it (0205): taken from the other computer, in the background,
    // before the identity's change could found another here.
    const you = (await personKeys(host)).youOfLine(line);
    // The key what you share among your computers is sealed with (0206), kept here before the store is taken.
    if (you?.seal) await keepSealKey(you.seal, personFileOf(host));
    if (you) void host.person.youJoin(you).catch((e: Error) => host.log(`your settings: ${e.message}`));
    await personChanged(host);
    send(res, 200, { person: await hostPerson(host) });
  }),
  // Adding a device (0454): the words a new device of yours shows, typed on the device holding your identity, which
  // vouches for the new device's signing key and hands it your settings' workspace. What asks (its name) comes back
  // first (202), and nothing is signed until its person says it is theirs (0473 W4: /api/person/asking).
  route('POST', '/api/person/devices/add', async ({ host, req, res }) => {
    await hostPerson(host);
    const { line: typed } = await readChecked(req, LineIn);
    if (!isPairCode(typed)) throw new HttpError(400, 'The words your new device shows');
    const keys = await personKeys(host);
    const p = await keys.readPerson();
    if (!p) throw new HttpError(404, 'Your identity is not on this device');
    // Where a server keeps your identity (0702): the new device signs in with your passkey there, and is vouched for.
    if (!keys.holdsIdentity(p) && (await readAccount(personFileOf(host)))) throw new HttpError(409, 'Your identity is kept on your server: sign in on the new device with your account there, and it is added to your devices');
    // Asked for (pasted, 428) before the words are spent, where this device has not its key.
    if (!keys.holdsIdentity(p)) throw new keys.IdentityKeyNeeded();
    await askByWords(host, res, typed, 'device', {
      read: (line) => keys.readDeviceRequest(line),
      // Once its person says it is theirs: the identity's key read for this, asking for their presence (0578).
      reply: (r) => keys.identityAct(`add ${r.name} to your devices`, async () => {
        const you = await youSource(host);
        return JSON.stringify({ vouched: keys.vouchFor(await keys.unlocked(p), r.signing), ...(you ? { you } : {}) });
      }),
      finish: async (r) => {
        await personChanged(host);
        return { key: r.signing, name: r.name };
      },
    });
  }),
  // Moving your identity to another device of yours (0454: Move…): the words it shows, typed here, on the device
  // keeping it. What asks comes back first, as for Add a device… (0473 W4); once its person says it is theirs, the move
  // to the key it made, signed here; signed there too, it comes back, and this device lets the key go, going on as a
  // device vouched for. Which device keeps it now comes back.
  route('POST', '/api/person/move', async ({ host, req, res }) => {
    await hostPerson(host);
    const { line: typed } = await readChecked(req, LineIn);
    if (!isPairCode(typed)) throw new HttpError(400, 'The words the device to keep your identity shows');
    const keys = await personKeys(host);
    const p = await keys.readPerson();
    if (!p) throw new HttpError(404, 'Your identity is not on this device');
    if (!keys.holdsIdentity(p)) throw new keys.IdentityKeyNeeded();
    await askByWords(host, res, typed, 'move', {
      read: (line) => keys.readMoveRequest(line),
      reply: (r) => keys.identityAct(`move your identity to ${r.name}`, async () => JSON.stringify(await keys.moveOffer(await keys.unlocked(p), r.key, await keysKept(host, p.id, [r.signing])))),
      finish: async (to, last) => {
        if (last === undefined) throw new HttpError(400, wrongPlace('device', 'move'));
        await keysDo(async () => void (await keys.movedAway((JSON.parse(last) as { event?: unknown }).event, to.key)));
        await personChanged(host);
        host.log(`your identity was moved to ${to.name} (0454)`);
        return { key: to.signing, name: to.name, person: await hostPerson(host) };
      },
    });
  }),
  // A device's request answered by its person (0473 W4): yes, and it is vouched for (or the identity moved to it), and
  // what Add a device… or Move… gives comes back; no, and nothing is signed for it (`declined`).
  route('POST', '/api/person/asking', async ({ host, req, res }) => {
    await hostPerson(host);
    const { asking, yes } = await readChecked(req, body({ asking: given('asking'), yes: z.boolean({ error: 'Yes or no' }) }));
    const a = askings.get(asking);
    if (!a) throw new HttpError(404, 'Nothing is asking now (or it was answered, or waited too long): type the words again');
    askings.delete(asking);
    a.answer(yes);
    if (!yes) {
      await a.result.catch(() => undefined);
      return send(res, 200, { declined: true });
    }
    send(res, 200, await a.result);
  }),
  // The credentials kept here (0454: a recovery's list to end with): each travels to your devices (0440), so a device
  // lost had them too. By the component that keeps each (its name for people, and what it says to do where the
  // credential was made: its declaration's `revoke`, 0474), and its account; never the credential itself.
  route('GET', '/api/person/credentials', async ({ host, res }) => {
    await hostPerson(host);
    const { credentialsIn } = await import('./credentials.js');
    const { askers } = await import('./credentialed.js');
    const list = await credentialsIn(dirname((await personKeys(host)).personFile()));
    const by = askers(host);
    const askerOf = (name: string) => {
      const [folder = '', id = ''] = name.split('/');
      return by.find((a) => a.folder === folder && (a.declared.perSite || a.id === id));
    };
    send(res, 200, {
      credentials: list.map((c) => {
        const a = askerOf(c.name);
        const site = a?.declared.perSite ? c.name.slice(a.folder.length + 1) : undefined;
        return { name: c.name, account: c.account, ...(a ? { label: a.label } : {}), ...(site ? { site } : {}), ...(a?.declared.revoke ? { revoke: a.declared.revoke } : {}) };
      }),
    });
  }),
  // Your identity kept on this device and nowhere else (0454: copied to several before): moved to a key made here.
  route('POST', '/api/person/keep-here', async ({ host, res }) => {
    const before = await hostPerson(host);
    if (!before.identity) throw new HttpError(404, 'Your identity is not on this device');
    const keys = await personKeys(host);
    const keep = await keysKept(host, before.identity.id);
    await keys.identityAct('keep your identity on this device alone', () => keysDo(async () => void (await keys.keepOnlyHere(keep))));
    await personChanged(host);
    host.log('your identity is kept on this device alone now, with a key made here (0454)');
    send(res, 200, { person: await hostPerson(host) });
  }),
  // A move of your identity this device never made, from the key it holds (0702, M6): stopped by a move of its own at
  // the same place, a dispute, so the one who took the key acts as no one until you recover it with your recovery key.
  route('POST', '/api/person/stop-move', async ({ host, res }) => {
    const before = await hostPerson(host);
    if (!before.identity?.movedWithout) throw new HttpError(404, 'No move of your identity was made without this device');
    const keys = await personKeys(host);
    const keep = await keysKept(host, before.identity.id);
    await keys.identityAct('stop a move of your identity this device never made', () => keysDo(async () => void (await keys.stopMove(keep))));
    await personChanged(host);
    host.log('a move of your identity this device never made, stopped by one of its own: in dispute until it is recovered (0702)');
    send(res, 200, { person: await hostPerson(host) });
  }),
  route('POST', '/api/person/revoke', async ({ host, req, res }) => {
    await hostPerson(host);
    const { key, elsewhere } = await readChecked(req, body({ key: given('key'), elsewhere: z.boolean().optional() }));
    const keys = await personKeys(host);
    const held = await keys.readPerson();
    // Where a server keeps your identity (0702: the server as holder, wholly): the removal signed there, after your
    // passkey on its page, which names the device; its key never lent.
    if (held && !keys.holdsIdentity(held) && (await readAccount(personFileOf(host)))) {
      const name = (await keysSeen(host, held.id)).keys.find((k) => k.key === key)?.names[0] ?? null;
      const r = await accountAct(req.headers, personFileOf(host), { kind: 'revoke', key, name, lost: elsewhere === true });
      if (!r?.revoked || r.revoked.key !== key) throw new HttpError(502, 'Your server did not sign the removal');
      await keysDo(async () => keys.keepRevoked(r.revoked!));
    } else await keys.identityAct('remove a device from yours', () => keysDo(async () => {
      await keys.revokeKey(key, { lost: elsewhere === true });
      // The server keeping your identity told too (0611), by the key in hand for this act.
      const p = await keys.readPerson();
      if (p) await tellDeviceGone(personFileOf(host), p.id, key, await keys.identityKey(p), (m) => host.log(m));
    }));
    // Said first (the device is out, and so never sent the secret), then, if it may be in someone else's hands
    // (0433), each workspace it is in made a secret anew, so it can no longer find the others.
    await personChanged(host);
    if (elsewhere) {
      await secretsAnew(host, key);
      // What your other devices share, sealed with a key it does not have (0454; 0453, M2).
      await settingsKeyAnew(host, [key]);
      // And the server keeping your identity given the new secret, for the devices that sign in after (0702, M11).
      await handYouAgain({ personFile: personFileOf(host), source: () => youSource(host).then((y) => y ?? null), signing: () => keys.signingKey(), log: (m) => host.log(m) });
    }
    send(res, 200, { person: await hostPerson(host) });
  }),
  // What one of your keys is among your devices (0550): a browser approved before its name was signed with its vouch,
  // named now by your identity here, in each workspace with that vouch, for every device of yours to read.
  route('POST', '/api/person/keys/name', async ({ host, req, res }) => {
    await hostPerson(host);
    const { key, name, seat } = await readChecked(req, body({ key: given('key'), name: given('name').transform(oneLine), seat: z.string().nullable().optional() }));
    const keys = await personKeys(host);
    const p = await keys.readPerson();
    // Asked as Settings › You opens, not by the person: only where the key is in hand, never read from the key store (0578).
    const inHand = p && keys.identityInHand(p);
    if (!p || !inHand) throw new HttpError(409, p?.inStore ? 'Your identity’s key is read only for something you do yourself' : 'Your identity is not kept on this device');
    let proof: string;
    try {
      proof = keys.keyNameFor({ ...p, secretKey: inHand.secretKey }, key, name.trim(), seat ?? null);
    } catch (e) {
      throw new HttpError(400, (e as Error).message);
    }
    const pk = p.publicKey.toString('hex');
    const said = await host.person.nameKey(p.id, pk, key, name.trim(), seat ?? null, proof);
    send(res, 200, { said });
  }),
  // Signing in again on this device, removed from another of yours (0433): the words your other device shows, your
  // identity's line, or your recovery key, only yours; a new signing key, and every workspace's copy starts again.
  route('POST', '/api/person/again', async ({ host, req, res }) => {
    const before = await hostPerson(host);
    const { line: typed } = await readChecked(req, LineIn);
    if (!before.identity) throw new HttpError(409, 'No identity is kept on this device: sign in as on a new one');
    if (!before.removed) throw new HttpError(409, 'This device was not removed: there is nothing to sign in again to');
    // Words are shown here now (0454): the device holding your identity types them, and this one takes a new key then.
    if (isPairCode(typed)) throw new HttpError(400, WORDS_SHOWN_HERE);
    // The key pasted, or the recovery key, in hand for the whole act (0578): nothing read from the key store.
    const keys = await personKeys(host);
    await keys.identityAct('sign in again on this device', async () => {
      await keysDo(async () => keys.signInAgain(typed, await knownKeys(host, before.identity!.id)));
      // Each copy started again first, which says the new key as it starts (a copy that took itself out says nothing
      // until then); then whatever else follows your identity (your settings' store).
      await host.person.comeBack();
      await personChanged(host);
    });
    host.log('signed in again on this device, with a new signing key (0433)');
    send(res, 200, { person: await hostPerson(host) });
  }),
  // The recovery key (0066): shown until the person says it is saved elsewhere, then removed from this computer.
  route('GET', '/api/person/recovery', async ({ host, res }) => {
    await hostPerson(host);
    const line = await (await personKeys(host)).recoveryLine();
    if (!line) throw new HttpError(404, 'Your recovery key is not on this computer');
    send(res, 200, { line });
  }),
  route('POST', '/api/person/recovery/saved', async ({ host, res }) => {
    await hostPerson(host);
    await keysDo(async () => (await personKeys(host)).recoverySaved());
    send(res, 200, { person: await hostPerson(host) });
  }),
  // Whose a recovery key is, and the keys to choose from to stay theirs (0702, H3): every key the identity's keys vouched
  // for along its log, as the workspaces have it, each with the key that vouched and when; ticked at first only those
  // that count now and were vouched for by a key this device knew as the identity's (where it is here), as whoever had
  // the key may have vouched for their own. Refused first where the log gathered shows the recovery key used (H2).
  route('POST', '/api/person/recover/preview', async ({ host, req, res }) => {
    await hostPerson(host);
    const { line } = await readChecked(req, LineIn);
    let who: { id: string; name: string } | undefined;
    const keys = await personKeys(host);
    await keysDo(async () => { who = keys.readRecoveryLine(line); });
    const heard = await host.person.identityLog(who!.id);
    let chain: string[] = [];
    await keysDo(async () => { chain = (await keys.recoveryJudged(line, heard)).state.events.map((e) => e.key); });
    // Keys revoked by the identity's key the recovery replaces (0454; 0453, H1): offered to take back, as whoever had
    // that key may have revoked them. Where the identity is not here, its key now is not known here: every revocation.
    const p = await keys.readPerson();
    const here = p && p.id === who!.id ? p : null;
    const current = here ? here.publicKey.toString('hex') : null;
    const revoked = ((await keysSeen(host, who!.id)).revoked ?? []).filter((r) => !current || r.by === current).map((r) => ({ key: r.key, names: r.names }));
    const counting = await knownKeys(host, who!.id);
    const along = new Set(chain);
    const vouches = (await host.person.vouchesOf(who!.id)).filter((v) => along.has(v.by)).sort((a, b) => a.at - b.at);
    const offered = [...new Set([...counting, ...vouches.map((v) => v.key)])].filter((k) => !revoked.some((r) => r.key === k));
    const mine = here ? new Set(here.events.map((e) => e.key)) : null;
    const suggested = offered.filter((k) => counting.includes(k) && (!mine || vouches.some((v) => v.key === k && mine.has(v.by))));
    const vouched = offered.flatMap((k) => {
      const v = vouches.find((x) => x.key === k);
      return v ? [{ key: k, by: v.by, at: v.at }] : [];
    });
    send(res, 200, { ...who!, keys: offered, suggested, vouched, revoked });
  }),
  route('POST', '/api/person/recover', async ({ host, req, res }) => {
    await hostPerson(host);
    // The keys not to keep as theirs, if any.
    // `undo`: keys the identity's replaced key revoked, kept as theirs again (0454: what a thief revoked, undone).
    const { line, drop: dropped, undo } = await readChecked(req, body({ line: given('line'), drop: passOver(z.string()), undo: passOver(z.string().regex(/^[0-9a-f]{64}$/)) }));
    const drop = new Set(dropped);
    const keys = await personKeys(host);
    // The recovered key in hand for the whole act (0578): what each workspace says of it signed with it, nothing read.
    await keys.identityAct('recover your identity', async () => {
      await keysDo(async () => {
        const id = keys.readRecoveryLine(line).id;
        // The keys chosen: those offered (preview), less those dropped; the log gathered first (0702, principle 4).
        const along = new Set((await keys.recoveryJudged(line, await host.person.identityLog(id))).state.events.map((e) => e.key));
        const offered = [...new Set([...(await knownKeys(host, id)), ...(await host.person.vouchesOf(id)).filter((v) => along.has(v.by)).map((v) => v.key)])];
        await keys.recoverPerson(line, offered.filter((k) => !drop.has(k)), undo, await host.person.identityLog(id));
        await keys.forgetRevoked(undo);
      });
      // This computer's signing key was made anew (0453, H1): each copy started again, saying it as it starts (one that
      // took itself out, its key revoked by whoever had the identity's old key, comes back), as signing in again does.
      await host.person.comeBack();
      await personChanged(host);
    });
    // Your settings key made anew too (0454): a device that may be in someone else's hands had it.
    await settingsKeyAnew(host, [...drop]);
    // Each server of yours told the identity's log now, so it refuses the key the recovery replaced from then on.
    void host.person.recovered().catch((e: Error) => host.log(`your servers: ${e.message}`));
    // An account that kept it (0611), worthless now: deleted on the log that shows it, and this device
    // no longer its.
    await serverLeft(host);
    send(res, 200, { person: await hostPerson(host) });
  }),
  // Signing in on a server (0170): the code a browser there shows, asked about, then approved: this identity vouches
  // for the key of its seat there (person.ts, vouchFor), never leaving this computer.
  route('POST', '/api/person/server/ask', async ({ host, req, res }) => {
    await hostPerson(host);
    const { address, code } = await readChecked(req, body({ address: given('address'), code: given('code') }));
    const keys = await personKeys(host);
    const p = await keys.readPerson();
    if (!p) throw new HttpError(409, 'Your identity is not on this computer: make or copy it here first');
    // Asking and approving are one act (0578): the identity's key read once, kept for the approval of this code alone.
    const answer = await keys.identityAct(`approve a sign-in on ${serverName(address)}`, () => askServerAs(host, p, address, code), { lend: signInTag(address, code) });
    // The server's release beside this app's, and whether it is older: an approval an older server cannot read is
    // refused once signed, so said before it is (none from a server that does not say, or not a release).
    const { compareVersions, isVersion, kuraaVersion } = await import('./peers/versions.js');
    const release = typeof answer.release === 'string' && isVersion(answer.release) ? answer.release : null;
    const yours = kuraaVersion();
    // Approved by this device, not the identity (0473 W3): said, as that browser gets no key for changes.
    const { device, person: _held, ...said } = answer;
    void _held;
    send(res, 200, { ...said, release, yours, older: !!(release && yours && compareVersions(release, yours) < 0), you: p.name, ...(device ? { byDevice: true } : {}) });
  }),
  route('POST', '/api/person/server/approve', async ({ host, req, res }) => {
    await hostPerson(host);
    // `name`: what to call the browser among your devices (0550), signed with its vouch for every device of yours to read.
    const { address, code, key, name } = await readChecked(req, body({ address: given('address'), code: given('code'), key: given('key'), name: z.string().transform(oneLine).optional() }));
    const keys = await personKeys(host);
    const p = await keys.readPerson();
    if (!p) throw new HttpError(409, 'Your identity is not on this computer: make or copy it here first');
    // This approval, for this server and this code alone (0453, C1): a vouch for the seat's key says it is yours, and is
    // read in every workspace the seat is in, so it alone must sign no one in.
    const tag = signInTag(address, code);
    await keys.identityAct(`approve a sign-in on ${serverName(address)}`, async () => {
      const asked = await askServerAs(host, p, address, code);
      if (asked.key !== key) throw new HttpError(409, 'The server names another key for you now: start again in the browser');
      // From a device of yours without the identity's key (0473 W3): its own approval, into the place your identity
      // approved there before. It vouches for nothing, so the browser has no key for changes to a workspace.
      if (asked.device) {
        const word = keys.deviceWhoFor(p, asked.device, asked.server, asked.code);
        await askServer(address, code, '', { device: word, approval: keys.deviceApproveFor(p, asked.device, asked.server, asked.code, key) });
        return send(res, 200, { ok: true, byDevice: true });
      }
      const me = asked.person;
      let vouched, approval;
      try {
        // Held by the server (0174): marked in what the identity signs, so the seat changes nothing about the workspace.
        vouched = keys.vouchFor(me, key, me.name, { held: true });
        approval = keys.approveFor(me, asked.server, asked.code, key);
      } catch (e) {
        throw new HttpError(400, (e as Error).message);
      }
      // The browser's own key for changes to the workspace (0174, step 3), made there as it asked: vouched for too, so
      // that browser changes the workspace, once its person confirms with their passkey, as any of theirs does.
      const present = isHexKey(asked.present) ? asked.present : null;
      const presentProof = present ? keys.vouchFor(me, present).proof : null;
      // What it is among your devices (0550): its name, and the seat it signs in through, as your identity says.
      const keyName = present && name?.trim() ? { keyName: name.trim(), seat: key, keyNameProof: keys.keyNameFor(me, present, name.trim(), key) } : {};
      // Your settings' store (0384), for the seat to take from this computer: never what is sealed, nor this computer's
      // own loopback address. None where this computer keeps none: the seat keeps none until approved from one that does.
      const you = forSeat(await youSource(host));
      await askServer(address, code, '', { vouched, approval, ...(present && presentProof ? { present: { key: present, proof: presentProof, ...keyName } } : {}), ...(you ? { you } : {}) });
      send(res, 200, { ok: true });
    }, { borrow: tag });
  }),
  route('GET', '/api/person/export', async ({ host, res }) => {
    await hostPerson(host);
    const keys = await personKeys(host);
    const p = await keys.readPerson();
    if (!p) throw new HttpError(404, 'Your identity is not on this computer');
    // Never where a server keeps your identity (0702: its key never lent, nor copied).
    if (!keys.holdsIdentity(p) && (await readAccount(personFileOf(host)))) throw new HttpError(409, 'Your identity is kept on your server, and its key never leaves it');
    // Its key itself, shown to be copied: asked for your presence where the key store keeps it (0578).
    const line = await keys.identityAct('show your identity’s line, to copy it', async () => keys.exportPerson(await keys.unlocked(p), await youSource(host)));
    send(res, 200, { line });
  }),
  // Your new name said by your identity (0578: renamed while its key is in the key store, 0292): asked for your presence.
  route('POST', '/api/person/name', async ({ host, req, res }) => {
    await hostPerson(host);
    const keys = await personKeys(host);
    const p = await keys.readPerson();
    if (!p) throw new HttpError(404, 'Your identity is not on this computer');
    // Where a server keeps your identity (0702): your name kept there, and this device's vouch signed anew under it.
    if (!keys.holdsIdentity(p) && (await readAccount(personFileOf(host)))) {
      const signing = await keys.signingKey();
      const r = await accountAct(req.headers, personFileOf(host), { kind: 'name', name: p.name, key: signing.publicKey.toString('hex') });
      if (!r?.vouched) throw new HttpError(502, 'Your server did not sign your name');
      await keysDo(async () => void (await keys.keepVouched(r.vouched, { key: signing, pending: false })));
      await personChanged(host);
      return send(res, 200, { person: await hostPerson(host) });
    }
    await keys.identityAct(`say your name, ${p.name}, in your workspaces`, async () => {
      await keysDo(() => keys.sayName());
      await personChanged(host);
    });
    send(res, 200, { person: await hostPerson(host) });
  }),
];

// Personal backups (0422; the online copy before it, 0059, 0115): the person's copies of this workspace, kept in their
// settings and copied to by the core. Everyone sees how they stand (Sync syncs with them); adding and removing them is
// for the host's own person (manageOnline): the one running it, with their git sign-in, or a seat's person, with tokens
// they give it (0382). The kinds offered are those the features on for them describe (`kuraa.backup-kinds`).
const backupsOf = (host: Host) => {
  if (!host.backups) throw new HttpError(403, 'Personal backups are kept by the computer of yours running this host, while it is not open to the network, or by your seat on a server');
  return host.backups;
};
const backupsInfo = async (host: Host) => {
  const b = host.backups;
  if (!b) return { canManage: false, kinds: [], backups: [] };
  const kinds = (await b.kinds()).map(({ key, kind }) => ({ key, label: kind.label, description: kind.description ?? '', placeholder: kind.placeholder ?? '', help: kind.help ?? '', ...(kind.credential ? { credential: true } : {}) }));
  // Added and removed only where your settings are kept: elsewhere (pnpm dev, a computer with no identity yet) shown.
  return { canManage: b.kept(), kinds, backups: await b.list() };
};
const backupRoutes: Route[] = [
  route('GET', '/api/backups', async ({ host, res }) => send(res, 200, await backupsInfo(host))),
  route('POST', '/api/backups', async ({ host, req, res }) => {
    const backups = backupsOf(host);
    const { kind, target } = await readChecked(req, body({ target: given('target'), kind: z.string().optional() }));
    const k = kind ?? (await backups.kinds())[0]?.key;
    if (!k) throw new HttpError(409, 'No kind of personal backup is on for you here (Settings › Components › Personal backup)');
    try {
      await backups.add(k, target);
    } catch (e) {
      throw new HttpError(400, (e as Error).message);
    }
    send(res, 201, await backupsInfo(host));
  }),
  // `?repository=1`: the repository Kuraa made for it deleted on its site first (0544); where it could not be, 409 and why.
  route('DELETE', /^\/api\/backups\/([A-Za-z0-9._-]+)$/, async ({ host, res, params, q }) => {
    const backups = backupsOf(host);
    try {
      await backups.remove(params[0]!, { repository: q.get('repository') === '1' });
    } catch (e) {
      throw new HttpError(e instanceof RepositoryNotDeleted ? 409 : 404, (e as Error).message);
    }
    send(res, 200, await backupsInfo(host));
  }),
];

/** Done, or refused by the workspace's policy (403: this person is not an admin) or as asked (400). */
async function allowed<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(e instanceof NotAllowed || /^Only (an admin|the)/.test((e as Error).message) || /^A server keeps the key that signs for you here/.test((e as Error).message) ? 403 : 400, (e as Error).message);
  }
}

// Pairing words (0171): a line shown as a code of three words for another computer to type, while both are online,
// instead of copied. Offered here (an invite link made here, or this computer's identity) and watched by the app until
// taken; typed where the line would be pasted (Add workspace, the hub's join; Sign in here, /api/person/import).
const pairing = () => import('./peers/pairing.js');
/** The DHT bootstrap servers this host's devices use (none: the public network), for the process's one DHT node. */
const bootstrapOf = (host: Pick<PersonHere, 'options'>) => (typeof host.options.peers === 'object' ? host.options.peers.bootstrap : undefined) ?? host.options.invites?.peers?.bootstrap;

/**
 * A device's request, opened by the words typed here, waiting for its person to say it is theirs (0473 W4), by id: what
 * it is called is said to them first, and nothing is signed for it before. Its answer, and what follows it.
 */
interface Asking { answer: (yes: boolean) => void; result: Promise<Record<string, unknown>> }
const askings = new Map<string, Asking>();

/**
 * Redeem `typed`, a request of `kind`, as far as its person's answer (0473 W4): what asks is sent now (202: `asking`,
 * its `name` and signing `key`), and once /api/person/asking says yes, `reply` answers it and `finish` gives what
 * comes back there. Refused (400, 404) where the words are wrong, of another kind, or no one shows them.
 */
async function askByWords<R extends { signing: string; name: string }>(host: PersonHere, res: ServerResponse, typed: string, kind: 'device' | 'move', o: {
  read: (line: string) => R;
  reply: (r: R) => Promise<string>;
  finish: (r: R, last: string | undefined) => Promise<Record<string, unknown>>;
}): Promise<void> {
  const { ASK_MS, PairError, redeemPairing } = await pairing();
  const said = (e: unknown) => e instanceof HttpError ? e : e instanceof PairError ? new HttpError(e.reason === 'nobody' ? 404 : 400, e.message) : new HttpError(400, (e as Error).message);
  const id = randomBytes(12).toString('base64url');
  let shown!: (r: R) => void;
  const asked = new Promise<R>((resolve) => (shown = resolve));
  let answer!: (how: 'yes' | 'no' | 'late') => void;
  const answered = new Promise<'yes' | 'no' | 'late'>((resolve) => (answer = resolve));
  // Set as the request is read: a box, as a closure's assignment is not followed by the checker.
  const request: { r: R | null } = { r: null };
  const result = redeemPairing(typed, {
    bootstrap: bootstrapOf(host),
    opaque: host.options.opaque,
    respond: async (got, line) => {
      if (got !== kind) throw new HttpError(400, wrongPlace(got, kind));
      const r = o.read(line);
      request.r = r;
      shown(r);
      const late = setTimeout(() => answer('late'), ASK_MS);
      late.unref?.();
      const how = await answered;
      clearTimeout(late);
      askings.delete(id);
      if (how === 'late') throw new HttpError(408, 'Not answered in time: show the words again on the other device, and type them here');
      if (how === 'no') throw new HttpError(409, 'Not added: nothing was signed for it');
      return o.reply(r);
    },
  }).then(async (got) => {
    if (got.kind !== kind || !request.r) throw new HttpError(400, wrongPlace(got.kind, kind));
    return o.finish(request.r, got.last);
  }).catch((e: unknown) => {
    throw said(e);
  });
  // Answered or not, never left unheard.
  result.catch(() => undefined);
  const r = await Promise.race([asked, result.then(() => null)]);
  if (!r) throw new HttpError(400, wrongPlace(kind === 'device' ? 'move' : 'device', kind));
  askings.set(id, { answer: (yes) => answer(yes ? 'yes' : 'no'), result });
  // Kept no longer than the other device waits for it.
  setTimeout(() => askings.delete(id), ASK_MS + 10_000).unref?.();
  send(res, 202, { asking: id, name: r.name, key: r.signing });
}

interface Offered { offer: import('./peers/pairing.js').PairOffer; state: 'waiting' | import('./peers/pairing.js').OfferEnd; at: number }
/** Offers standing or just ended, by id: ended ones kept a while for the app to hear how. */
const offers = new Map<string, Offered>();
const OFFER_KEPT_MS = 15 * 60_000;

/** The line a pairing code carries, fetched: refused if it is not of the kind wanted (the code is spent then). */
export async function redeemed(host: Pick<PersonHere, 'options'> | import('./peers/pairing.js').PairOptions, typed: string, kind: import('./peers/pairing.js').PairKind): Promise<string> {
  const { PairError, redeemPairing } = await pairing();
  let got;
  try {
    got = await redeemPairing(typed, 'options' in host ? { bootstrap: bootstrapOf(host), opaque: host.options.opaque } : host);
  } catch (e) {
    throw e instanceof PairError ? new HttpError(e.reason === 'nobody' ? 404 : 400, e.message) : e;
  }
  if (got.kind !== kind) throw new HttpError(400, wrongPlace(got.kind, kind));
  return got.line;
}

/** Words typed where a device's own are shown now (0454): where they go instead. */
export const WORDS_SHOWN_HERE = 'Words are shown here now: on the device holding your identity, type them under Settings › You › Add a device…';

/** Words typed where another kind of code was wanted (the code is spent then): where to type them instead. */
function wrongPlace(got: import('./peers/pairing.js').PairKind, wanted: import('./peers/pairing.js').PairKind): string {
  if (got === 'server') return 'Those words carried a server, to pair with you: type them under Settings › You › Your servers › Pair a server…';
  if (wanted === 'server') return 'Those words did not come from a server: on the server, run kuraa-host server pair, and type the words it shows';
  if (got === 'device') return 'Those words come from a device asking to be yours: type them under Settings › You › Add a device…, on the device that holds your identity';
  if (got === 'move') return 'Those words come from a device asking to hold your identity: type them under Settings › You › Move…, on the device that holds it now';
  if (got === 'identity') return 'Those words carried a whole identity, from an older Kuraa: update it, then add this device from it (Settings › You › Add a device…)';
  return 'Those words carried an invite link: type a code for a link in Add workspace › Join';
}

const pairingRoutes: Route<PersonHere>[] = [
  route('POST', '/api/pair', async ({ host, req, res }) => {
    const { kind, line } = await readChecked(req, body({ kind: z.enum(['invite', 'device', 'move'], { error: 'An invite link, this device asking to be yours, or asking to keep your identity' }), line: z.string().optional() }));
    let shown: string;
    let answer: ((reply: string) => Promise<string>) | undefined;
    if (kind === 'device') {
      // This device asking your identity's holder to vouch for its key (0454): it shows the words, the holder types them.
      await hostPerson(host);
      const keys = await personKeys(host);
      const asked = await keys.requestKey();
      shown = keys.deviceRequest(asked.key.publicKey.toString('hex'), await host.person.deviceName());
      answer = async (reply) => {
        const r = JSON.parse(reply) as { vouched?: unknown; you?: unknown };
        await keysDo(async () => void (await keys.keepVouched(r.vouched, asked)));
        // A new signing key (another identity's was here): each copy starts again with it, as signing in again does.
        if (asked.pending) {
          await host.person.comeBack();
        }
        // Your settings' workspace, and the key they are sealed with, as the holder has them (0205, 0454).
        const you = keys.youOf(r.you);
        if (you?.seal) await keepSealKey(you.seal, personFileOf(host));
        if (you) void host.person.youJoin(you).catch((e: Error) => host.log(`your settings: ${e.message}`));
        await personChanged(host);
        host.log('this device was vouched for by your identity’s holder (0454)');
        return JSON.stringify({ ok: true });
      };
    } else if (kind === 'move') {
      // This device asking to keep your identity (0454: Move…): a key made for it, which the holder moves it to.
      await hostPerson(host);
      const keys = await personKeys(host);
      let here: Awaited<ReturnType<typeof keys.moveHere>> | undefined;
      await keysDo(async () => void (here = await keys.moveHere()));
      // Its file pinned (as requestKey's): the answer comes later, to this person's keys (0479).
      const { key, file } = here!;
      const signing = (await keys.signingKey()).publicKey.toString('hex');
      shown = keys.moveRequest({ key: key.publicKey.toString('hex'), signing, name: await host.person.deviceName() });
      answer = async (reply) => {
        let event: unknown;
        await keysDo(async () => void (event = await keys.takeMove(JSON.parse(reply), key, file)));
        await personChanged(host);
        host.log('your identity is kept on this device now, moved here by the device that had it (0454)');
        return JSON.stringify({ event });
      };
    } else {
      // A link made here, by whoever may make them.
      if (!host.options.invites) throw new HttpError(403, 'Making invitations from the app is turned off on this host');
      if (!line?.startsWith('kuraa-invite:')) throw new HttpError(400, 'The invite link to show as a code (kuraa-invite:…)');
      shown = line;
    }
    const now = Date.now();
    for (const [id, o] of offers) if (o.state !== 'waiting' && now - o.at > OFFER_KEPT_MS) offers.delete(id);
    const { OFFER_MS, offerPairing } = await pairing();
    const offer = offerPairing(kind, shown, { bootstrap: bootstrapOf(host), opaque: host.options.opaque, ...(answer ? { answer } : {}) });
    const id = randomBytes(16).toString('base64url');
    const entry: Offered = { offer, state: 'waiting', at: now };
    offers.set(id, entry);
    void offer.done.then((end) => Object.assign(entry, { state: end, at: Date.now() }));
    send(res, 201, { id, code: offer.code, expires: now + OFFER_MS });
  }),
  route('GET', /^\/api\/pair\/([A-Za-z0-9_-]{22})$/, async ({ res, params }) => {
    const o = offers.get(params[0]!);
    if (!o) throw new HttpError(404, 'No such code here');
    send(res, 200, { state: o.state });
  }),
  route('DELETE', /^\/api\/pair\/([A-Za-z0-9_-]{22})$/, async ({ res, params }) => {
    await offers.get(params[0]!)?.offer.cancel();
    send(res, 200, { ok: true });
  }),
];

const peerRoutes: Route[] = [
  route('GET', '/api/peers', async ({ host, res }) => {
    const canInvite = !!host.options.invites;
    send(res, 200, host.peers ? { enabled: true, canInvite, ...(await host.peers.status()) } : { enabled: false, canInvite });
  }),

  route('GET', '/api/peers/links', async ({ host, res }) => {
    if (!host.options.invites) throw new HttpError(403, 'Making invitations from the app is turned off on this host');
    send(res, 200, { links: host.peers ? await host.peers.links() : [] });
  }),

  route('POST', '/api/peers/links', async ({ host, req, res }) => {
    const lasts = { error: 'A link lasts some hours (up to a year), or has no expiry (null)' };
    const b = await readChecked(req, body({
      hours: z.union([z.null(), z.coerce.number(lasts).gt(0, lasts).lte(24 * 366, lasts)], lasts),
      once: z.boolean().catch(false),
      // As a member, unless it says admin (0066); or a server (0099: the owner's, for one).
      role: z.enum(['admin', 'server', 'member']).catch('member'),
      // Whether whoever joins may change the workspace, or only read it (0508); may, unless it says not.
      changes: z.boolean().catch(true),
    }));
    const { hours, role } = b;
    const peers = await host.peersForInvites();
    // Named before it is shared: whoever joins gets the name (0061).
    await host.ensureName();
    const link = await allowed(() => peers.inviteLink({ hours, once: b.once, role, changes: b.changes }));
    send(res, 201, { link, ...(await peers.links()).at(-1)! });
  }),

  route('DELETE', /^\/api\/peers\/links\/([0-9a-f]{16})$/, async ({ host, res, params }) => {
    const peers = await host.peersForInvites();
    await peers.revokeLink(params[0]!);
    send(res, 200, { ok: true });
  }),

  // Removing a device: permanent, passed on to every device; it keeps its copy.
  // `secret` (0433), for one's own device whose key is revoked: false, no secret made anew, so it may come back by signing
  // in again on it; true (as before), made anew here and in every other workspace it is in. Another's: always made anew.
  // `closeLinks` (0676): every invite link still open closed too, not only the one it joined by.
  route('DELETE', /^\/api\/peers\/devices\/([0-9a-f]{64})$/, async ({ host, req, res, params }) => {
    const peers = await host.peersForInvites();
    const { secret, closeLinks } = await readChecked(req, body({ secret: z.boolean().optional(), closeLinks: z.boolean().optional() }));
    let revoked: boolean;
    let key: string | null;
    try {
      ({ revoked, key } = await peers.removeDevice(params[0]!, { secret: secret !== false, closeLinks: closeLinks === true }));
    } catch (e) {
      // Another copy on this computer (0138): said as it is.
      if (e instanceof HttpError) throw e;
      throw new HttpError(e instanceof NotAllowed ? 403 : 404, (e as Error).message);
    }
    if (revoked && key && secret !== false) {
      await secretsAnew(host, key, { besides: true });
      await settingsKeyAnew(host, [key]);
    }
    // One's own computer: its key revoked too, where this computer keeps one's identity (0068).
    send(res, 200, { ok: true, revoked });
  }),

  // Founded again (0688): its owner lost their identity; you take their place, this copy the workspace founded again.
  route('POST', '/api/peers/found-again', async ({ host, res }) => {
    await allowed(() => host.foundAgain());
    send(res, 200, { ok: true });
  }),

  // This copy started afresh (0138): out of its workspace with no way back in, a workspace of its own, you its owner.
  route('POST', '/api/peers/afresh', async ({ host, res }) => {
    await host.startAfresh();
    send(res, 200, { ok: true });
  }),

  // Settling begun again (0504, step 4): the owner's, a new base carrying on from the old one's order.
  route('POST', '/api/peers/settle-again', async ({ host, res }) => {
    const peers = host.peers;
    if (!peers) throw new HttpError(409, 'This workspace is not syncing here, so it has no base to settle its policy in');
    await allowed(() => peers.settleAgain());
    send(res, 200, { ok: true });
  }),

  // A server taken out (0099): the owner's; it keeps its copy. Invited back by a new link, unless ?for-good=1 (its key
  // lost or stolen), after which that key never comes in again.
  route('DELETE', /^\/api\/peers\/servers\/([0-9a-f]{64})$/, async ({ host, res, params, q }) => {
    const peers = await host.peersForInvites();
    await allowed(() => peers.removeServer(params[0]!, { forGood: q.get('for-good') === '1' }));
    send(res, 200, await peers.people());
  }),

  // The workspace's people (0066): an admin makes someone an admin or a member, or takes them out (with their devices).
  route('POST', /^\/api\/peers\/people\/([0-9a-f]{64})$/, async ({ host, req, res, params }) => {
    const peers = await host.peersForInvites();
    const { role } = await readChecked(req, body({ role: z.enum(['admin', 'member'], { error: 'A person is an admin or a member' }) }));
    await allowed(() => peers.setRole(params[0]!, role));
    send(res, 200, await peers.people());
  }),
  // Who can change the workspace as a whole (0508): everyone in it, or the people chosen; and whether one person may.
  route('POST', '/api/peers/changers', async ({ host, req, res }) => {
    const peers = await host.peersForInvites();
    const { to } = await readChecked(req, body({ to: z.enum(['everyone', 'chosen'], { error: 'Everyone, or the people chosen' }) }));
    await allowed(() => peers.setChangers(to));
    send(res, 200, await peers.people());
  }),
  route('POST', /^\/api\/peers\/people\/([0-9a-f]{64})\/changes$/, async ({ host, req, res, params }) => {
    const peers = await host.peersForInvites();
    const { may } = await readChecked(req, body({ may: z.boolean({ error: 'Whether they may change it' }) }));
    await allowed(() => peers.setChanges(params[0]!, may));
    send(res, 200, await peers.people());
  }),
  // The owner gives their role to someone in the workspace (0070), staying an admin.
  route('POST', /^\/api\/peers\/owner\/([0-9a-f]{64})$/, async ({ host, res, params }) => {
    const peers = await host.peersForInvites();
    await allowed(() => peers.makeOwner(params[0]!));
    send(res, 200, await peers.people());
  }),
  // Someone who lost their identity recognised in a new one already in (0686): the new one takes their place.
  route('POST', /^\/api\/peers\/people\/([0-9a-f]{64})\/continues$/, async ({ host, req, res, params }) => {
    const peers = await host.peersForInvites();
    const { lost } = await readChecked(req, body({ lost: z.string().regex(/^[0-9a-f]{64}$/, { error: 'Whom they take the place of' }) }));
    const { spacesLeft } = await allowed(() => peers.recognise(lost, params[0]!));
    send(res, 200, { ...(await peers.people()), spacesLeft });
  }),
  // Someone saying they are another here who lost their identity (0689): for an admin to give them that place.
  route('POST', /^\/api\/peers\/people\/([0-9a-f]{64})\/claim$/, async ({ host, res, params }) => {
    const peers = await host.peersForInvites();
    await allowed(() => peers.claim(params[0]!));
    send(res, 200, await peers.people());
  }),
  // `closeLinks` (0676): every invite link still open closed too, not only those they joined by.
  route('DELETE', /^\/api\/peers\/people\/([0-9a-f]{64})$/, async ({ host, req, res, params }) => {
    const peers = await host.peersForInvites();
    const { closeLinks } = await readChecked(req, body({ closeLinks: z.boolean().optional() }));
    // A workspace the server keeping your identity gives you to keep (0698): not left from here while it keeps it.
    if ((await peers.node.me())?.id === params[0]) {
      const by = await host.person.keptBy?.(peers.node.ws.id);
      if (by) throw new HttpError(409, `${by} gives you this workspace to keep while it keeps your identity: ask whoever runs it to take you out`);
    }
    await allowed(() => peers.removePerson(params[0]!, { closeLinks: closeLinks === true }));
    send(res, 200, await peers.people());
  }),

  // Who may change what (0066): a file's access; rules and groups.
  route('GET', '/api/access', async ({ host, res, q }) => {
    const { path } = query(PathIn, q);
    send(res, 200, host.peers ? await host.peers.access(path) : { canWrite: true, rule: null, admin: false, you: null, readers: null, notKept: [] });
  }),
  // Whether this person may make a file in a folder ('' the top), by the rules that hold there (0508): ＋ offered or not.
  route('GET', '/api/access/make', async ({ host, res, q }) => {
    const folder = (q.get('folder') ?? '').replace(/^\/+|\/+$/g, '');
    send(res, 200, { may: host.peers ? await host.peers.mayMake(folder) : true });
  }),
  // A file's or folder's permissions (0069): who may change it, who reads it (a folder's: what is made in it).
  route('GET', '/api/permissions', async ({ host, res, q }) => {
    const peers = host.peers;
    if (!peers) throw new HttpError(400, 'Permissions are for a workspace shared with other devices');
    const raw = query(RulePathIn, q).path;
    const path = raw === '' || raw === '/' ? '' : raw.endsWith('/') ? `${host.relPath(raw.slice(0, -1))}/` : host.relPath(raw);
    send(res, 200, await peers.permissions(path));
  }),
  route('POST', '/api/permissions', async ({ host, req, res }) => {
    const peers = host.peers;
    if (!peers) throw new HttpError(400, 'Permissions are for a workspace shared with other devices');
    // Who may change it and who reads it: each a list, null for everyone, or left as it is if not said.
    const list = whom('Name people, groups or admins').nullable().optional();
    const b = await readChecked(req, body({ path: rulePath, write: list, read: list }));
    const raw = b.path;
    const path = raw === '' || raw === '/' ? '' : raw.endsWith('/') ? `${host.relPath(raw.slice(0, -1))}/` : host.relPath(raw);
    const change = { write: b.write, read: b.read };
    await allowed(() => peers.setPermissions(path, change));
    send(res, 200, await peers.permissions(path));
  }),
  // Who reads a file (0066): everyone in the workspace (null), or an audience; it moves to that audience's space.
  route('POST', '/api/audience', async ({ host, req, res }) => {
    const peers = host.peers;
    if (!peers) throw new HttpError(400, 'Who reads what is for a workspace shared with other devices');
    const b = await readChecked(req, body({ path: given('path'), audience: whom('An audience is a list of people, groups or admins, or null for everyone').nullable() }));
    const path = host.relPath(b.path);
    const audience = b.audience;
    await allowed(() => peers.setAudience(path, audience));
    send(res, 200, await peers.access(path));
  }),
  // A file's pages published (0268): listed; published (or one updated, `update`, to the file as it is now); unpublished.
  route('GET', '/api/publications', async ({ host, res, q }) => {
    const peers = host.peers;
    if (!peers) throw new HttpError(400, 'Pages are published from a workspace shared through a server');
    send(res, 200, await peers.publications(host.relPath(query(PathIn, q).path)));
  }),
  route('POST', '/api/publications', async ({ host, req, res }) => {
    const peers = host.peers;
    if (!peers) throw new HttpError(400, 'Pages are published from a workspace shared through a server');
    const b = await readChecked(req, body({ path: given('path'), update: z.string().regex(/^[0-9a-f]{32}$/, { error: 'Not a page published' }).optional() }));
    const path = host.relPath(b.path);
    send(res, 200, await allowed(() => peers.publish(path, b.update)));
  }),
  route('DELETE', '/api/publications', async ({ host, res, q }) => {
    const peers = host.peers;
    if (!peers) throw new HttpError(400, 'Pages are published from a workspace shared through a server');
    const { path, id } = query(z.object({ path: z.string({ error: 'Say which file' }), id: z.string().regex(/^[0-9a-f]{32}$/, { error: 'Not a page published' }) }), q);
    send(res, 200, await allowed(() => peers.unpublish(host.relPath(path), id)));
  }),
  route('GET', '/api/rules', async ({ host, res }) => {
    send(res, 200, host.peers ? await host.peers.rules() : { admin: false, rules: [], groups: [], permissions: [], clashes: [] });
  }),
  // A clash's losing change made again, on purpose, after both (0078): an admin's (as the change needs).
  route('POST', /^\/api\/clashes\/([0-9a-f]{64})\/redo$/, async ({ host, res, params }) => {
    const peers = await host.peersForInvites();
    await allowed(() => peers.redo(params[0]!));
    send(res, 200, await peers.rules());
  }),
  route('POST', '/api/rules', async ({ host, req, res }) => {
    const peers = await host.peersForInvites();
    const rule = 'A rule has a path and whom it names';
    const { path, by } = await readChecked(req, body({ path: z.string({ error: rule }), by: whom(rule) }));
    await allowed(() => peers.setRule(path, by));
    send(res, 200, await peers.rules());
  }),
  route('POST', /^\/api\/groups\/([a-z0-9][a-z0-9-]{0,39})$/, async ({ host, req, res, params }) => {
    const peers = await host.peersForInvites();
    // An admin or a member of the group; anything else, out of it.
    const { who, role } = await readChecked(req, body({ who: given('who'), role: z.enum(['admin', 'member']).nullable().catch(null) }));
    await allowed(() => peers.setGroupRole(params[0]!, who, role));
    send(res, 200, await peers.rules());
  }),

  route('POST', '/api/peers/name', async ({ host, req, res }) => {
    const peers = await host.peersForInvites();
    const { name } = await readChecked(req, body({ name: given('name') }));
    try {
      // The device's, in every workspace, where a hub keeps its name (0332); this one's took it with the others.
      if (host.options.renameDevice) await host.options.renameDevice(name);
      else await peers.rename(name);
    } catch (e) {
      throw new HttpError(400, (e as Error).message);
    }
    send(res, 200, { name: peers.node.name });
  }),
];

// Features (0082): how each stands for the workspace, turning one on or off for it (and its settings), and its own routes.
/** A feature's id (FEATURE_ID: 'annotations', or 'acme.wordcloud' from elsewhere, 0196) in a path. */
const FEATURE_IN_PATH = '([a-z][a-z0-9-]{0,40}(?:\\.[a-z][a-z0-9-]{0,40})?)';
const FEATURE_ROUTE = new RegExp(`^/api/features/${FEATURE_IN_PATH}/(.+)$`);
const featureRoutes: Route[] = [
  route('GET', '/api/features', async ({ host, res }) => send(res, 200, { features: await host.features.status(), missing: host.features.missing() })),
  // What the workspace chose for its slots (0417 §7: by slot, a feature's id), and choosing one, or (null) Kuraa's own.
  route('GET', '/api/slots', async ({ host, res }) => send(res, 200, { slots: host.features.slotChoices() })),
  route('PATCH', '/api/slots', async ({ host, req, res }) => {
    const b = await readChecked(req, body({
      slot: z.string({ error: 'The slot (slot) is its name' }),
      feature: z.string({ error: 'The feature (feature) is its id, or null for Kuraa’s own' }).nullable(),
      by: opaque,
    }));
    send(res, 200, { slots: await host.features.setSlot(b.slot, b.feature, personOf(b.by)) });
  }),
  // The themes the host's owner added (0196, step 4), for everyone using it to choose from: data only, checked.
  route('GET', '/api/themes', async ({ host, res }) => send(res, 200, { themes: (host.options.themes ?? []).map(({ id, theme }) => ({ id, theme })) })),
  // The styles the host's owner added (0212, step 4): CSS, full access, shown only to those who choose one.
  route('GET', '/api/styles', async ({ host, res }) => send(res, 200, { styles: (host.options.styles ?? []).map(({ id, label, description }) => ({ id, label, ...(description ? { description } : {}) })) })),
  route('GET', /^\/api\/styles\/([a-z0-9.-]{1,90})$/, async ({ host, res, params }) => {
    const style = host.options.styles?.find((s) => s.id === params[0]);
    if (!style) throw new HttpError(404, 'No such style');
    res.writeHead(200, { 'content-type': 'text/css; charset=utf-8', 'cache-control': 'no-cache' });
    res.end(style.css);
  }),
  // A font one of them brings (0212, step 3), by its place in the theme's fontFiles: read and checked as the host started.
  route('GET', /^\/api\/themes\/([a-z0-9.-]{1,90})\/fonts\/(\d{1,2})$/, async ({ host, res, params }) => {
    const theme = host.options.themes?.find((t) => t.id === params[0]);
    const bytes = theme?.fontBytes?.[Number(params[1])];
    if (!bytes) throw new HttpError(404, 'No such font');
    res.writeHead(200, { 'content-type': fontType(theme!.theme.fontFiles?.[Number(params[1])]?.file ?? ''), 'content-length': bytes.byteLength, 'cache-control': 'no-cache' });
    res.end(bytes);
  }),
  // The language packs (0269): Kuraa's own English and those the host's owner added, for each person to choose among.
  // Listed by language; each pack had by itself, as only the chosen language's are needed.
  route('GET', '/api/languages', async ({ host, res }) => send(res, 200, {
    languages: (host.options.languages ?? []).map(({ id, pack }) => ({ id, locale: pack.locale, label: pack.label, ...(pack.description ? { description: pack.description } : {}) })),
  })),
  route('GET', /^\/api\/languages\/([a-z0-9.-]{1,90})\/([A-Za-z0-9-]{1,35})$/, async ({ host, res, params }) => {
    const found = host.options.languages?.find((l) => l.id === params[0] && l.pack.locale === params[1]);
    if (!found) throw new HttpError(404, 'No such language pack');
    send(res, 200, found.pack);
  }),
  // Components' client halves (0196, step 6): where the page loads each from (this origin, under /components/).
  route('GET', '/api/component-clients', async ({ host, res }) => send(res, 200, { clients: (host.options.clients ?? []).map((c) => ({ id: c.id, url: clientUrl(c), requires: c.requires ?? {}, ...(c.uses ? { uses: c.uses } : {}) })) })),
  // Everyone's own files beside a document by a companion suffix, with their text: as they are, or at a commit (a past version).
  route('GET', '/api/companions', async ({ host, res, q }) => {
    const asked = query(z.object({
      path: given('path'),
      suffix: given('suffix'),
      // A past version, if one is asked for.
      commit: z.preprocess((c) => c || undefined, z.string().regex(/^[0-9a-f]{4,40}$/, { error: 'Not a commit' }).optional()),
    }), q);
    const doc = host.relPath(asked.path);
    const { suffix, commit } = asked;
    if (!host.features.suffixes().includes(suffix)) throw new HttpError(400, 'Not a companion suffix');
    const folder = `${doc}${suffix}`;
    const out: { person: string; path: string; text: string }[] = [];
    if (commit) {
      const listed = (await host.git.list(`${commit}:${folder}`, { mayFail: true })).map((e) => e.path);
      for (const name of listed) {
        const person = ownerOf(name);
        if (!person) continue;
        const text = await host.textAt(commit, `${folder}/${name}`);
        if (text !== null) out.push({ person, path: `${folder}/${name}`, text });
      }
    } else {
      for (const p of await host.features.filesOf(doc)) {
        if (!p.startsWith(`${folder}/`)) continue;
        const text = await readFile(host.resolvePath(p), 'utf8').catch(() => null);
        if (text !== null) out.push({ person: ownerOf(p)!, path: p, text });
      }
    }
    send(res, 200, { companions: out });
  }),
  route('PATCH', new RegExp(`^/api/features/${FEATURE_IN_PATH}$`), async ({ host, req, res, params }) => {
    const b = await readChecked(req, body({
      on: z.boolean({ error: '“on” is true or false' }).optional(),
      settings: z.record(z.string(), z.unknown(), { error: 'Settings are an object' }).optional(),
      by: opaque,
    }));
    const status = await host.features.setWorkspace(params[0]!, { on: b.on, settings: b.settings as Record<string, never> | undefined }, personOf(b.by));
    // Rooms open now keep its state from here on, before anyone is told it is on.
    await host.seedOpenRooms();
    send(res, 200, status);
  }),
  ...(['GET', 'POST', 'PATCH', 'DELETE'] as const).map((method) => route(method, FEATURE_ROUTE, async ({ host, req, res, q, params }) => {
    // A person part's first (0298): the person's, whether or not the workspace has the feature on.
    const found = personRoute(host, params[0]!, method, params[1]!) ?? (await host.features.findRoute(params[0]!, method, params[1]!));
    // Served as its definition says (0417 §8), failing in the one shape.
    return serveTyped({ route: found.route, params: found.params, req, res, query: q, sendFile: sendFeatureFile, log: (m) => host.log(`${params[0]}: ${m}`) });
  })),
];

// Shown types' services (0219: office documents, edited by LibreOffice here): their own routes, JSON or bytes.
const FORMAT_ROUTE = new RegExp(`^/api/formats/${FEATURE_IN_PATH}/(.+)$`);
const formatRoutes: Route[] = (['GET', 'POST'] as const).map((method) => route(method, FORMAT_ROUTE, async ({ host, req, res, q, params }) => {
  const b = method === 'GET' ? undefined : await readChecked(req, body({ body: opaque, by: opaque }));
  // A long poll stops waiting when the page goes away.
  const gone = new AbortController();
  res.on('close', () => gone.abort());
  const by = personOf(b?.by);
  const r = await host.formatServices.route(params[0]!, method, params[1]!, q, b?.body, by ? { name: by.name, email: by.email } : null, gone.signal);
  if (res.writableEnded || res.destroyed) return;
  if (r.bytes) {
    const shown = FormatServices.shown(r.type);
    res.writeHead(r.status ?? 200, {
      'content-type': shown ? r.type! : 'application/octet-stream',
      'x-content-type-options': 'nosniff',
      'cache-control': 'no-store',
      ...(shown ? {} : { 'content-disposition': 'attachment' }),
    });
    res.end(Buffer.from(r.bytes.buffer, r.bytes.byteOffset, r.bytes.byteLength));
  } else send(res, r.status ?? 200, r.json ?? null);
}));

const ROUTES: Route[] = [...formatRoutes, ...workspaceRoutes, ...runRoutes, ...renderRoutes, ...toolRoutes, ...fileRoutes, ...historyRoutes, ...peerRoutes, ...personRoutes, ...accountRoutes, ...pairingRoutes, ...backupRoutes, ...credentialRoutes, ...outsideLinkRoutes, ...writingRoutes, ...openFileRoutes, ...featureRoutes];

/** The route for a request, and the groups of its path. */
function findRoute<H = Host>(method: string, path: string, routes: Route<H>[] = ROUTES as Route<H>[]): { route: Route<H>; params: string[] } | null {
  for (const r of routes) {
    if (r.method !== method) continue;
    if (typeof r.path === 'string') {
      if (r.path === path) return { route: r, params: [] };
      continue;
    }
    const m = r.path.exec(path);
    if (m) return { route: r, params: m.slice(1) };
  }
  return null;
}

/** Your identity's routes and pairing's: what a hub serves itself, with no workspace open (personRequest). */
const PERSON_ROUTES: Route<PersonHere>[] = [...personRoutes, ...accountRoutes, ...pairingRoutes];

/**
 * Your identity, on a hub with no workspace open (0386, 0402): its routes (`/api/person…`, `/api/pair…`) answered by
 * the hub, through `host`, which is no workspace's: whose identity it is, the hub's PersonScope, and its log. The access
 * code is the caller's to have checked. Whether it was one of them.
 */
export async function personRequest(host: PersonHere, req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
  const found = findRoute(req.method ?? 'GET', url.pathname, PERSON_ROUTES);
  if (!found) return false;
  try {
    await found.route.handle({ host, req, res, url, q: url.searchParams, params: found.params });
  } catch (err) {
    const status = err instanceof HttpError ? err.status : err instanceof NotAllowed ? 403 : 500;
    if (status === 500) host.log(`error: ${(err as Error).stack ?? err}`);
    if (!res.headersSent) send(res, status, errorBody(err));
    else res.end();
  }
  return true;
}

/**
 * What a request asks for, or null if it is no address (`//`, `//[`: 0136). Read before anything
 * else, token or not, so one that cannot be read must be an answer (400), never an error nobody caught.
 */
export function requestUrl(req: IncomingMessage): URL | null {
  try {
    return new URL(req.url ?? '/', 'http://localhost');
  } catch {
    return null;
  }
}

export function createRequestHandler(host: Host) {
  // An identity line pasted for this request (0454), held for it alone. A server keeping your identity lends no key
  // (0702): it signs the act itself (accountAct).
  const pasted = (req: IncomingMessage, act: () => Promise<boolean>) => {
    return req.headers['x-kuraa-identity'] ? personKeys(host).then((m) => m.pastedFor(req.headers, act)) : act();
  };
  return (req: IncomingMessage, res: ServerResponse): Promise<boolean> => pasted(req, () => handle(req, res)).catch((err: Error) => {
    if (!res.headersSent) send(res, err instanceof HttpError ? err.status : 500, errorBody(err));
    return true;
  });
  async function handle(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    const url = requestUrl(req);
    if (!url) {
      send(res, 400, { error: 'Bad request' });
      return true;
    }
    const path = url.pathname;
    const isApi = path.startsWith('/api/');
    const isGit = path === '/git' || path.startsWith('/git/');

    // Only at a name for this computer, when it listens there alone; pages
    // elsewhere read its answers only from origins the operator named (origins.ts).
    if (!hostAllowed(req, host.requests)) {
      refuseHost(res);
      return true;
    }
    corsHeaders(req, res, host.requests);
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return true;
    }

    // A host is not a hub (hub.ts): asked for a hub's API, it says so rather than serving the page.
    if (path === '/hub' || path.startsWith('/hub/')) {
      send(res, 404, { error: 'This is a host of one workspace, not a hub' });
      return true;
    }
    if (!isApi && !isGit) {
      return (await serveComponentFile(host.options.clients, req, res))
        // A download's files pages may load (0475): a block renderer's library, fetched at the person's asking.
        || (await host.downloads.serve(req, res))
        || serveStaticFrom(host.options.staticDir, req, res);
    }

    if (!sameToken(tokenOf(req, { git: isGit }), host.token)) {
      if (isGit) res.setHeader('www-authenticate', 'Basic realm="kuraa"');
      send(res, 401, { error: 'Unauthorized' });
      return true;
    }

    try {
      if (isGit) {
        await gitBackend(host, req, res, url);
        return true;
      }
      const found = findRoute(req.method ?? 'GET', path);
      if (!found) throw new HttpError(404, `No route: ${req.method} ${path}`);
      // A request a second or more in the answering: said, as the queue says what held it (serial.ts).
      const started = Date.now();
      await found.route.handle({ host, req, res, url, q: url.searchParams, params: found.params });
      const took = Date.now() - started;
      if (took >= SLOW_MS) host.log(`slow: ${req.method} ${path} took ${took} ms`);
    } catch (err) {
      // Refused by the policy, wherever (a server's page, say, asking for a new document: 0099): 403, not an error.
      const status = err instanceof HttpError ? err.status : err instanceof NotAllowed ? 403 : 500;
      if (status === 500) host.log(`error: ${(err as Error).stack ?? err}`);
      if (!res.headersSent) send(res, status, errorBody(err));
      else res.end();
    }
    return true;
  }
}

/**
 * Refuses a push whose new commits add a symbolic link anywhere (as a file, or
 * a file made one): the host never follows links (0037), and a pushed one would
 * otherwise be checked out into the working tree. Links already in the history
 * do not stop a push.
 */
const PRE_RECEIVE = `#!/bin/sh
# Written by kuraa, for pushes to its host only (git http-backend, core.hooksPath).
while read old new ref; do
  case "$new" in *[!0]*) ;; *) continue ;; esac
  if git log --raw -m --root --no-renames --format= "$new" --not --all | grep -q '^:[0-7]* 120000 '; then
    echo "kuraa: $ref adds a symbolic link, which this workspace does not take." >&2
    exit 1
  fi
done
exit 0
`;

/**
 * The folder of hooks pushes run (in .git/kuraa, kuraa's own): written each
 * time, so it is always there and this version, and moved into place, so a push
 * at the same moment never runs half of it.
 */
async function pushHooks(host: Host): Promise<string> {
  const dir = join(await host.git.gitDir(), 'kuraa', 'hooks');
  await mkdir(dir, { recursive: true });
  const tmp = join(dir, `.pre-receive-${randomBytes(6).toString('hex')}`);
  await writeFile(tmp, PRE_RECEIVE, { mode: 0o755 });
  await renameOver(tmp, join(dir, 'pre-receive'));
  return dir;
}

/** How long a git request may go with nothing passing either way, and how long at all (a first clone of a large workspace over a slow line). */
const GIT_HTTP_QUIET_MS = 5 * 60_000;
const GIT_HTTP_MOST_MS = 2 * 60 * 60_000;

/** The repository over git's smart HTTP protocol, through `git http-backend`. */
async function gitBackend(host: Host, req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  // Served by the git program alone (0248, 0285): a host with libgit2 alone (a phone, a computer with no git program, or
  // its owner's setting) serves no git to git, and says so (git shows the status: 501).
  if (!hasGitProgram(host.git)) throw new HttpError(501, 'This host serves no git to git: it has no git program (Kuraa 0285). Clone the workspace from a computer that has one.');
  const pathInfo = '/.git' + url.pathname.replace(/^\/git/, '');
  if (url.pathname.endsWith('/git-receive-pack') || url.searchParams.get('service') === 'git-receive-pack') {
    // A push updates the working tree, which must be clean: commit open rooms first.
    await host.serial(() => host.commitAll());
  }
  // Pushes run kuraa's hooks, not the repository's: a push may not add a link (0037).
  const child = host.git.serveHttp({
    GIT_PROJECT_ROOT: host.dir,
    GIT_HTTP_EXPORT_ALL: '1',
    PATH_INFO: pathInfo,
    QUERY_STRING: url.search.slice(1),
    REQUEST_METHOD: req.method ?? 'GET',
    CONTENT_TYPE: req.headers['content-type'] ?? '',
    CONTENT_LENGTH: req.headers['content-length'] ?? '',
    HTTP_CONTENT_ENCODING: String(req.headers['content-encoding'] ?? ''),
    REMOTE_USER: 'kuraa',
    REMOTE_ADDR: req.socket.remoteAddress ?? '',
    GIT_HTTP_MAX_REQUEST_BUFFER: '100M',
  }, { hooks: await pushHooks(host) });
  // Stopped (git, and what it started) when whoever asked has gone, when nothing has passed either way
  // for a while, or after a long time whatever it is doing (0136): a clone left in the middle had its
  // backend waiting for good to write to nobody, and this request never done.
  let over = false;
  const stop = () => {
    if (!over) child.stop();
  };
  const limit = setTimeout(stop, GIT_HTTP_MOST_MS);
  let quiet: NodeJS.Timeout | undefined;
  const stillGoing = () => {
    clearTimeout(quiet);
    quiet = setTimeout(stop, GIT_HTTP_QUIET_MS);
  };
  stillGoing();
  res.on('close', stop);
  req.on('aborted', stop);
  req.on('error', stop);
  req.on('data', stillGoing);
  res.on('drain', stillGoing);
  // A backend that answers and leaves before it has read all it was sent (a path it does not serve) closes
  // its input under what is still being written to it: its answer is the answer, not an error nobody catches.
  child.stdin.on('error', () => req.unpipe(child.stdin));
  req.pipe(child.stdin);
  let headerDone = false;
  let buf = Buffer.alloc(0);
  child.stdout.on('data', (chunk: Buffer) => {
    stillGoing();
    if (headerDone) {
      // Wait for the client when it reads slower than git writes (a large clone).
      if (!res.write(chunk)) {
        child.stdout.pause();
        res.once('drain', () => child.stdout.resume());
      }
      return;
    }
    buf = Buffer.concat([buf, chunk]);
    const idx = buf.indexOf('\r\n\r\n');
    const idx2 = buf.indexOf('\n\n');
    const end = idx >= 0 ? idx : idx2;
    if (end < 0) return;
    const sepLen = idx >= 0 ? 4 : 2;
    const headers = buf.subarray(0, end).toString('utf8').split(/\r?\n/);
    let status = 200;
    for (const line of headers) {
      const c = line.indexOf(':');
      if (c < 0) continue;
      const name = line.slice(0, c).trim();
      const value = line.slice(c + 1).trim();
      if (name.toLowerCase() === 'status') status = Number.parseInt(value, 10) || 200;
      else res.setHeader(name, value);
    }
    res.writeHead(status);
    headerDone = true;
    res.write(buf.subarray(end + sepLen));
  });
  let stderr = '';
  child.stderr.on('data', (c: Buffer) => (stderr += c.toString()));
  await new Promise<void>((resolveDone) => {
    const done = (why: string) => {
      if (over) return;
      over = true;
      clearTimeout(limit);
      clearTimeout(quiet);
      if (res.destroyed) return resolveDone();
      if (!headerDone) send(res, 500, { error: `git http-backend failed (${why}): ${stderr}` });
      else res.end();
      resolveDone();
    };
    // Not started at all (no git to run): said, as any failure of it.
    child.on('error', (e) => done(e.message));
    child.on('close', (code, signal) => done(String(signal ?? code)));
  });
  if (url.pathname.endsWith('/git-receive-pack')) {
    // The working tree moved: bring open rooms up to date.
    await host.serial(() => host.checkAll());
    // Every page reads the list again (0204): a host that does not watch its files heard of it nowhere else.
    host.filesChanged(null);
    // And the branch: the other devices and the online copies hear of what was pushed now, not at the next save (0136).
    host.refsChanged();
  }
}

/** How long a file of the web client is kept by the browser: those Vite names by their content (assets/) for good, the rest asked again. */
function cacheFor(res: ServerResponse, pathname: string): void {
  res.setHeader('cache-control', pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
  // The render page and its worker (0300), which a worker takes from its own headers, not from the page.
  if (pathname === '/render.html' || /^\/assets\/render-worker-[\w-]+\.js$/.test(pathname)) res.setHeader('content-security-policy', RENDER_PAGE_CSP);
}

/**
 * The render page's policy (0300; render.html says the same): WebAssembly compiled, workers of its own, its host to
 * connect to and nothing else.
 */
export const RENDER_PAGE_CSP = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self' ws://127.0.0.1:* ws://localhost:*; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/** sirv's server for each folder, made from its files as they were when its index.html was last written. */
const statics = new Map<string, { serve: ReturnType<typeof sirv>; index: number }>();

/** index.html with a tag in its head (`serveStaticFrom`'s `head`), by folder, made again when index.html changes. */
const headed = new Map<string, { index: number; head: string; html: Buffer }>();

/**
 * A file of the built web client (sirv), index.html for any path that names no file and has no extension. Only
 * the files in the folder when it was listed are served (sirv's production mode), never one outside it, nor a
 * dotfile; listed again when index.html changes (the client built again while the host runs). `head`, where given,
 * goes into index.html's head wherever it is served (0402: whose page it is, on a device several people use).
 */
export function serveStaticFrom(root: string | undefined, req: IncomingMessage, res: ServerResponse, head?: string): boolean {
  if (!root) {
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end('Kuraa host. Open the web client and point it at this URL.');
    return true;
  }
  try {
    decodeURIComponent(requestUrl(req)?.pathname ?? '');
  } catch {
    res.writeHead(400);
    res.end('Bad path');
    return true;
  }
  const base = resolve(root);
  const index = statSync(join(base, 'index.html'), { throwIfNoEntry: false });
  if (!index?.isFile()) {
    res.writeHead(404);
    res.end('Not found');
    return true;
  }
  if (head && servesIndex(base, req)) {
    let h = headed.get(base);
    if (h?.index !== index.mtimeMs || h.head !== head) {
      const html = readFileSync(join(base, 'index.html'), 'utf8');
      const at = html.indexOf('</head>');
      h = { index: index.mtimeMs, head, html: Buffer.from(at < 0 ? head + html : html.slice(0, at) + head + html.slice(at)) };
      headed.set(base, h);
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'content-length': h.html.length });
    res.end(req.method === 'HEAD' ? undefined : h.html);
    return true;
  }
  let s = statics.get(base);
  if (s?.index !== index.mtimeMs) {
    s = { serve: sirv(base, { single: true, etag: true, setHeaders: cacheFor }), index: index.mtimeMs };
    statics.set(base, s);
  }
  s.serve(req, res, () => {
    res.writeHead(404);
    res.end('Not found');
  });
  return true;
}

/** Whether sirv would answer with index.html: a GET or HEAD for no file of the folder's, with no extension (single mode). */
function servesIndex(base: string, req: IncomingMessage): boolean {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  const path = decodeURIComponent(requestUrl(req)?.pathname ?? '/');
  if (path === '/' || path === '/index.html') return true;
  if (extname(path)) return false;
  const file = resolve(base, `.${path}`);
  return !(file.startsWith(base + sep) && statSync(file, { throwIfNoEntry: false })?.isFile());
}

/** A commit message's subject (its first paragraph, on one line, as git's %s) and the rest (as %b). */
function subjectAndBody(message: string): { subject: string; body: string } {
  const text = message.replace(/^\n+/, '');
  const at = text.search(/\n\s*\n/);
  const head = at < 0 ? text : text.slice(0, at);
  return { subject: head.trim().replace(/\s*\n\s*/g, ' '), body: at < 0 ? '' : text.slice(at).replace(/^\s*\n/, '') };
}
