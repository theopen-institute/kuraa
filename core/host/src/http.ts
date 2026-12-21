// The host's HTTP surface. Every /api and /git request needs the workspace token.
//
// The API is a table of routes, grouped by what they are about (the workspace,
// running code, files, history, devices). A route is a method, a path (exact, or
// a pattern whose groups the handler reads), and a handler given the request in
// a context.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { constants } from 'node:fs';
import { lstat, mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { STATE_KEY, type ChunkRef, type RunRecord } from '@kuraa-writer/run-kit';
import type { HostPorts } from './host-ports.js';
import type { RequestGate } from './origins.js';
import type { RoomRecord } from './room-records.js';
import type { TreeEntry } from './file-list.js';
import type { WorkRun } from './peers/work.js';
import type { Peers } from './peers/peers.js';
import type { PresenceUser } from '@kuraa-writer/session/server';
import type { PersonHere } from './person-scope.js';
import type { RunDescription } from './run-environment.js';
import { isoTime, type Commit } from './repository.js';
import { z } from 'zod';
import { hexKey } from './peers/shapes.js';
import { body, checked, given, opaque, passOver, personOf } from './input.js';
import { readFileFields, writeFileFields } from './file-fields.js';
import { MERGE_AUTHOR } from './merging.js';
import { VERSION_OF_TRAILER, partsSaid } from './messages.js';
import { creditFor } from './committer.js';
import { HttpError, NotAllowed } from './base/errors.js';
import { personChanged, personGate, settingsKeyAnew, type PersonGate } from './person-acts.js';
import { pairingRoutes } from './pairing-routes.js';
import { bodyLimit, dispatch, MAX_BODY, PART_BODY, readBody, readChecked, requestUrl, sameToken, send, send204, sendError, sendFeatureFile, SENT, servedBy, tokenOf, withStatus, type Route as RouteOf } from './http-core.js';
import { ACCESS, BACKUPS, FEATURE_ID_PATTERN, FEATURES, FILES, HISTORY, LANGUAGES, PEERS, RUNS, STYLES, THEMES, WORKSPACE, type CommitInfo, type CompanionFile, type ComponentsInfo, type RoomInfo, type Synced } from '@kuraa-writer/core-routes';
import type { Backups } from '@kuraa-writer/page-kit';
import { StaticFiles } from './static-files.js';
import { pageStartLine } from './startTimeline.js';
import { personRoutes } from './person-routes.js';
import { hasGitProgram } from './repositoryLibgit.js';
import { exists, writeAtomic } from './base/files.js';
import { checkPortable, commitRestored, deleteFile, lexists, renameFile } from './file-moves.js';
import { nothingWritten } from './nothing-written.js';
import { renderRoutes } from './render-routes.js';
import { toolRoutes } from './tool-routes.js';
import { credentialRoutes } from './credential-routes.js';
import { accountRoutes } from './account-routes.js';
import { personRoute } from './person-parts.js';
import { serveTyped } from './feature-routes.js';
import { outsideLinkRoutes } from './outside-links.js';
import { writingRoutes } from './writing.js';
import { openFileRoutes } from './open-files.js';
import { FormatServices } from './format-services.js';
import type { IncomingDeletions } from './incoming-deletions.js';
import type { HistoryChecked } from './history-check.js';
import { corsHeaders, hostAllowed, refuseHost } from './origins.js';
import { clientUrl, serveComponentFile, type ComponentClient } from './component-packages.js';
import { COMPONENT_FILE, DOWNLOAD_FILE, notFound, openPathOf, pageFile, preflight, READS, type OpenAsked, type OpenPath } from './open-paths.js';
import type { Downloads } from './downloads.js';
import { ownerOf } from '@kuraa-writer/host-kit';
import { fontType } from '@kuraa-writer/theme-kit';
import { ORDER_FILE, followOrders, ordersAfterRestore, readOrders, writeOrders } from './order.js';
import { HELD_ID } from './deleted-files.js';
import { RepositoryNotDeleted } from './backups.js';
import { rereadNamed, workspaceHealth } from './health.js';

/** What the host's own routes reach of it beyond its ports (0792 R4): its access, and the workspace's name, runs, syncing and devices as the page asks for them. Host implements it. */
export interface HostServed {
  readonly token: string;
  readonly requests: RequestGate;
  readonly formatServices: Pick<FormatServices, 'route'>;
  readonly sharedName: string | null;
  readonly syncNotYet: boolean;
  components(): Promise<ComponentsInfo>;
  describe(rec: RoomRecord): RoomInfo;
  ensureName(): Promise<void>;
  rename(raw: unknown, by?: PresenceUser): Promise<string>;
  fork(o?: { reclaims?: boolean; offer?: boolean }): Promise<void>;
  whoRuns(languages: string[]): Promise<string | null>;
  runElsewhere(run: WorkRun, by?: { name: string; color: string }): Promise<{ record: RunRecord } | { why: string | null }>;
  runsOf(path: string): Promise<RunRecord[]>;
  pendingOf(path: string): Promise<RunRecord[]>;
  clearRuns(path: string, chunk?: ChunkRef): Promise<void>;
  askedOf(path: string): string[];
  treeEntries(paths: string[], branch: string): Promise<TreeEntry[]>;
  setHeaderCommitted(path: string, fields: Record<string, unknown>, by: PresenceUser | null): Promise<string | null>;
  notKept(path: string): Promise<{ commit: string; merge: string }[]>;
  syncNow(): Promise<Synced>;
  /** Files deleted outside the app, many at once, held for the person (0821), and their answer. */
  heldDeletions(): string[];
  answerHeldDeletions(answer: 'delete' | 'restore'): Promise<string[]>;
  /** Many files deleted on other devices, put away here, told to the person once (0822). */
  readonly deletedElsewhere: Pick<IncomingDeletions, 'notices' | 'dismiss'>;
  putBackDeletedElsewhere(id: string): Promise<string[]>;
  /** This device's history as last checked (0826). */
  historyChecked(): Promise<HistoryChecked | null>;
  peersForInvites(): Promise<Peers>;
}

/** The host as its routes have it: its ports, what acts for its person (PersonHere), and what they alone reach. */
type ServedHost = HostPorts & PersonHere & HostServed;
/** A route of the host's own, answering through ServedHost unless it says otherwise; your identity's behind their gate. */
type Route<H = ServedHost> = RouteOf<H, PersonGate>;

/**
 * What this host runs, for the page: as the runner describes it, and where code cannot run here (off, or where it runs
 * not there), which other device could (0368), in words.
 */
async function runInfo(host: ServedHost): Promise<RunDescription & { elsewhere?: string; runsFor?: RunsFor[] }> {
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
  // The state it makes and the one above it (0842): kept where both are keys as pages make them, else left out.
  key: z.string().regex(STATE_KEY).optional().catch(undefined),
  from: z.string().regex(STATE_KEY).optional().catch(undefined),
}, { error: 'Missing chunk' }).transform((c) => {
  const { key, from, ...rest } = c;
  return key !== undefined && from !== undefined ? { ...rest, key, from } : rest;
});

/** A list of names some people, groups or admins, as a permission or a rule names them. */
const whom = (message: string) => z.array(z.string({ error: message }), { error: message });

// ---------------------------------------------------------------------------
// Routes

/** A route: its method, its path, what it takes where more than BODY_MAX (`body`), and its handler. */
function route<H = ServedHost>(method: Route['method'], path: Route['path'], handle: Route<H>['handle']): Route<H>;
function route<H = ServedHost>(method: Route['method'], path: Route['path'], o: Pick<Route, 'body'>, handle: Route<H>['handle']): Route<H>;
function route<H>(method: Route['method'], path: Route['path'], a: Pick<Route, 'body'> | Route<H>['handle'], b?: Route<H>['handle']): Route<H> {
  return typeof a === 'function' ? { method, path, handle: a } : { method, path, ...a, handle: b! };
}

/** A core route served from its definition (0831 R10e), answering through ServedHost; `o`, the most its body may be. */
const served = servedBy<ServedHost, PersonGate>();

/** Whether a workspace path is a file that is there (itself, not a link to one) and of a kind this host opens. */
async function isDocument(host: ServedHost, path: string): Promise<boolean> {
  try {
    return (await lstat(host.resolvePath(path))).isFile() && host.typeFor(path) !== undefined;
    // eslint-disable-next-line kuraa/read-not-absent -- 404
  } catch {
    return false;
  }
}

function requireRunning(host: ServedHost, hint = ''): void {
  if (!host.runner.enabled) throw new HttpError(403, `Running code is turned off on this host.${hint}`);
}

const workspaceRoutes: Route[] = [
  served(WORKSPACE.info, async ({ host }) => ({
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
    // How it behaves (0878): its parameters, which the page branches on.
    parameters: host.parameters(),
  })),

  // Rename the workspace for everyone (0061): a commit, synced to every device.
  served(WORKSPACE.rename, async ({ host, body: read }) => {
    const b = await read(body({ name: opaque, by: opaque }));
    return { name: await host.rename(b.name, personOf(b.by) ?? undefined) };
  }),

  // How the page's start went (0981), said in the log beside the host's own.
  served(WORKSPACE.started, async ({ host, body: read }) => {
    const b = await read(body({ origin: z.number(), marks: z.record(z.string().max(24), z.number()) }));
    host.log(pageStartLine(b.marks, b.origin));
    host.options.pageStarted?.();
    return { ok: true as const };
  }),

  // Components: which engines and formats are on. Set by the host's flags; the app only shows them.
  served(WORKSPACE.components, async ({ host }) => host.components()),

  served(WORKSPACE.room, async ({ host, query }) => {
    // A new document with no file yet (draft=1, 0097): opened empty, its file made when there is first something
    // in it; only where a file could be made by this person (a name that travels, a folder they may change).
    const asked = query(z.object({ path: given('path'), draft: z.string().optional() }));
    const draft = asked.draft === '1';
    if (draft) {
      const path = host.relPath(asked.path);
      checkPortable(path);
      if (host.peers && !(await exists(host.resolvePath(path))) && !(await host.peers.access(path)).canWrite) throw new NotAllowed(`You may not make ${path}`);
    }
    const rec = await host.room(asked.path, { draft });
    return host.describe(rec);
  }),

  served(HISTORY.version, async ({ host, body: read }) => {
    // A message, if one is said; a document's own version, if a path is (null, as the page says none).
    const { message, path } = await read(body({
      message: z.string().trim().min(1).optional().catch(undefined),
      path: z.string().min(1).nullish().catch(undefined),
    }));
    if (path) {
      const rec = await host.room(path);
      return { commit: await host.commitRoom(rec, message) };
    }
    await host.serial((turn) => host.commitAll(turn, message));
    return { commit: await host.git.head() };
  }),

  // Files deleted outside the app, many at once, held until the person says whether they go for everyone (0821).
  served(WORKSPACE.held, async ({ host }) => ({ held: host.heldDeletions() })),
  served(WORKSPACE.answerHeld, async ({ host, body: read }) => {
    const { answer } = await read(body({ answer: z.enum(['delete', 'restore']) }));
    return { done: await host.answerHeldDeletions(answer) };
  }),

  // Many files deleted on other devices, put away here (0822): told once, then seen.
  served(WORKSPACE.deletedElsewhere, async ({ host }) => ({ notices: host.deletedElsewhere.notices() })),
  // Put back for everyone, by whoever could have deleted them (0824).
  // This device's history as last checked, and what could not be mended (0826).
  served(WORKSPACE.historyCheck, async ({ host }) => ({ checked: await host.historyChecked() })),
  served(WORKSPACE.putBack, async ({ host, body: read }) => {
    const { id } = await read(body({ id: z.string().regex(/^[0-9a-f]{16}$/) }));
    return { back: await host.putBackDeletedElsewhere(id) };
  }),
  served(WORKSPACE.seen, async ({ host, body: read }) => {
    const { id } = await read(body({ id: z.string().regex(/^[0-9a-f]{16}$/) }));
    host.deletedElsewhere.dismiss(id);
    return { ok: true };
  }),

  served(WORKSPACE.sync, async ({ host }) => {
    const result = await host.syncNow();
    return withStatus(result.ok ? 200 : 409, result);
  }),
];

// Running chunks (see runner.ts): progress and outputs reach clients as room
// messages. Packages for an engine (R): declared per workspace, stored once per host.
const runRoutes: Route[] = [
  served(RUNS.packages, async ({ host, query }) => {
    requireRunning(host);
    return { packages: await host.runner.listPackages(query(z.object({ engine: given('engine') })).engine) };
  }),

  ...(['install', 'remove'] as const).map((op) => served(RUNS[op], async ({ host, body: read }) => {
    requireRunning(host);
    // Packages by `refs` (or `names`, as older clients say), each a name or reference under 200 characters; others passed over.
    const ref = z.string().min(1).max(199);
    const b = await read(body({ engine: given('engine'), refs: z.array(z.unknown()).optional().catch(undefined), names: opaque, by: opaque }));
    const engine = b.engine;
    const names = checked(passOver(ref), b.refs ?? b.names);
    const user = personOf(b.by);
    const result = op === 'install' ? await host.runner.installPackages(engine, names, user) : await host.runner.removePackages(engine, names, user);
    return withStatus(result.ok ? 200 : 422, result);
  })),

  served(RUNS.list, async ({ host, query }) => {
    const path = host.relPath(query(PathIn).path);
    // With the runs this host asked other devices for (0368): the page's to stop, though it was loaded since.
    return { runs: await host.runsOf(path), pending: await host.pendingOf(path), session: host.runner.session(path), asked: host.askedOf(path) };
  }),

  served(RUNS.run, { body: { max: PART_BODY } }, async ({ host, body: read }) => {
    const b = await read(body({ path: given('path'), engine: opaque, chunk: opaque, code: z.string().catch(''), header: z.string().catch('r'), by: opaque }));
    const path = host.relPath(b.path);
    // Only for a document that is there (0136): every path code is run for gets a session of its own,
    // a process with the memory a session may use, so a name alone must not start one.
    if (!(await isDocument(host, path))) throw new HttpError(404, `There is no document ${path} to run code for.`);
    const language = String(b.engine ?? '');
    const engine = host.runner.enabled ? host.runner.engineFor(language) : undefined;
    const { environment } = await host.runner.describe();
    const chunk = checked(RunChunkIn, b.chunk);
    const by = personOf(b.by, 'Anonymous')!;
    // Saving battery (0389): a device of the workspace that offers to run it asked first; where none does, run here.
    if (engine && environment?.available && host.budget.budget().battery === 'save' && host.peers) {
      const there = await host.runElsewhere({ path, language, code: b.code, chunk, color: by.color }, { name: by.name, color: by.color });
      if ('record' in there) return withStatus(202, there.record);
    }
    if (engine && environment?.available) return withStatus(202, host.runner.run(path, { engine, code: b.code, header: b.header, chunk, by }));
    // Not here: a device of the workspace that offers to run it, asked (0368). Its run comes back as that device's.
    const there = await host.runElsewhere({ path, language, code: b.code, chunk, color: by.color }, { name: by.name, color: by.color });
    if ('record' in there) return withStatus(202, there.record);
    // Nowhere: why not here, and why not there (or who could, once online).
    const here = !host.runner.enabled ? 'Running code is off on this host.' : !engine ? `Nothing on this host runs ${language} chunks.` : environment?.message ?? 'No environment to run code in.';
    throw new HttpError(host.runner.enabled && engine ? 503 : 403, [here, there.why].filter(Boolean).join(' '));
  }),

  ...(['interrupt', 'restart', 'clear'] as const).map((op) => served(RUNS[op], async ({ host, body: read }) => {
    // Clearing outputs runs nothing: those another device published can be cleared on a device that runs no code. And
    // an interrupt reaches the devices this one asked to run code for the document (0368), code running here or not.
    if (op === 'restart') requireRunning(host, ' Whoever runs the host can turn it on.');
    const b = await read(body({ path: given('path'), chunk: ChunkRefIn }));
    const path = host.relPath(b.path);
    if (op === 'interrupt') {
      if (host.runner.enabled) host.runner.interrupt(path);
      host.peers?.stopElsewhere(path);
    } else if (op === 'restart') await host.runner.restart(path);
    else await host.clearRuns(path, b.chunk);
    return { ok: true };
  })),
];

const fileRoutes: Route[] = [
  served(FILES.tree, async ({ host }) => {
    const branch = (await host.branchName()) ?? 'HEAD';
    // With the files of the spaces this device holds (plain git is kept off them: spaces.ts).
    // Asked while it is still starting to sync (an early answer, its hub handing it on as it opens): only what is not
    // in a space, as who may read those is the workspace's policy's to say, not yet read. The page asks again once
    // the workspace has opened (its change feed's first word), and has them then, marked.
    const early = host.syncNotYet;
    const paths = (await host.listFiles()).filter((p) => !early || host.spaces.spaceOf(p) === null);
    // Documents are shown by their title: null if one has none, absent for files that are not documents.
    const files = await host.treeEntries(paths, branch);
    // Companions (0082) and a document's own files (0109) say which document they are kept beside, when it is there:
    // the list shows them with it, not on their own; when it is not (deleted, or moved where it could not be followed),
    // the list shows them on their own, saying whose they were (0800).
    const listed = new Set(paths);
    for (const f of files) {
      const doc = host.belongsTo(f.path);
      if (doc && listed.has(doc)) f.of = doc;
      else if (doc) f.besideGone = doc;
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
    return { files, folders: marks.folders, orders };
  }),

  // A document's header fields set (0096: a corkboard's synopsis, an outline's
  // status), open or not; committed, credited to whoever asked.
  served(FILES.header, { body: { max: PART_BODY } }, async ({ host, body: read }) => {
    const fieldsAre = { error: 'fields: the header fields to set' };
    const b = await read(body({
      path: given('path'),
      fields: z.record(z.string(), z.unknown(), fieldsAre).refine((f) => Object.keys(f).length > 0, fieldsAre),
      by: opaque,
    }));
    const path = host.relPath(b.path);
    const fields = b.fields;
    if (!(await exists(host.resolvePath(path)))) throw new HttpError(404, 'No such file');
    if (host.peers && !(await host.peers.access(path)).canWrite) throw new NotAllowed(`You may not change ${path}`);
    // Committed with the header changes asked for while it waited its turn (0540): boxes ticked one after another.
    const commit = await host.setHeaderCommitted(path, fields, personOf(b.by));
    return { path, commit };
  }),

  // A file's fields wherever it keeps them (0766): its header's, its own properties (an Office file's), or beside it
  // (`report.pdf.files/fields.yml`); as YAML, for Document settings to show and change.
  served(FILES.fields, async ({ host, query }) => readFileFields(host, host.relPath(query(PathIn).path))),
  // A file's fields set, every one it had replaced (`text`: YAML, null for none), where it keeps them (not a header's);
  // committed, credited to whoever asked.
  served(FILES.setFields, { body: { max: PART_BODY } }, async ({ host, body: read }) => {
    const b = await read(body({ path: given('path'), text: z.string().nullable(), by: opaque }));
    const path = host.relPath(b.path);
    return { path, changed: await writeFileFields(host, path, b.text, personOf(b.by)) };
  }),

  // A folder's order (0093): the names of its files and folders, in the order
  // people arranged them; none, the folder's own order file removed.
  served(FILES.order, async ({ host, body: read }) => {
    const namesAre = { error: 'names: the names of the folder’s files and folders' };
    const b = await read(body({
      // The top level, unless a folder is named.
      folder: z.string().catch('').transform((f) => f.replace(/\/+$/, '')),
      names: z.array(z.string(namesAre).regex(/^[^/]+$/, namesAre), namesAre),
    }));
    const folder = b.folder ? host.relPath(b.folder) : '';
    if (folder && !(await exists(host.resolvePath(folder)))) throw new HttpError(404, 'No such folder');
    // Only what is there, each once.
    const names = [...new Set(b.names)].filter((n) => n !== ORDER_FILE && lexists(host.resolvePath(folder ? `${folder}/${n}` : n, { link: 'self' })));
    const commit = await writeOrders(host, new Map([[folder, names]]), `Order ${folder ? `${folder}/` : 'the top level'}`, { check: true });
    return { folder, names, commit };
  }),

  served(FILES.text, async ({ host, res, q, query }) => {
    const path = host.relPath(query(PathIn).path);
    // A read that may find nothing (a workspace's bibliography, not made yet): `if-any=1` has none answered as nothing
    // there (204), not as a failure, which a page's console shows as an error each time it reads.
    const none = (): typeof SENT => {
      if (q.get('if-any') !== '1') throw new HttpError(404, 'No such file');
      send204(res);
      return SENT;
    };
    // Opened refusing a link, then read from what was opened: a link put anywhere in its path since it was checked is
    // not followed (0037, 0792 F6).
    let fh;
    try {
      fh = await host.openPath(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (code === 'ELOOP') throw new HttpError(403, `${path} is a link to somewhere else. Kuraa does not follow links.`);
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
    return SENT;
  }),

  served(FILES.create, { body: { max: MAX_BODY } }, async ({ host, body: read }) => {
    const b = await read(body({ path: given('path'), content: z.string().catch(''), private: z.boolean().optional().catch(undefined), by: opaque }));
    const path = host.relPath(b.path);
    checkPortable(path);
    const abs = host.resolvePath(path);
    if (await exists(abs)) throw new HttpError(409, 'File exists');
    // Not this person's to make (1000 R1): refused as they ask, as the gate would refuse its commit.
    if (host.peers && !(await host.peers.mayChangeHere(path))) throw new NotAllowed(`You may not make ${path}`);
    const content = b.content;
    // Credited to whoever made it (0902), as every change made in the app is.
    const by = creditFor(personOf(b.by));
    // Private (0687): into a space of its own that its maker alone reads, made first, so nothing of it, not even its
    // name, is on the workspace's own branch. Else made in a folder fewer read: into their space, never onto the
    // workspace's own branch (0069). A workspace no one else shares is private as it is.
    const peers = host.peers;
    const space = peers ? (b.private ? await allowed(() => peers.privateSpace()) : await peers.spaceForNew(path)) : null;
    const commit = await host.serial(async (turn) => {
      await host.requireWritable();
      // Written whole and committed, or not left there (0136).
      return host.makeFiles(turn, [{ path, abs, data: content }], () => (space ? host.commitIntoSpace(turn, space, [path], `Create ${path}`, by) : host.commitPaths(turn, [path], `Create ${path}`, by)));
    });
    // At the top of an arranged folder, and kept there (0306).
    await host.placeNew([path]);
    return withStatus(201, { path, commit });
  }),

  // A folder. git keeps no empty folders, so it gets a .gitkeep (which clients
  // hide) and is committed, so collaborators and other clones have it too.
  served(FILES.folder, async ({ host, body: read }) => {
    const asked = await read(PathIn.extend({ by: opaque }));
    const path = host.relPath(asked.path).replace(/\/+$/, '');
    const by = creditFor(personOf(asked.by));
    if (!path) throw new HttpError(400, 'Missing path');
    checkPortable(path);
    const abs = host.resolvePath(path);
    if (await exists(abs)) throw new HttpError(409, 'A file or folder with that name exists');
    // Not this person's to make (1000 R1): what is committed, its .gitkeep, judged as the gate will.
    if (host.peers && !(await host.peers.mayChangeHere(`${path}/.gitkeep`))) throw new NotAllowed(`You may not make ${path}`);
    const space = host.peers ? await host.peers.spaceForNew(`${path}/.gitkeep`) : null;
    const commit = await host.serial(async (turn) => {
      await host.requireWritable();
      if (lexists(abs)) throw new HttpError(409, 'A file or folder with that name exists');
      const keep = `${path}/.gitkeep`;
      // Made and committed, or not left there (0136).
      return host.makeFiles(turn, [{ path: keep, abs: join(abs, '.gitkeep'), data: '' }], () => (space ? host.commitIntoSpace(turn, space, [keep], `Create folder ${path}`, by) : host.commitPaths(turn, [keep], `Create folder ${path}`, by)));
    });
    await host.placeNew([path]);
    return withStatus(201, { path, commit });
  }),

  // Rename or move a file or folder; for a document, optionally give it a new
  // title too (with `to` the same as `from`, only that).
  served(FILES.move, async ({ host, body: read }) => {
    const b = await read(body({
      from: given('from'),
      to: given('to'),
      // On one line, its spaces one each.
      title: z.string().transform((t) => t.replace(/\s+/g, ' ').trim()).optional().catch(undefined),
      by: opaque,
    }));
    const from = host.relPath(b.from, { link: 'self' });
    const to = host.relPath(b.to);
    // As the file tree renames, so a feature's part (0465): file-moves.ts. Credited to whoever moved it (0902), not to
    // git's author for this device alone.
    const { commit, left } = await renameFile(host, from, to, { ...(b.title !== undefined ? { title: b.title } : {}), by: creditFor(personOf(b.by)) });
    return { from, to, commit, ...(left.length ? { left } : {}) };
  }),

  served(FILES.delete, async ({ host, query }) => {
    const asked = query(PathIn.extend({ unwritten: z.literal('1').optional().catch(undefined), by: z.string().optional().catch(undefined), email: z.string().optional().catch(undefined) }));
    const path = host.relPath(asked.path, { link: 'self' });
    // Credited to whoever deleted it (0902), from the query, as a delete has no body.
    const by = creditFor(asked.by ? personOf({ name: asked.by, email: asked.email }) : null);
    // Only where nothing is written in it (0682: a document New file made, left empty): kept, said so, where something
    // is, or it cannot be told; nothing done where it was never made.
    if (asked.unwritten) {
      const abs = host.resolvePath(path, { link: 'self' });
      // Never made (a draft, its room open still): nothing to delete.
      if (!lexists(abs)) return { path, commit: null, undo: null, kept: false };
      const type = host.typeFor(path);
      // eslint-disable-next-line kuraa/read-not-absent -- delete of an empty doc refused (kept)
      const text = (await host.liveTextOf(path).catch(() => undefined)) ?? (await readFile(abs, 'utf8').catch(() => null));
      if (text === null) return { path, commit: null, undo: null, kept: true };
      if (!type || !nothingWritten(type, text, (await host.features.draftText(path)) ?? '')) return { path, commit: null, undo: null, kept: true };
      const { commit, undo } = await deleteFile(host, path, { message: `Delete ${path} (nothing written in it)`, by });
      return { path, commit, undo };
    }
    // As the file tree deletes, so a feature's part (0465): file-moves.ts.
    const { commit, undo } = await deleteFile(host, path, { by });
    return { path, commit, undo };
  }),

  // A delete undone (0397): what it took away put back where it was, from where the host held it, and committed; in
  // its folder's order where it stood. Refused where it is no longer held (410), or something is there again (409).
  // Text added at a document's end (0391: a `kuraa://add` link, a capture from another app): a paragraph of its own,
  // through its room where it is open; made where it is not there yet. Committed as the person's.
  served(FILES.append, { body: { max: PART_BODY } }, async ({ host, body: read }) => {
    const b = await read(body({ path: given('path'), text: z.string().min(1).max(1_000_000), by: opaque }));
    const path = host.relPath(b.path);
    checkPortable(path);
    // Only to a document of a type this host reads as text: never into a PDF's or an image's bytes.
    if (!host.typeFor(path)) throw new HttpError(415, `${path} is not a document text can be added to`);
    const changed = await host.editFile(path, (text) => appended(text, b.text), { message: `Add to ${path}`, by: personOf(b.by) });
    return { path, changed };
  }),
  served(FILES.restore, async ({ host, body: read }) => {
    const { undo, by } = await read(body({ undo: z.string().regex(HELD_ID), by: opaque }));
    const held = await host.deleted.held(undo);
    if (!held) throw new HttpError(410, 'That delete can no longer be undone');
    if (host.peers) {
      for (const p of held.paths) if (!(await host.peers.access(p)).canWrite) throw new NotAllowed(`You may not make ${p}`);
    }
    const commit = await host.serial(async (turn) => {
      await host.requireWritable();
      const clashes = await host.deleted.clashes(undo);
      if (clashes.length) throw new HttpError(409, `${clashes[0]} is there again`);
      // Each file into the history it was in: a space's never onto the workspace's own branch (0613 H1).
      return commitRestored(turn, host, undo, held, creditFor(personOf(by)));
    });
    const place = held.place;
    if (place) await followOrders(host, (orders) => ordersAfterRestore(orders, place.folder, place.name, place.after), `Order after restoring ${held.path}`);
    return { path: held.path, paths: held.paths, commit };
  }),
];

/** Text at the end of a document's, a paragraph of its own (a blank line before it, one newline after). */
export function appended(text: string | null, added: string): string {
  const body = added.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  if (!text?.trim()) return `${body}\n`;
  return `${text.replace(/\n*$/, '')}\n\n${body}\n`;
}

const historyRoutes: Route[] = [
  served(HISTORY.commits, async ({ host, query }) => {
    const path = host.relPath(query(PathIn).path);
    // --follow crosses renames, so each entry also gives the path the file had in that commit
    // (from --name-only, which git prints after the formatted header).
    // A space's file, from its space's history (0066).
    const ref = host.refFor(path);
    // The file of this name alone (0136): `a*.md` is not every file beginning with a.
    const MAX = 200;
    const log = await host.git.fileLog(ref, path, { max: MAX });
    const info = (c: Commit, at: string): CommitInfo => {
      const { subject, body } = subjectAndBody(c.message);
      const coAuthors = [...body.matchAll(/^Co-authored-by:\s*(.+?)\s*<([^>]*)>\s*$/gim)].map((m) => ({ name: m[1]!, email: m[2]! }));
      // Saves the host made on its own, merges it made, or commits made otherwise (named versions, outside).
      const kind = c.author.email === MERGE_AUTHOR.email ? 'merge' : /^Kuraa-Kind:\s*autosave\s*$/im.test(body) ? 'autosave' : 'commit';
      return { hash: c.oid, author: c.author.name, email: c.author.email, date: isoTime(c.author), subject, coAuthors, path: at, kind, ...(kind === 'autosave' ? { parts: partsSaid(subject) } : {}) };
    };
    const commits = log.map((c) => info(c, c.path));
    // Named versions made after the autosave took every edit (0922): empty commits, which the file's log leaves out,
    // found by the document they name (under each name it has had), each above the commit it was made on, else by date.
    const names = new Set([path, ...log.map((c) => c.path)]);
    const listed = new Set(commits.map((c) => c.hash));
    const oldest = log.length >= MAX ? commits[commits.length - 1]!.date : null;
    const trailer = new RegExp(`^${VERSION_OF_TRAILER}: (.*)$`, 'm');
    for (const c of (await host.git.log({ from: [ref], grep: `^${VERSION_OF_TRAILER}: ` })).reverse()) {
      const of = trailer.exec(c.message)?.[1]?.trim();
      const date = isoTime(c.author);
      if (listed.has(c.oid) || !of || !names.has(of) || (oldest && date < oldest)) continue;
      const parent = commits.findIndex((x) => x.hash === c.parents[0]);
      const at = parent >= 0 ? parent : commits.findIndex((x) => x.date <= date);
      commits.splice(at < 0 ? commits.length : at, 0, info(c, of));
      listed.add(c.oid);
    }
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
    return { commits };
  }),

  served(HISTORY.textAt, async ({ host, res, query, params }) => {
    const path = host.relPath(query(PathIn).path);
    const text = await host.textAt(params.commit, path);
    if (text === null) throw new HttpError(404, 'Not found at that commit');
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(text);
    return SENT;
  }),
];

const backupsOf = (host: ServedHost) => {
  if (!host.backups) throw new HttpError(403, 'Personal backups are set up on your own computer, or by your device on a server');
  return host.backups;
};
const backupsInfo = async (host: ServedHost): Promise<Backups> => {
  const b = host.backups;
  if (!b) return { canManage: false, kinds: [], backups: [] };
  const kinds = (await b.kinds()).map(({ key, kind }) => ({ key, label: kind.label, description: kind.description ?? '', placeholder: kind.placeholder ?? '', help: kind.help ?? '', ...(kind.credential ? { credential: true } : {}) }));
  // Added and removed only where your settings are kept: elsewhere (pnpm dev, a computer with no identity yet) shown.
  return { canManage: b.kept(), kinds, backups: await b.list() };
};
const backupRoutes: Route[] = [
  served(BACKUPS.list, async ({ host }) => backupsInfo(host)),
  served(BACKUPS.add, async ({ host, body: read }) => {
    const backups = backupsOf(host);
    const { kind, target } = await read(body({ target: given('target'), kind: z.string().optional() }));
    const k = kind ?? (await backups.kinds())[0]?.key;
    if (!k) throw new HttpError(409, 'No personal backup component is on. Turn one on in Settings › Components.');
    try {
      await backups.add(k, target);
    } catch (e) {
      throw new HttpError(400, (e as Error).message, e);
    }
    return withStatus(201, await backupsInfo(host));
  }),
  // `?repository=1`: the repository Kuraa made for it deleted on its site first (0544); where it could not be, 409 and why.
  served(BACKUPS.remove, async ({ host, params, q }) => {
    const backups = backupsOf(host);
    try {
      await backups.remove(params.name, { repository: q.get('repository') === '1' });
    } catch (e) {
      throw new HttpError(e instanceof RepositoryNotDeleted ? 409 : 404, (e as Error).message, e);
    }
    return backupsInfo(host);
  }),
];

/**
 * Done, or refused by the workspace's policy (403: a NotAllowed, this person is not an admin) or as asked (400). By the
 * error's class, not its words (1000 K7): a refusal reworded stays one.
 */
async function allowed<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(e instanceof NotAllowed ? 403 : 400, (e as Error).message, e);
  }
}

// The workspace's devices, as the app shows them: who this device is, and which are
// paired and connected. Where invites are on (canInvite: every hub's workspace, 0047), people using
// the app make and revoke invite links, remove devices and rename this one: every
// member has the same say (0038).
const peerRoutes: Route[] = [
  served(PEERS.status, async ({ host }) => {
    const canInvite = !!host.options.invites;
    if (!host.peers) return { enabled: false as const, canInvite };
    const status = await host.peers.status();
    // Your settings' own held back too (0745): they are this computer's, said in each workspace's settings.
    const settings = (host.options.settingsHeld?.() ?? []).map((h) => ({ ...h, settings: true as const }));
    return { enabled: true as const, canInvite, ...status, writesHeld: [...status.writesHeld, ...settings] };
  }),

  served(PEERS.links, async ({ host }) => {
    if (!host.options.invites) throw new HttpError(403, 'Making invitations from the app is turned off on this host');
    return { links: host.peers ? await host.peers.links() : [] };
  }),

  served(PEERS.createLink, async ({ host, req, body: read }) => {
    const lasts = { error: 'A link lasts some hours (up to a year), or has no expiry (null)' };
    const b = await read(body({
      hours: z.union([z.null(), z.coerce.number(lasts).gt(0, lasts).lte(24 * 366, lasts)], lasts),
      once: z.boolean().catch(false),
      // As a member, unless it says admin (0066); or a server (0099: the owner's, for one).
      role: z.enum(['admin', 'server', 'member']).catch('member'),
      // Whether whoever joins may change the workspace, or only read it (0508); may, unless it says not.
      changes: z.boolean().catch(true),
      // Invited back in the place of someone here who lost their identity (0738): their identity's id.
      place: hexKey.optional(),
      // A claim of ownership made in its owner's place, handed back to their new identity as they join (0862).
      owner: z.boolean().catch(false),
    }));
    const { hours, role } = b;
    const peers = await host.peersForInvites();
    // Named before it is shared: whoever joins gets the name (0061).
    await host.ensureName();
    // A claim handed back (0862) by the owner's identity's word, given now (0979): approved on the page of the server
    // keeping it, where one does (the request's grant).
    const link = await allowed(() => peers.inviteLink({ hours, once: b.once, role, changes: b.changes, ...(b.place ? { place: b.place } : {}), ...(b.owner ? { owner: true } : {}) }, req.headers));
    // Whether it goes through a server of the workspace (0850): it names one that takes TCP, so the dialog offers it first.
    const throughServer = !!(await import('./peers/invite.js')).decodeLink(link).hints?.tcp.length;
    return withStatus(201, { link, throughServer, ...(await peers.links()).at(-1)! });
  }),

  served(PEERS.revokeLink, async ({ host, params }) => {
    const peers = await host.peersForInvites();
    await peers.revokeLink(params.id);
    return { ok: true };
  }),

  // Removing a device: permanent, passed on to every device; it keeps its copy.
  // `secret` (0433), for one's own device whose key is revoked: false, no secret made anew, so it may come back by signing
  // in again on it; true (as before), made anew here and in every other workspace it is in. Another's: always made anew.
  // `closeLinks` (0676): every invite link still open closed too, not only the one it joined by.
  served(PEERS.removeDevice, async ({ host, body: read, params }) => {
    const peers = await host.peersForInvites();
    const { secret, closeLinks } = await read(body({ secret: z.boolean().optional(), closeLinks: z.boolean().optional() }));
    let revoked: boolean;
    let key: string | null;
    try {
      ({ revoked, key } = await peers.removeDevice(params.key, { secret: secret !== false, closeLinks: closeLinks === true }));
    } catch (e) {
      // Another copy on this computer (0138): said as it is.
      if (e instanceof HttpError) throw e;
      throw new HttpError(e instanceof NotAllowed ? 403 : 404, (e as Error).message, e);
    }
    // One's own key revoked: said in your other workspaces too (each revocation carrying their secret anew, 0916), and
    // what your devices share sealed with a key it does not have (0454).
    if (revoked && key) {
      await personChanged(host);
      if (secret !== false) await settingsKeyAnew(host, [key]);
    }
    // One's own computer: its key revoked too, where this computer keeps one's identity (0068).
    return { ok: true, revoked };
  }),

  // Claim ownership (0753): a fork of this copy, you its owner; reclaiming where you say you are the owner, the places
  // offered back unless `offer` is false.
  served(PEERS.claim, async ({ host }) => {
    const peers = host.peers;
    if (!peers) throw new HttpError(409, 'Turn syncing on to claim ownership of this workspace');
    return allowed(() => peers.claimPlan());
  }),
  served(PEERS.fork, async ({ host, req }) => {
    const body = await readBody(req);
    await allowed(() => host.fork({ reclaims: body.reclaims === true, offer: body.offer !== false }));
    return { ok: true };
  }),

  // A server taken out (0099): the owner's; it keeps its copy. Invited back by a new link, unless ?for-good=1 (its key
  // lost or stolen), after which that key never comes in again.
  served(PEERS.removeServer, async ({ host, params, q }) => {
    const peers = await host.peersForInvites();
    await allowed(() => peers.removeServer(params.key, { forGood: q.get('for-good') === '1' }));
    return peers.people();
  }),

  // The workspace's people (0066): an admin makes someone an admin or a member, or takes them out (with their devices).
  served(PEERS.setRole, async ({ host, body: read, params }) => {
    const peers = await host.peersForInvites();
    const { role } = await read(body({ role: z.enum(['admin', 'member'], { error: 'A person is an admin or a member' }) }));
    await allowed(() => peers.setRole(params.id, role));
    return peers.people();
  }),
  // Who can change the workspace as a whole (0508): everyone in it, or the people chosen; and whether one person may.
  served(PEERS.changers, async ({ host, body: read }) => {
    const peers = await host.peersForInvites();
    const { to } = await read(body({ to: z.enum(['everyone', 'chosen'], { error: 'Everyone, or the people chosen' }) }));
    await allowed(() => peers.setChangers(to));
    return peers.people();
  }),
  served(PEERS.changes, async ({ host, body: read, params }) => {
    const peers = await host.peersForInvites();
    const { may } = await read(body({ may: z.boolean({ error: 'Whether they may change it' }) }));
    await allowed(() => peers.setChanges(params.id, may));
    return peers.people();
  }),
  // The owner gives their role to someone in the workspace (0070), staying an admin: their identity's own act (0979),
  // asked with them there, or approved on the page of the server keeping it (the request's grant).
  served(PEERS.owner, async ({ host, req, params }) => {
    const peers = await host.peersForInvites();
    await allowed(() => peers.makeOwner(params.id, req.headers));
    return peers.people();
  }),
  // Someone who lost their identity recognised in a new one already in (0686): the new one takes their place.
  served(PEERS.continues, async ({ host, body: read, params }) => {
    const peers = await host.peersForInvites();
    const { lost } = await read(body({ lost: z.string().regex(/^[0-9a-f]{64}$/, { error: 'Whom they take the place of' }) }));
    const { spacesLeft } = await allowed(() => peers.recognise(lost, params.id));
    return { ...(await peers.people()), spacesLeft };
  }),
  // What People proposes (0702, H5): spaces carried over to someone's new identity, places given back, as you chose.
  served(PEERS.proposals, async ({ host }) => {
    const peers = await host.peersForInvites();
    await allowed(() => peers.acceptProposals());
    return peers.people();
  }),
  // `closeLinks` (0676): every invite link still open closed too, not only those they joined by.
  served(PEERS.removePerson, async ({ host, body: read, params }) => {
    const peers = await host.peersForInvites();
    const { closeLinks } = await read(body({ closeLinks: z.boolean().optional() }));
    // A workspace the server keeping your identity gives you to keep (0698): not left from here while it keeps it.
    if ((await peers.node.me())?.id === params.id) {
      const by = await host.person.keptBy?.(peers.node.ws.id);
      if (by) throw new HttpError(409, `${by} gave you this workspace and has your identity key. Ask whoever runs it to take you out.`);
    }
    await allowed(() => peers.removePerson(params.id, { closeLinks: closeLinks === true }));
    return peers.people();
  }),

  // Who may change what (0066): a file's access; rules and groups.
  served(ACCESS.file, async ({ host, query }) => {
    const { path } = query(PathIn);
    return host.peers ? await host.peers.access(path) : { canWrite: true, rule: null, admin: false, you: null, readers: null, notKept: [] };
  }),
  // Whether this person may make a file in a folder ('' the top), by the rules that hold there (0508): ＋ offered or not.
  served(ACCESS.mayMake, async ({ host, q }) => {
    const folder = (q.get('folder') ?? '').replace(/^\/+|\/+$/g, '');
    return { may: host.peers ? await host.peers.mayMake(folder) : true };
  }),
  // A file's or folder's permissions (0069): who may change it, who reads it (a folder's: what is made in it).
  served(ACCESS.permissions, async ({ host, query }) => {
    const peers = host.peers;
    if (!peers) throw new HttpError(400, 'Permissions are for a workspace shared with other devices');
    const raw = query(RulePathIn).path;
    const path = raw === '' || raw === '/' ? '' : raw.endsWith('/') ? `${host.relPath(raw.slice(0, -1))}/` : host.relPath(raw);
    return peers.permissions(path);
  }),
  served(ACCESS.setPermissions, async ({ host, body: read }) => {
    const peers = host.peers;
    if (!peers) throw new HttpError(400, 'Permissions are for a workspace shared with other devices');
    // Who may change it and who reads it: each a list, null for everyone, or left as it is if not said.
    const list = whom('Name people, groups or admins').nullable().optional();
    const b = await read(body({ path: rulePath, write: list, read: list }));
    const raw = b.path;
    const path = raw === '' || raw === '/' ? '' : raw.endsWith('/') ? `${host.relPath(raw.slice(0, -1))}/` : host.relPath(raw);
    const change = { write: b.write, read: b.read };
    await allowed(() => peers.setPermissions(path, change));
    return peers.permissions(path);
  }),
  // Who reads a file (0066): everyone in the workspace (null), or an audience; it moves to that audience's space.
  served(ACCESS.audience, async ({ host, body: read }) => {
    const peers = host.peers;
    if (!peers) throw new HttpError(400, 'Who reads what is for a workspace shared with other devices');
    const b = await read(body({ path: given('path'), audience: whom('An audience is a list of people, groups or admins, or null for everyone').nullable() }));
    const path = host.relPath(b.path);
    const audience = b.audience;
    await allowed(() => peers.setAudience(path, audience));
    return peers.access(path);
  }),
  // A reader's yes to whom a file's audience now names (0073, step 2b), where someone who did not read it added them.
  served(ACCESS.agree, async ({ host, body: read }) => {
    const peers = host.peers;
    if (!peers) throw new HttpError(400, 'Who reads what is for a workspace shared with other devices');
    const path = host.relPath((await read(body({ path: given('path') }))).path);
    await allowed(() => peers.agreeToReaders(path));
    return peers.access(path);
  }),
  // A reader's no to whom a file's audience proposes (0073, step 5): the audience agreed to said again.
  served(ACCESS.decline, async ({ host, body: read }) => {
    const peers = host.peers;
    if (!peers) throw new HttpError(400, 'Who reads what is for a workspace shared with other devices');
    const path = host.relPath((await read(body({ path: given('path') }))).path);
    await allowed(() => peers.declineReaders(path));
    return peers.access(path);
  }),
  // Whether the owner reads everything, as a sealed workspace's rule (0073, step 5): the owner's word.
  served(ACCESS.ownerReads, async ({ host, body: read }) => {
    const peers = host.peers;
    if (!peers) throw new HttpError(400, 'Only a workspace shared with other devices is sealed');
    const { on } = await read(body({ on: z.boolean() }));
    await allowed(() => peers.ownerReads(on));
    return { ownerReads: on };
  }),
  // Seal… (0914): a workspace founded unsealed by its owner's choice, sealed by their word, for good.
  served(ACCESS.seal, async ({ host }) => {
    const peers = host.peers;
    if (!peers) throw new HttpError(400, 'Only a workspace shared with other devices is sealed');
    await allowed(() => peers.sealOnRefs());
    return { sealed: true as const };
  }),
  // The workspace switched to sealed refs (0868, *Tried first* 6): the owner's word, once.
  served(ACCESS.sealedRefs, async ({ host }) => {
    const peers = host.peers;
    if (!peers) throw new HttpError(400, 'Only a workspace shared with other devices is sealed');
    await allowed(() => peers.switchSealedRefs());
    return { sealedRefs: true as const };
  }),
  // A file's pages published (0268): listed; published (or one updated, `update`, to the file as it is now); unpublished.
  served(ACCESS.publications, async ({ host, query }) => {
    const peers = host.peers;
    if (!peers) throw new HttpError(400, 'Pages are published from a workspace shared through a server');
    return peers.publications(host.relPath(query(PathIn).path));
  }),
  served(ACCESS.publish, async ({ host, body: read }) => {
    const peers = host.peers;
    if (!peers) throw new HttpError(400, 'Pages are published from a workspace shared through a server');
    const b = await read(body({ path: given('path'), update: z.string().regex(/^[0-9a-f]{32}$/, { error: 'Not a page published' }).optional() }));
    const path = host.relPath(b.path);
    return allowed(() => peers.publish(path, b.update));
  }),
  served(ACCESS.unpublish, async ({ host, query }) => {
    const peers = host.peers;
    if (!peers) throw new HttpError(400, 'Pages are published from a workspace shared through a server');
    const { path, id } = query(z.object({ path: z.string({ error: 'Say which file' }), id: z.string().regex(/^[0-9a-f]{32}$/, { error: 'Not a page published' }) }));
    return allowed(() => peers.unpublish(host.relPath(path), id));
  }),
  // What the workspace is made of, counted (0744): its owner's and admins', who can do something about what it shows;
  // anyone's where it has no policy yet (everyone has the same say) or does not sync.
  served(ACCESS.health, async ({ host }) => {
    const peers = host.peers;
    const people = peers ? await peers.people() : null;
    if (people?.founded && !people.admin) throw new HttpError(403, 'A workspace’s health is for its owner and admins');
    const id = peers?.node.identity;
    return workspaceHealth({
      dir: host.dir,
      repo: host.git,
      peers: peers && id ? { workspace: peers.node.ws.id, records: () => id.records(), settled: () => id.settled(), wholeCopies: () => peers.node.wholeCopies(), fromServers: (since) => id.changesFromServers(since), sealedRefused: () => peers.node.sealedRefused(), reread: () => rereadNamed(id), apart: () => peers.apart() } : null,
      facts: host.device.pastVersions,
      fetched: host.pastVersions.fetched,
    });
  }),
  served(ACCESS.rules, async ({ host }) => (host.peers ? await host.peers.rules() : { admin: false, rules: [], groups: [], permissions: [], clashes: [] })),
  // A clash's losing change made again, on purpose, after both (0078): an admin's (as the change needs).
  served(ACCESS.redo, async ({ host, params }) => {
    const peers = await host.peersForInvites();
    await allowed(() => peers.redo(params.op));
    return peers.rules();
  }),
  // A change that had no effect, no longer said in Health on this device (0937): its line dismissed, nothing else.
  served(ACCESS.dismissClash, async ({ host, params }) => {
    const peers = await host.peersForInvites();
    await peers.dismissClash(params.op);
    return peers.rules();
  }),
  served(ACCESS.setRule, async ({ host, body: read }) => {
    const peers = await host.peersForInvites();
    const rule = 'A rule has a path and whom it names';
    const { path, by } = await read(body({ path: z.string({ error: rule }), by: whom(rule) }));
    await allowed(() => peers.setRule(path, by));
    return peers.rules();
  }),
  served(ACCESS.group, async ({ host, body: read, params }) => {
    const peers = await host.peersForInvites();
    // An admin or a member of the group; anything else, out of it.
    const { who, role } = await read(body({ who: given('who'), role: z.enum(['admin', 'member']).nullable().catch(null) }));
    await allowed(() => peers.setGroupRole(params.group, who, role));
    return peers.rules();
  }),

  served(PEERS.rename, async ({ host, body: read }) => {
    const peers = await host.peersForInvites();
    const { name } = await read(body({ name: given('name') }));
    try {
      // The device's, in every workspace, where a hub keeps its name (0332); this one's took it with the others.
      if (host.options.renameDevice) await host.options.renameDevice(name);
      else await peers.rename(name);
    } catch (e) {
      throw new HttpError(400, (e as Error).message, e);
    }
    return { name: peers.node.name };
  }),
];

// Features (0082): how each stands for the workspace, turning one on or off for it (and its settings), and its own routes.
/** A feature's id (FEATURE_ID: 'annotations', or 'acme.wordcloud' from elsewhere, 0196) in a path. */
const FEATURE_IN_PATH = `(${FEATURE_ID_PATTERN})`;
const FEATURE_ROUTE = new RegExp(`^/api/features/${FEATURE_IN_PATH}/(.+)$`);
const featureRoutes: Route[] = [
  served(FEATURES.list, async ({ host }) => ({ features: await host.features.status(), missing: host.features.missing() })),
  // What the workspace chose for its slots (0417 §7: by slot, a feature's id), and choosing one, or (null) Kuraa's own.
  served(FEATURES.slots, async ({ host }) => ({ slots: host.features.slotChoices() })),
  served(FEATURES.setSlot, async ({ host, body: read }) => {
    const b = await read(body({
      slot: z.string({ error: 'The slot (slot) is its name' }),
      feature: z.string({ error: 'The feature (feature) is its id, or null for Kuraa’s own' }).nullable(),
      by: opaque,
    }));
    return { slots: await host.features.setSlot(b.slot, b.feature, personOf(b.by)) };
  }),
  // The themes the host's owner added (0196, step 4), for everyone using it to choose from: data only, checked.
  served(THEMES.list, async ({ host }) => ({ themes: (host.options.themes ?? []).map(({ id, theme }) => ({ id, theme })) })),
  // The styles the host's owner added (0212, step 4): CSS, full access, shown only to those who choose one.
  served(STYLES.list, async ({ host }) => ({ styles: (host.options.styles ?? []).map(({ id, label, description }) => ({ id, label, ...(description ? { description } : {}) })) })),
  served(STYLES.css, async ({ host, res, params }) => {
    const style = host.options.styles?.find((s) => s.id === params.id);
    if (!style) throw new HttpError(404, 'No such style');
    res.writeHead(200, { 'content-type': 'text/css; charset=utf-8', 'cache-control': 'no-cache' });
    res.end(style.css);
    return SENT;
  }),
  // A font one of them brings (0212, step 3), by its place in the theme's fontFiles: read and checked as the host started.
  served(THEMES.font, async ({ host, res, params }) => {
    const theme = host.options.themes?.find((t) => t.id === params.id);
    const bytes = theme?.fontBytes?.[Number(params.n)];
    if (!bytes) throw new HttpError(404, 'No such font');
    res.writeHead(200, { 'content-type': fontType(theme!.theme.fontFiles?.[Number(params.n)]?.file ?? ''), 'content-length': bytes.byteLength, 'cache-control': 'no-cache' });
    res.end(bytes);
    return SENT;
  }),
  // The language packs (0269): Kuraa's own English and those the host's owner added, for each person to choose among.
  // Listed by language; each pack had by itself, as only the chosen language's are needed.
  served(LANGUAGES.list, async ({ host }) => ({
    languages: (host.options.languages ?? []).map(({ id, pack }) => ({ id, locale: pack.locale, label: pack.label, ...(pack.description ? { description: pack.description } : {}) })),
  })),
  served(LANGUAGES.pack, async ({ host, params }) => {
    const found = host.options.languages?.find((l) => l.id === params.id && l.pack.locale === params.locale);
    if (!found) throw new HttpError(404, 'No such language pack');
    return found.pack;
  }),
  // Components' client halves (0196, step 6): where the page loads each from (this origin, under /components/).
  served(FEATURES.clients, async ({ host }) => ({ clients: (host.options.clients ?? []).map((c) => ({ id: c.id, url: clientUrl(c), requires: c.requires ?? {}, ...(c.uses ? { uses: c.uses } : {}), features: c.features ?? [c.id] })) })),
  // Everyone's own files beside a document by a companion suffix, with their text: as they are, or at a commit (a past version).
  served(FEATURES.companions, async ({ host, query: read }) => {
    const asked = read(z.object({
      path: given('path'),
      suffix: given('suffix'),
      // A past version, if one is asked for.
      commit: z.preprocess((c) => c || undefined, z.string().regex(/^[0-9a-f]{4,40}$/, { error: 'Not a commit' }).optional()),
    }));
    const doc = host.relPath(asked.path);
    const { suffix, commit } = asked;
    if (!host.features.suffixes().includes(suffix)) throw new HttpError(400, 'Not a companion suffix');
    const folder = `${doc}${suffix}`;
    const out: CompanionFile[] = [];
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
        // eslint-disable-next-line kuraa/read-not-absent -- only shown
        const text = await readFile(host.resolvePath(p), 'utf8').catch(() => null);
        if (text !== null) out.push({ person: ownerOf(p)!, path: p, text });
      }
    }
    return { companions: out };
  }),
  served(FEATURES.set, { body: { max: PART_BODY } }, async ({ host, body: read, params }) => {
    const b = await read(body({
      on: z.boolean({ error: '“on” is true or false' }).optional(),
      settings: z.record(z.string(), z.unknown(), { error: 'Settings are an object' }).optional(),
      by: opaque,
    }));
    const status = await host.features.setWorkspace(params.id, { on: b.on, settings: b.settings as Record<string, never> | undefined }, personOf(b.by));
    // Rooms open now keep its state from here on, before anyone is told it is on.
    await host.seedOpenRooms();
    return status;
  }),
  ...(['GET', 'POST', 'PATCH', 'DELETE'] as const).map((method) => route(method, FEATURE_ROUTE, { body: { max: MAX_BODY } }, async ({ host, req, res, q, params }) => {
    // A person part's first (0298): the person's, whether or not the workspace has the feature on.
    const found = personRoute(host, params[0]!, method, params[1]!) ?? (await host.features.findRoute(params[0]!, method, params[1]!));
    // Served as its definition says (0417 §8), failing in the one shape.
    return serveTyped({ route: found.route, params: found.params, req, res, query: q, sendFile: sendFeatureFile, log: (m) => host.log(`${params[0]}: ${m}`), maxBody: bodyLimit(req) });
  })),
];

// Shown types' services (0219: office documents, edited by LibreOffice here): their own routes, JSON or bytes.
const FORMAT_ROUTE = new RegExp(`^/api/formats/${FEATURE_IN_PATH}/(.+)$`);
const formatRoutes: Route[] = (['GET', 'POST'] as const).map((method) => route(method, FORMAT_ROUTE, { body: { max: PART_BODY } }, async ({ host, req, res, q, params }) => {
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

/** What an open path of a host's is given: the request, and what it serves files from. */
export interface HostAsked extends OpenAsked {
  /** The page's files, where the host serves the page (a host on its own: under a hub, the hub does). */
  page?: StaticFiles | undefined;
  clients?: readonly ComponentClient[] | undefined;
  /** Its downloads; none where the host is not open yet (a hub holding a request for it: hub-pass.ts). */
  downloads?: Downloads | undefined;
}

/**
 * What a workspace's host answers without its access code (0792 A5), and why; everything else (its API, git, and any
 * other path) asks it, before any route is chosen. Under a hub, the hub hands these on as it hands on the rest.
 */
export const HOST_OPEN: readonly OpenPath<HostAsked>[] = [
  preflight(),
  {
    why: 'The page’s own files (the app’s code, the same for everyone, nothing of anyone’s), where the host serves the page: loaded before the page has the code',
    is: (method, path, { page }) => READS.has(method) && pageFile(page?.root, path),
    serve: ({ page, req, res }) => void (page ?? NO_PAGE).serve(req, res),
  },
  {
    why: 'Components’ client halves (0196, step 6): their code as published, loaded by the page as modules, which send no code',
    is: (method, path) => READS.has(method) && COMPONENT_FILE.test(path),
    serve: async ({ clients, req, res }) => void ((await serveComponentFile(clients, req, res)) || notFound(res)),
  },
  {
    why: 'A download’s files pages load (0475): a block renderer’s library as published, fetched at the person’s asking, loaded as a module or script, which sends no code',
    is: (method, path) => READS.has(method) && DOWNLOAD_FILE.test(path),
    serve: async ({ downloads, req, res }) => void ((downloads && (await downloads.serve(req, res))) || notFound(res)),
  },
];

/** No page's files: what a host says where it serves none (one under a hub, whose page the hub serves). */
const NO_PAGE = new StaticFiles(undefined);

export function createRequestHandler(host: ServedHost) {
  const page = new StaticFiles(host.options.staticDir);
  const log = (m: string) => host.log(m);
  // What failed outside a table's routes answered as theirs (1000 K7): its status by its class, a 500 logged and said plainly.
  return (req: IncomingMessage, res: ServerResponse): Promise<boolean> => handle(req, res).catch((err: Error) => {
    sendError(res, err, log);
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
    // What needs no access code (HOST_OPEN), answered by what it names; then the code, of everything else.
    const asked: HostAsked = { req, res, page, clients: host.options.clients, downloads: host.downloads };
    const open = openPathOf(HOST_OPEN, req.method ?? 'GET', path, asked);
    if (open) {
      await open.serve(asked);
      return true;
    }
    if (!sameToken(tokenOf(req, { git: isGit }), host.token)) {
      if (isGit) res.setHeader('www-authenticate', 'Basic realm="kuraa"');
      send(res, 401, { error: 'Unauthorized' });
      return true;
    }

    // A host is not a hub (hub.ts): asked for a hub's API, it says so rather than serving the page.
    if (path === '/hub' || path.startsWith('/hub/')) {
      send(res, 404, { error: 'This is a host of one workspace, not a hub' });
      return true;
    }
    // Anything else, with the code: the page, as it answers a path that names none of its files (index.html).
    if (!isApi && !isGit) return page.serve(req, res);

    if (isGit) {
      await gitBackend(host, req, res, url).catch((err: unknown) => sendError(res, err, log));
      return true;
    }
    // A request a second or more in the answering: said, as the queue says what held it (serial.ts).
    return dispatch(ROUTES, { host, req, res, url, q: url.searchParams }, { log, check: personGate, none: `No route: ${req.method} ${path}`, slow: true });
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
async function pushHooks(host: ServedHost): Promise<string> {
  const dir = join(await host.git.gitDir(), 'kuraa', 'hooks');
  await mkdir(dir, { recursive: true });
  await writeAtomic(join(dir, 'pre-receive'), PRE_RECEIVE, { mode: 0o755 });
  return dir;
}

/** How long a git request may go with nothing passing either way, and how long at all (a first clone of a large workspace over a slow line). */
const GIT_HTTP_QUIET_MS = 5 * 60_000;
const GIT_HTTP_MOST_MS = 2 * 60 * 60_000;

/** The repository over git's smart HTTP protocol, through `git http-backend`. */
async function gitBackend(host: ServedHost, req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  // Served by the git program alone (0248, 0285): a host with libgit2 alone (a phone, a computer with no git program, or
  // its owner's setting) serves no git to git, and says so (git shows the status: 501).
  if (!hasGitProgram(host.git)) throw new HttpError(501, 'This host serves no git to git: it has no git program (Kuraa 0285). Clone the workspace from a computer that has one.');
  // A server of a sealed workspace holds none of its history in the clear (0757): nothing of it to serve.
  const node = host.peers?.node;
  if (node?.withholdsBranches(node.myKey)) throw new HttpError(403, 'This server carries the workspace sealed, and holds none of its history in the clear (Kuraa 0757). Clone it from a member’s computer.');
  const pathInfo = '/.git' + url.pathname.replace(/^\/git/, '');
  if (url.pathname.endsWith('/git-receive-pack') || url.searchParams.get('service') === 'git-receive-pack') {
    // A push updates the working tree, which must be clean: commit open rooms first.
    await host.serial((turn) => host.commitAll(turn));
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
      // What git said logged, not sent (1000 K7): it names the host's paths.
      if (!headerDone) {
        host.log(`git http-backend failed (${why}): ${stderr}`);
        send(res, 500, { error: 'git http-backend failed: the host’s log says what.' });
      }
      else res.end();
      resolveDone();
    };
    // Not started at all (no git to run): said, as any failure of it.
    child.on('error', (e) => done(e.message));
    child.on('close', (code, signal) => done(String(signal ?? code)));
  });
  if (url.pathname.endsWith('/git-receive-pack')) {
    // The working tree moved: bring open rooms up to date.
    await host.serial((turn) => host.checkAll(turn));
    // Every page reads the list again (0204): a host that does not watch its files heard of it nowhere else.
    host.filesChanged(null);
    // And the branch: the other devices and the online copies hear of what was pushed now, not at the next save (0136).
    host.refsChanged();
  }
}

/** A commit message's subject (its first paragraph, on one line, as git's %s) and the rest (as %b). */
function subjectAndBody(message: string): { subject: string; body: string } {
  const text = message.replace(/^\n+/, '');
  const at = text.search(/\n\s*\n/);
  const head = at < 0 ? text : text.slice(0, at);
  return { subject: head.trim().replace(/\s*\n\s*/g, ' '), body: at < 0 ? '' : text.slice(at).replace(/^\s*\n/, '') };
}
