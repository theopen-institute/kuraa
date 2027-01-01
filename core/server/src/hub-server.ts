// A server's part of the hub it runs in (0311; the hub's until then): its own routes (the workspaces it holds and
// how each stands, its status and metrics, its key given up), its start (putting right what a stop left, then opening
// its workspaces a few at a time: 0099, the hub's until 0633), its git's settings in each workspace, and, once a
// minute, letting go of the copies of workspaces it is out of. The hub keeps what any hub does (opening a workspace,
// joining one by a link, letting one go) and gives this what it needs of it (ServerHub).
import { existsSync } from 'node:fs';
import { lstat, mkdir, readdir, readFile, rename, rm, statfs } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { basename, join, resolve } from 'node:path';
import { JOINING_MARK, SENT, dispatch, gitInUse, keptFolderOf, readWorkspaceName, repositoryAt, runProgram, serve, sharedWorkspace, sweepKept, workspaceIdAt, joinedByLink, writeAtomic, type Asked, type HubEntry, type RouteIn, type ServerHub, type ServerRole } from '@kuraa-writer/host';
import { SERVER_OWN, type HeldWorkspace, type HeldWorkspaceStatus, type KeyRetired } from '@kuraa-writer/core-routes';
import pLimit from 'p-limit';

export interface ServerPartOptions {
  /**
   * How long it keeps its copy of a workspace whose owner took it out, in ms (0121; a week by default): a taking
   * out can still stop counting (a clash settled otherwise once more is known), and work that reached only the
   * server is not lost at once. A server whose key the owner blocked keeps nothing.
   */
  keepRemovedMs?: number;
  /**
   * Whose settings' store a workspace (its own id) is, by their name, where it is one, carried sealed (0830); else null.
   * Listed as theirs (1150); taken out, its copy goes as soon as it hears, as its person's devices hold it whole (0963);
   * and `letGoOf` told.
   */
  settingsOf?: (workspace: string) => string | null;
  /** A settings' store taken out of, its copy let go of (0963): no longer kept as its person's. */
  letGoOf?: (workspace: string) => Promise<void>;
  /** Told as the people of a workspace here may have changed (ServerRole.peopleChanged). */
  peopleChanged?: () => void;
}

/** Where its start moves a folder it cannot tell for a workspace of its own (0832), beside its workspaces. */
const SET_ASIDE = '.set-aside';
/** Its record of the workspaces its owners took it out of (0121), beside its workspaces: `{ [id]: { at, added } }`. */
const REMOVALS = '.kuraa-server-removed.json';

/** When it found its owner had taken it out of a workspace, and when that one was put on its list (an id given again is another). */
type Removal = { at: string; added: string };

/** A server's part, for the hub it runs in (HubOptions.server). */
export class ServerPart implements ServerRole {
  /** When this server started (ms since 1970). */
  readonly started = Date.now();

  private hub!: ServerHub;

  constructor(private readonly o: ServerPartOptions = {}) {}

  attach(hub: ServerHub): void {
    this.hub = hub;
  }

  private sweepTimer: NodeJS.Timeout | undefined;

  async start(): Promise<void> {
    await this.readRemovals();
    // A join cut short (stopped, or the computer off) left a folder the list does not name; and git, stopped
    // mid-write, its locks. Taken up or taken away; let go of (no other process holds this folder: index.ts holds a
    // lock on it).
    await this.recover();
    // It answers at once (`server list` says which are opening), so `server join` does not wait on every workspace to
    // open first; and opens them a few at a time: every one at once (each its git, its policy, its connections) is a
    // storm each time it restarts to update.
    void this.openInTurn(this.hub.entries(), 3);
    // Taken out of a workspace, or blocked, it lets its copy go (0112), as it holds every space; invited back, it
    // copies the workspace afresh in any case (join). Looked at once a minute.
    this.sweepTimer = setInterval(() => void this.sweep().catch((e: Error) => this.hub.log(`could not let go of a workspace taken out: ${e.message}`)), 60_000);
    this.sweepTimer.unref();
  }

  stop(): void {
    clearInterval(this.sweepTimer);
  }

  peopleChanged(): void {
    this.o.peopleChanged?.();
  }

  /**
   * Its git's housekeeping (0099): in the fetch that calls for it, not in the background beside every other
   * workspace's at once; one thread, and a bounded window, so a few at once do not run a small computer out of memory.
   */
  async prepare(dir: string): Promise<void> {
    for (const [k, v] of [['gc.autoDetach', 'false'], ['pack.threads', '1'], ['pack.windowMemory', '100m']]) await repositoryAt(dir).setSetting(k!, v!).catch(() => undefined);
  }

  /** Open workspaces, `at` at a time (0099); each listed as opening until it has. */
  private async openInTurn(list: HubEntry[], at: number): Promise<void> {
    // Said as it starts and once all are open (or could not be): one workspace slow to open is then not a server that
    // seems stuck, and one that could not is plain without a `server list`.
    if (list.length) this.hub.log(`opening ${list.length} workspace${list.length === 1 ? '' : 's'}, ${Math.min(at, list.length)} at a time…`);
    const began = Date.now();
    // Each listed as opening from now: waiting its turn, until its own opening is done (which takes its place).
    const done = new Map<string, () => void>();
    for (const e of list) this.hub.waiting(e.id, new Promise<void>((r) => done.set(e.id, r)));
    let next = 0;
    const worker = async () => {
      while (next < list.length) {
        const e = list[next++]!;
        await this.hub.open(e).catch(() => undefined);
        done.get(e.id)?.();
      }
    };
    await Promise.all(Array.from({ length: Math.min(at, list.length) }, worker));
    if (!list.length || this.hub.closing()) return;
    const failed = list.filter((e) => this.hub.error(e.id) !== undefined).length;
    const took = `${Math.round((Date.now() - began) / 100) / 10} s`;
    this.hub.log(failed ? `${list.length - failed} of ${list.length} workspaces open (${took}); ${failed} could not open, as said above` : list.length === 1 ? `1 workspace open (${took})` : `all ${list.length} workspaces open (${took})`);
  }

  /**
   * Its folder after a stop at any moment (0099, 0832). A folder the list does not name is taken up where it is a
   * workspace joined (its link noted, which a join does last, its workspace and secret set: branch or none, as a sealed
   * copy has none), taken away only where a join under way marked it (`.joining-<id>`: a join cut short), and set aside
   * otherwise, never removed on a guess. So a list lost (a copy of the data folder that left out the names beginning
   * with a dot) is made again, not taken for an empty one and every copy with it. And in every workspace, git's locks a
   * stop mid-write left (no other process holds them: the server holds its folder alone), which would otherwise stop it
   * opening, or merging.
   */
  private async recover(): Promise<void> {
    const root = this.hub.root();
    const listed = new Set(this.hub.entries().map((e) => resolve(e.dir)));
    // The workspaces its list holds (0783): a folder of one of them is not taken up beside it.
    let held: Set<string> | null = null;
    const heldIds = async () => (held ??= new Set((await Promise.all(this.hub.entries().map((e) => this.hub.ownId(e)))).filter((x): x is string => !!x)));
    // eslint-disable-next-line kuraa/read-not-absent -- nothing taken up or removed
    const names = await readdir(root).catch(() => [] as string[]);
    const marks = names.filter((n) => n.startsWith(JOINING_MARK));
    const joining = new Set(marks.map((n) => n.slice(JOINING_MARK.length)));
    for (const name of names) {
      const dir = join(root, name);
      // eslint-disable-next-line kuraa/read-not-absent -- left where it is
      if (name.startsWith('.') || resolve(dir) === resolve(this.kept()) || listed.has(resolve(dir)) || !(await lstat(dir).catch(() => null))?.isDirectory()) continue;
      await this.clearLocks(dir);
      if (joining.has(name)) {
        await rm(dir, { recursive: true, force: true }).catch((e: Error) => this.hub.log(`[${name}] could not remove what a join cut short left: ${e.message}`));
        this.hub.log(`[${name}] a join cut short: taken away`);
        continue;
      }
      const workspace = await workspaceIdAt(repositoryAt(dir));
      if (workspace && (await heldIds()).has(workspace)) {
        await this.setAside(dir, name, 'a copy of a workspace held here already, not on the list');
        continue;
      }
      if (workspace && (await joinedByLink(repositoryAt(dir)).catch(() => false)) && /^[a-z0-9-]+$/.test(name) && (await sharedWorkspace(dir).catch(() => false))) {
        await this.hub.add({ id: name, name: (await readWorkspaceName(dir)) ?? 'Shared workspace', dir, added: new Date().toISOString() });
        this.hub.log(`[${name}] a workspace joined, not on the list: taken up`);
        (await heldIds()).add(workspace);
        continue;
      }
      await this.setAside(dir, name, 'not on the list, and not a workspace joined');
    }
    // Each join under way is over now: its folder listed, taken away, or never made.
    for (const m of marks) await rm(join(root, m), { force: true }).catch(() => undefined);
    for (const e of this.hub.entries()) await this.clearLocks(e.dir);
  }

  /** The workspaces its owners took it out of (0121), by id: its own record, kept across its restarts. */
  private removals = new Map<string, Removal>();

  private async readRemovals(): Promise<void> {
    // eslint-disable-next-line kuraa/read-not-absent -- marked again as the sweep finds each: a removal later, never sooner
    const text = await readFile(join(this.hub.root(), REMOVALS), 'utf8').catch(() => null);
    let read: unknown = null;
    try {
      read = text ? JSON.parse(text) : null;
    } catch (e) {
      this.hub.log(`its record of the workspaces it was taken out of could not be read (${(e as Error).message}): each is marked again as the sweep finds it`);
    }
    this.removals = new Map(Object.entries(read && typeof read === 'object' ? (read as Record<string, Removal>) : {}).filter(([, r]) => typeof r?.at === 'string' && typeof r.added === 'string'));
  }

  private async saveRemovals(): Promise<void> {
    await writeAtomic(join(this.hub.root(), REMOVALS), JSON.stringify(Object.fromEntries(this.removals), null, 2));
  }

  /** When it found its owner had taken it out of this workspace (0121), if it has: of this entry, not one before it by its id. */
  private removedAt(e: HubEntry): string | undefined {
    const r = this.removals.get(e.id);
    return r && r.added === e.added ? r.at : undefined;
  }

  removed(id: string): boolean {
    const e = this.hub?.entries().find((x) => x.id === id);
    return !!e && this.removedAt(e) !== undefined;
  }

  /** A folder its start cannot tell for a workspace of its own, moved aside whole into `.set-aside/` and said, never removed (0832). */
  private async setAside(dir: string, name: string, why: string): Promise<void> {
    const into = join(this.hub.root(), SET_ASIDE);
    const to = join(into, `${name}-${new Date().toISOString().replace(/[:.]/g, '-')}`);
    try {
      await mkdir(into, { recursive: true });
      await rename(dir, to);
      this.hub.log(`[${name}] ${why}: set aside, as it was, in ${to}`);
    } catch (e) {
      this.hub.log(`[${name}] ${why}: left where it is (it could not be set aside: ${(e as Error).message})`);
    }
  }

  /** The folders set aside (0832), said in `server status` for as long as they are there. */
  private async setAsides(): Promise<string[]> {
    const into = join(this.hub.root(), SET_ASIDE);
    // eslint-disable-next-line kuraa/read-not-absent -- only shown
    return (await readdir(into).catch(() => [] as string[])).filter((f) => !f.startsWith('.')).sort().map((f) => join(into, f));
  }

  /** Where the copies it joined again for are kept a while (1065; putAway.ts): beside its list. */
  private kept(): string {
    return keptFolderOf(join(this.hub.root(), '.kuraa-workspaces.json'));
  }

  /** Git's locks in a repository, a stop mid-write left (index, config, HEAD, packed-refs, any ref's): taken away. */
  private async clearLocks(dir: string): Promise<void> {
    const gitDir = join(dir, '.git');
    const gone: string[] = [];
    for (const f of ['index.lock', 'config.lock', 'HEAD.lock', 'ORIG_HEAD.lock', 'packed-refs.lock', 'shallow.lock']) {
      // eslint-disable-next-line kuraa/read-not-absent -- fewer stale locks cleared
      if (existsSync(join(gitDir, f))) gone.push(join(gitDir, f));
    }
    const walk = async (d: string): Promise<void> => {
      // eslint-disable-next-line kuraa/read-not-absent -- fewer stale locks cleared
      for (const x of await readdir(d, { withFileTypes: true }).catch(() => [])) {
        const p = join(d, x.name);
        if (x.isDirectory()) await walk(p);
        else if (x.name.endsWith('.lock')) gone.push(p);
      }
    };
    await walk(join(gitDir, 'refs'));
    for (const f of gone) await rm(f, { force: true }).catch(() => undefined);
    if (gone.length) this.hub.log(`[${basename(dir)}] took away ${gone.length} lock${gone.length === 1 ? '' : 's'} git left when stopped`);
  }

  /** Its own routes (0831 R4: a table, as the host's; R10e: from their definitions, SERVER_OWN), under the server's API, the access code checked. */
  private readonly routes: RouteIn<Asked>[] = [
    serve(SERVER_OWN.held, {}, async () => ({ workspaces: await this.listing() })),
    serve(SERVER_OWN.retireKey, {}, async () => ({ workspaces: await this.retireKey() })),
    serve(SERVER_OWN.status, {}, async () => ({ started: this.started, git: gitInUse(), workspaces: await this.status(), setAside: await this.setAsides() })),
    serve(SERVER_OWN.metrics, {}, async ({ res }) => {
      // Made before anything is sent: one that fails is answered as a failure (dispatch's 500), not an empty 200.
      const text = await this.metrics();
      res.writeHead(200, { 'content-type': 'text/plain; version=0.0.4; charset=utf-8', 'cache-control': 'no-store' });
      res.end(text);
      return SENT;
    }),
  ];

  async api(req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
    if (await dispatch(this.routes, { req, res, url, q: url.searchParams }, { log: (m) => this.hub.log(m) })) return true;
    // Its pairings (0442): offered by words, listed, ended.
    return !!this.more && (await this.more(req, res, url));
  }

  /** More routes of its own, once what answers them has started (0442: its pairings). */
  private more: ServerRole['api'] | null = null;
  use(api: ServerRole['api']): void {
    this.more = api;
  }

  /**
   * The workspaces a server holds, and how each stands: taken in (its own policy
   * names this computer's key as a server), or out (0112): taken out by its
   * owner, or blocked; its copy goes within the minute (sweep).
   */
  private async listing(): Promise<HeldWorkspace[]> {
    const entries = new Map(this.hub.entries().map((e) => [e.id, e]));
    return Promise.all(this.hub.list().map(async (w) => {
      // Its own id, asked for where the list has not read it yet: by it someone's settings are known for theirs.
      const entry = entries.get(w.id);
      const workspace = w.workspace ?? (entry ? await this.hub.ownId(entry).catch(() => null) : null);
      const out = await this.outOf(w.id);
      const settingsOf = workspace ? (this.o.settingsOf?.(workspace) ?? null) : null;
      return { id: w.id, name: w.name, ...(workspace ? { workspace } : {}), ...(settingsOf !== null ? { settingsOf } : {}), path: w.path, in: !out && (await this.isIn(w.id)), ...(out ? { out } : {}), ...(this.hub.opening(w.id) ? { opening: true } : {}), ...(w.error ? { error: w.error } : {}) };
    }));
  }

  /**
   * A server giving up its key (0112): in each workspace it is in, a drop of its
   * own key, told to the members' devices connected. Said for each: whether it
   * was, and how many members' devices were connected to hear it at once (the
   * others hear it from them).
   */
  private async retireKey(): Promise<KeyRetired[]> {
    const out: { id: string; name: string; dropped: boolean; heardBy: number; error?: string }[] = [];
    for (const e of this.hub.entries()) {
      const peers = this.hub.peersOf(e.id);
      if (!peers) {
        out.push({ id: e.id, name: e.name, dropped: false, heardBy: 0, error: 'not open' });
        continue;
      }
      try {
        const key = await peers.node.signingKeyNow();
        const { policy } = await peers.node.policy();
        const mine = key.publicKey.toString('hex');
        // The members' devices connected as it is told, counted before the drop: read just after it (its own key out,
        // its members and links read again), the count was at times none, though the device stayed connected and had
        // heard it, and the second step then refused ('No member was online to hear').
        const heardBy = (await peers.status()).devices.filter((d) => d.online && !d.server).length;
        if (!policy.out.keys.has(mine)) await peers.node.identity.dropKey(mine, await peers.node.cutoffFor(null), key);
        await peers.node.membersChanged();
        out.push({ id: e.id, name: e.name, dropped: true, heardBy });
      } catch (err) {
        out.push({ id: e.id, name: e.name, dropped: false, heardBy: 0, error: (err as Error).message });
      }
    }
    return out;
  }

  /** Its members' devices (not servers, not the server's own others), connected and known, and when work last came in. */
  private async members(id: string): Promise<{ online: number; devices: number; brought: number | null }> {
    const peers = this.hub.peersOf(id);
    const status = peers ? await peers.status().catch(() => null) : null;
    const members = (status?.devices ?? []).filter((d) => !d.server);
    return { online: members.filter((d) => d.online).length, devices: members.length, brought: peers?.lastBrought ?? null };
  }

  /**
   * Each workspace a server holds, with how it stands (0112): its listing, and
   * the members' devices connected of those it knows, when work last came in
   * from one, and how much room its folder takes.
   */
  /** Each workspace it holds: its members, latest work and size (`server status`, and its owner's app: 0638). */
  // Not in, and not out: opening, could not open (why), or open and waiting to be let in (0783), each said as it is.
  async status(): Promise<HeldWorkspaceStatus[]> {
    return Promise.all((await this.listing()).map(async (w) => {
      const m = await this.members(w.id);
      return { id: w.id, name: w.name, ...(w.workspace ? { workspace: w.workspace } : {}), ...(w.settingsOf !== undefined ? { settingsOf: w.settingsOf } : {}), in: w.in, ...(w.out ? { out: w.out } : {}), ...(w.opening ? { opening: true } : {}), ...(w.error ? { error: w.error } : {}), online: m.online, devices: m.devices, lastBrought: m.brought, bytes: await this.sizeOf(w.path) };
    }));
  }

  /**
   * How the server stands, as metrics (0121): since when it runs, the room on
   * its disk, and for each workspace (by its ID, never its name) whether it is
   * in, its members' devices connected and known, and when work last came in.
   * No folder sizes: a monitor asks often, and those are worked out on disk.
   */
  private async metrics(): Promise<string> {
    const listed = await this.listing();
    const free = await statfs(this.hub.root()).then((f) => f.bavail * f.bsize, () => null);
    const lines: string[] = [];
    const metric = (name: string, help: string, type: 'gauge' | 'counter', rows: [string, number][]) => {
      lines.push(`# HELP ${name} ${help}`, `# TYPE ${name} ${type}`);
      for (const [labels, v] of rows) lines.push(`${name}${labels} ${v}`);
    };
    const label = (id: string) => `{workspace="${id.replace(/[\\"\n]/g, '')}"}`;
    const rows = await Promise.all(listed.map(async (w) => ({ w, ...(await this.members(w.id)) })));
    metric('kuraa_server_start_time_seconds', 'When the server started.', 'gauge', [['', Math.floor(this.started / 1000)]]);
    if (free !== null) metric('kuraa_server_disk_free_bytes', 'Bytes free on the disk its workspaces are on.', 'gauge', [['', free]]);
    metric('kuraa_server_workspace_in', 'Whether the server is in the workspace (1), or out of it (0).', 'gauge', rows.map((r) => [label(r.w.id), r.w.in ? 1 : 0]));
    metric('kuraa_server_members_online', 'Members\' devices connected to the server.', 'gauge', rows.map((r) => [label(r.w.id), r.online]));
    metric('kuraa_server_member_devices', 'Members\' devices the server knows.', 'gauge', rows.map((r) => [label(r.w.id), r.devices]));
    metric('kuraa_server_last_brought_time_seconds', 'When work last came in from a member.', 'gauge', rows.filter((r) => r.brought).map((r) => [label(r.w.id), Math.floor(r.brought! / 1000)]));
    return lines.join('\n') + '\n';
  }

  /**
   * How it stands, in a line for its log (said once an hour, so whoever reads the log sees it working, and how): since
   * when it runs, the workspaces it holds and how many it is in, its members' devices connected of those it knows,
   * when work last came in, and the room left on its disk. No folder sizes: those are worked out on the disk.
   */
  async summary(now = Date.now()): Promise<string> {
    const listed = await this.listing();
    const rows = await Promise.all(listed.map((w) => this.members(w.id)));
    const free = await statfs(this.hub.root()).then((f) => f.bavail * f.bsize, () => null);
    const last = Math.max(0, ...rows.map((r) => r.brought ?? 0));
    const online = rows.reduce((n, r) => n + r.online, 0);
    const devices = rows.reduce((n, r) => n + r.devices, 0);
    const parts = [
      `${listed.length} workspace${listed.length === 1 ? '' : 's'}${listed.length ? ` (in ${listed.filter((w) => w.in && !w.out).length}${listed.some((w) => w.error) ? `, ${listed.filter((w) => w.error).length} not open` : ''})` : ''}`,
      `members' devices online ${online} of ${devices}`,
      `work last brought in ${last ? `${ago(now - last)} ago` : 'not since it started'}`,
      ...(free !== null ? [`${free < 1024 ** 3 ? `${Math.round(free / 1024 ** 2)} MB` : `${(free / 1024 ** 3).toFixed(1)} GB`} free on its disk`] : []),
    ];
    return `running for ${ago(now - this.started)}: ${parts.join('; ')}`;
  }

  /**
   * Folders' sizes, worked out two at a time (0121: a status asked of a server with many workspaces is no burst on its
   * disk); the next begun as either finishes (p-limit: by hand, it waited for the last begun).
   */
  private readonly sizing = pLimit(2);
  private sizeOf(dir: string): Promise<number | null> {
    return this.sizing(() => folderBytes(dir));
  }

  /** Whether a workspace's policy names this server as one of its servers. */
  private async isIn(id: string): Promise<boolean> {
    const peers = this.hub.peersOf(id);
    if (!peers) return false;
    const { policy, me } = await peers.node.policy();
    return policy.isServer(me);
  }

  /**
   * How a server is out of a workspace, if it is (0112): its key blocked by the
   * owner, its key given up by itself (0121: server new-key; kept until the
   * operator finishes, so its drop is not lost before a member has it), or
   * taken out by its owner.
   */
  private async outOf(id: string): Promise<'removed' | 'blocked' | 'retired' | null> {
    const peers = this.hub.peersOf(id);
    if (!peers) return null;
    const { policy } = await peers.node.policy();
    if (!policy.founded) return null;
    // By its own key: out, the policy no longer says it is the server's (node.policy's `me`).
    const me = (await peers.node.signingKeyNow()).publicKey.toString('hex');
    if (policy.out.keys.has(me)) {
      const own = (await peers.node.identity.records()).some((r) => r.kind === 'policy' && r.op?.t === 'drop' && r.op.key === me && r.signer === me);
      return own ? 'retired' : 'blocked';
    }
    return !policy.isServer(me) && policy.out.people.has(me) ? 'removed' : null;
  }

  /**
   * A server's copies of workspaces it is out of (0112), let go of: taken out by
   * its owner, or its key blocked. It holds every space; invited back, it copies
   * the workspace afresh (join), so keeping a copy would gain nothing; and its
   * device key there with it (0933), as that device is out.
   */
  async sweep(now = Date.now()): Promise<void> {
    const keep = this.o.keepRemovedMs ?? 7 * 24 * 3600_000;
    let changed = false;
    await this.secondCopies();
    await sweepKept(this.kept(), { now: new Date(now), log: (m) => this.hub.log(m) });
    // Marks of workspaces no longer on its list (let go of, or taken off otherwise) let go of too.
    for (const [id, r] of this.removals) {
      if (!this.hub.entries().some((e) => e.id === id && e.added === r.added)) {
        this.removals.delete(id);
        changed = true;
      }
    }
    for (const e of [...this.hub.entries()]) {
      if (this.hub.opening(e.id)) continue;
      const out = await this.outOf(e.id);
      const removedAt = this.removedAt(e);
      // In again (a taking out that stopped counting), or never out: kept, its mark let go of.
      if (!out || out === 'retired') {
        if (removedAt && !out) {
          this.removals.delete(e.id);
          changed = true;
        }
        continue;
      }
      // Someone's settings, taken out (0963): their devices hold them whole, and they took it out to have it go.
      const settings = out === 'removed' && this.o.settingsOf ? await this.hub.ownId(e).then((w) => (w && this.o.settingsOf!(w) !== null ? w : null)) : null;
      if (out === 'removed' && !removedAt && !settings) {
        this.removals.set(e.id, { at: new Date(now).toISOString(), added: e.added });
        changed = true;
        this.hub.log(`[${e.id}] taken out of ${e.name} by its owner: its copy here goes on ${new Date(now + keep).toISOString().slice(0, 10)}, unless it is in again by then`);
        continue;
      }
      // Blocked: at once. Taken out: once kept long enough, and still out (looked at again just now).
      if (out === 'blocked' || settings || (removedAt && now - Date.parse(removedAt) >= keep)) {
        const workspace = await this.hub.ownId(e);
        await this.hub.remove(e.id);
        await rm(e.dir, { recursive: true, force: true, maxRetries: 5 });
        // Its device key there too (0933): that device is out, refused by every member before its hello; invited back, it
        // joins as a new one.
        if (workspace) await this.hub.forgetDeviceKey(workspace).catch((err: Error) => this.hub.log(`[${e.id}] could not let go of its device key: ${err.message}`));
        if (settings) await this.o.letGoOf?.(settings).catch((err: Error) => this.hub.log(`[${e.id}] could not stop keeping it as someone's settings: ${err.message}`));
        this.hub.log(`[${e.id}] ${out === 'blocked' ? 'its key blocked in' : settings ? 'someone’s settings, taken out of' : 'taken out of'} ${e.name} by its owner: its copy here deleted`);
        if (this.removals.delete(e.id)) changed = true;
      }
    }
    if (changed) await this.saveRemovals();
  }

  /**
   * A second copy of a workspace (0783): one not in it, and not opening, where another copy on the list is in it, let
   * go of, its folder kept thirty days (1089), as the copy a workspace was joined again for is: that the one in it holds
   * all of it is not known. Listed beside it, the two read as one workspace twice, the one not in it waiting on nothing.
   * Never one that could not open (0832): it stays, said with why, for its owner to let go of.
   */
  private async secondCopies(): Promise<void> {
    const listed = await this.listing();
    const ids = new Map(await Promise.all(this.hub.entries().map(async (e) => [e.id, await this.hub.ownId(e)] as const)));
    const inIt = new Set(listed.filter((w) => w.in).map((w) => ids.get(w.id)).filter((x): x is string => !!x));
    for (const w of listed) {
      const workspace = ids.get(w.id);
      if (w.in || w.out || w.opening || w.error || !workspace || !inIt.has(workspace)) continue;
      this.hub.log(`[${w.id}] a second copy of ${w.name}, not in it, beside the one that is: let go of, its folder kept a while`);
      await this.hub.remove(w.id, { putAway: true }).catch((err: Error) => this.hub.log(`[${w.id}] could not put away its folder: ${err.message}`));
    }
  }
}

/** How much room a folder takes on the disk, in bytes (du, found by its whole path: 0968); null if it cannot be said. */
async function folderBytes(dir: string): Promise<number | null> {
  const out = await runProgram('du', ['-sk', dir], { timeout: 30_000 }).then((r) => r.stdout, () => null);
  const kb = out === null ? NaN : Number(out.split(/\s/)[0]);
  return Number.isFinite(kb) ? kb * 1024 : null;
}

/** A length of time, said roughly: `40 min`, `5 h`, `3 days`. */
function ago(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60_000));
  return m < 60 ? `${m} min` : m < 2880 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} days`;
}
