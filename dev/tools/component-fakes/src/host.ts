// A host part's context, faked (0417 §12): a workspace of files in memory, what the part writes and says captured, the
// budget and the clock the test's. Its part is made from it as the host makes one (`feature.workspace(ctx)`), and
// asked by its routes with `callRoute`. What the host checks beyond `may` (which files are a feature's own, who may
// change a file, a room open) is not checked here: a real host, `startTestHost`, does that.
import { documentOf, ownFile, serviceName, SPEND, type Budget, type Contributed, type ContributionPoint, type FeatureSettings, type Json, type Notice, type NotificationGiven, type Person } from '@kuraa-writer/feature-kit';
import { notificationGivenOf } from '@kuraa-writer/feature-kit';
import { hostListed, type DownloadState, type GivenDownload } from '@kuraa-writer/host-kit';
import type { BaseContext, BroughtExportStyle, OtherWorkspaceFiles, OtherWorkspaceStyle, GivenCredential, ConvertedFile, DeviceDataShelf, EditedDocument, FeatureEvents, FeatureHistory, HostFeature, Kept, PersonContext, RenderedPdf, RenderedService, WorkspaceContext, WorkspacePart, PersonPart } from '@kuraa-writer/host-kit';
import { KEPT_NAME } from '@kuraa-writer/host-kit';
import { budgetOf, clockOf, EVERY_MAY, FAKE_ME, listeners, refusal, settingsBySchema } from './base.js';

type DocumentType = NonNullable<ReturnType<WorkspaceContext['typeOf']>>;
type ShownText = NonNullable<Awaited<ReturnType<WorkspaceContext['shownText']>>>;
type ShownType = NonNullable<ReturnType<PersonContext['shownType']>>;

/** What a fake base context is told. */
/** Your settings' store's key, in a fake: the workspace your own styles are from (0471, step 5). */
export const YOURS_KEY = 'f0f0f0f0f0f0f0f0';

export interface FakeBaseOptions {
  /** Its feature's id: `test` where unsaid. */
  id?: string;
  /** What its manifest's `may` says: every entry where unsaid. A member needing one not here throws, as the host's does. */
  may?: readonly string[];
  budget?: Budget;
  /** The services its manifest names, by name (null: none here now); asking for one not here throws. */
  services?: { [name: string]: object | null };
  /** What it keeps, by name, as text. */
  kept?: { [name: string]: string };
  /** The feature it is for: its credentials' names and hosts are read from it. */
  feature?: HostFeature;
  /** Its credentials as the person entered them, by name (none where unsaid). */
  credentials?: { [name: string]: GivenCredential | null };
  /**
   * The kinds of notice its manifest declares (`notices.kinds`, by id): given, a notice or a notification of another
   * kind is refused, as the host refuses it. Unsaid, any kind is taken.
   */
  noticeKinds?: readonly string[];
  /** The hosts its manifest declares (`hosts`), beside its credentials'. */
  hosts?: readonly string[];
  /** The network, as the test answers it: each request `fetch` lets through (none given: refused, as offline). */
  network?(url: URL, init?: RequestInit): Response | Promise<Response>;
  /**
   * How each of its downloads stands, by id (0427 §5, `download(id)`): absent where unsaid. A fetch makes one ready
   * and is recorded, nothing fetched; one `unavailable` is refused, saying why.
   */
  downloads?: { [id: string]: Partial<DownloadState> };
}

/** What a test reads of, and does to, a fake base context. */
export interface FakeBase {
  /** What it logged. */
  readonly logs: string[];
  /** The notices it gave the person. */
  readonly notices: Notice[];
  /**
   * The notifications it has raised and not withdrawn (1113), as it gave them, in the order raised: one raised again
   * with a key takes the earlier one's place, where it was; a passing one is here until withdrawn too, so that a test
   * may read it.
   */
  readonly raised: NotificationGiven[];
  /** What it told its page halves, and the path each was about (null: every page). */
  readonly told: { message: Json; path: string | null }[];
  /** What it keeps, by name, as text. */
  readonly keptFiles: Map<string, string>;
  /** The requests `fetch` let through to the test's network, in order. */
  readonly fetched: { url: string; init?: RequestInit }[];
  /** A button of a notification it raised pressed (1113), by the key it was raised with and the button's id: the part told, as `onAction` listens. */
  pressAction(key: string, action: string): Promise<void>;
  /** A credential entered, changed or (null) removed, as the person does in Settings: the part told. */
  setCredential(name: string, value: GivenCredential | null): void;
  /** The budget changed: the part told. */
  setBudget(budget: Budget): void;
  /** The device said its memory is short. */
  memoryLow(level: 'low' | 'critical'): void;
  /** The clock moved on: each round whose time comes run, in order, each awaited. */
  advance(ms: number): Promise<void>;
  /** Every clock struck now. */
  tick(): Promise<void>;
  /** The part closed as the host closes one: its rounds stopped, its `close` awaited, its queues closed. */
  close(part?: WorkspacePart | PersonPart | void): Promise<void>;
  /** The downloads it fetched (`download(id).fetch()`), by id, in order (0427 §5). */
  readonly fetchedDownloads: string[];
  /** A download's state changed, as the computer's would (fetched from Settings, removed). */
  setDownload(id: string, state: Partial<DownloadState>): void;
}

/** The base context and what the test does to it (shared by the workspace's fake and the person's). */
function fakeBase(o: FakeBaseOptions) {
  const id = o.id ?? 'test';
  const may = o.may ?? EVERY_MAY;
  const logs: string[] = [];
  const b = budgetOf(o.budget ?? SPEND);
  const clock = clockOf(b.budget, (m) => logs.push(m));
  const memory = listeners<['low' | 'critical']>();
  const keptFiles = new Map(Object.entries(o.kept ?? {}));
  const kept = (name: string): Kept => keptIn(keptFiles, name);
  const downloads = fakeDownloads(id, o.feature, o.downloads);
  const check = (entry: string, doing: string) => {
    if (!may.includes(entry)) throw refusal(id, entry, doing);
  };
  // Its credentials and the network (0417's credentials step), checked as the host checks them.
  const declared = new Set((o.feature?.credentials ?? []).map((c) => c.name));
  const credentials = new Map(Object.entries(o.credentials ?? {}));
  const credentialsTold = listeners<[]>();
  const hosts = [...(o.hosts ?? []), ...(o.feature?.credentials ?? []).flatMap((c) => c.hosts ?? [])];
  const fetched: { url: string; init?: RequestInit }[] = [];
  const answers = new Set<(key: string, action: string) => void | Promise<void>>();
  /** As the host refuses a kind the manifest does not declare, where the test says which it does. */
  const declaredKind = (kind: unknown) => {
    if (o.noticeKinds && !(typeof kind === 'string' && o.noticeKinds.includes(kind))) throw new Error(`The feature ${id} says a notice of a kind its manifest does not declare ("${String(kind)}"): "notices": { "kinds": [{ "id": "${String(kind)}", "label": "…" }] }`);
  };
  const fake = {
    logs,
    fetched,
    setCredential(name: string, value: GivenCredential | null) {
      credentials.set(name, value);
      credentialsTold.tell();
    },
    notices: [] as Notice[],
    raised: [] as NotificationGiven[],
    async pressAction(key: string, action: string) {
      if (!fake.raised.find((n) => n.key === key)?.actions?.some((a) => a.id === action)) throw new Error(`${id} has raised no notification "${key}" with a button "${action}"`);
      for (const answer of [...answers]) await answer(key, action);
    },
    told: [] as { message: Json; path: string | null }[],
    keptFiles,
    setBudget: b.setBudget,
    memoryLow: (level: 'low' | 'critical') => memory.tell(level),
    advance: clock.advance,
    tick: clock.tick,
    async close(part?: WorkspacePart | PersonPart | void) {
      clock.close();
      await part?.close?.();
    },
    fetchedDownloads: downloads.fetched,
    setDownload: downloads.set,
  };
  const base: BaseContext = {
    id,
    log: (m) => void logs.push(m),
    cacheDir: () => `/tmp/kuraa-fake-cache/${id}`,
    kept,
    budget: b.budget,
    onBudget: b.onBudget,
    onMemoryLow: memory.add,
    notice: (n) => {
      check('notify', 'tells the person something');
      declaredKind((n as { kind?: unknown } | null)?.kind);
      fake.notices.push(n);
    },
    notifications: {
      raise: (given) => {
        check('notify', 'raises a notification');
        declaredKind((given as { kind?: unknown } | null)?.kind);
        // As the host reads it: what is no notification is not kept.
        const n = notificationGivenOf(given);
        if (!n) return void logs.push(`${id} raised what is no notification (a key, a kind, a title, and for an event when it happened)`);
        const at = fake.raised.findIndex((x) => x.key === n.key);
        if (at < 0) fake.raised.push(n);
        else fake.raised[at] = n;
      },
      withdraw: (key) => {
        const at = fake.raised.findIndex((x) => x.key === key);
        if (at >= 0) fake.raised.splice(at, 1);
      },
      onAction: (fn) => {
        check('notify', 'listens for its notifications’ buttons');
        answers.add(fn);
        return () => void answers.delete(fn);
      },
    },
    tell: (message) => void fake.told.push({ message, path: null }),
    // By its point's token (0468: `kuraa.runs`) or by name (`runs`, before it); the fake's own given under either.
    service: (<T extends object>(asked: string | { readonly id: string }): T | null => {
      const named = serviceName(asked);
      const short = named.startsWith('kuraa.') ? named.slice('kuraa.'.length) : named;
      const name = o.services && !(named in o.services) && short in o.services ? short : named;
      if (!o.services || !(name in o.services)) throw new Error(`The feature ${id} uses the service ${name} without its manifest saying so`);
      return (o.services[name] ?? null) as T | null;
    }) as BaseContext['service'],
    every: clock.every,
    serial: clock.serial,
    credential: async (name) => {
      if (o.feature && !declared.has(name)) throw new Error(`The feature ${id} asks for a credential "${name}" it does not declare (credentials: [{ name: "${name}", … }]).`);
      return credentials.get(name) ?? null;
    },
    onCredentialsChange: credentialsTold.add,
    download: downloads.download,
    fetch: async (input, init) => {
      check('network', 'reaches the network');
      const url = new URL(String(input));
      const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
      if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) throw new Error(`The feature ${id} reaches ${url.protocol}//${url.host}: only https is reached (http only on this computer).`);
      if (!hostListed(url.host, hosts)) throw new Error(`The feature ${id} reaches ${url.host}, which its manifest does not declare ("hosts": ["${url.host}"]).`);
      if (!o.network) throw new Error(`${url.host} could not be reached: the test gives no network`);
      fetched.push({ url: url.toString(), ...(init ? { init } : {}) });
      return o.network(url, init);
    },
  };
  return { base, fake, check, id };
}

/** What a fake workspace context is told, beside the base's. */
export interface FakeHostOptions extends FakeBaseOptions {
  /** The feature it is for: its id, companions and room's file are read from it. */
  feature?: HostFeature;
  /** The workspace's files, as text. */
  files?: { [path: string]: string };
  /** Files that are bytes, not text (a font, a Word document): `readBytes` gives them; `read`, their bytes as UTF-8. */
  bytes?: { [path: string]: Uint8Array };
  /** Documents open in rooms here, as their rooms have them now (`live`). */
  live?: { [path: string]: string };
  /** What the workspace is called: Workspace where unsaid. */
  workspaceName?: string;
  /** The export styles the host's components bring (0471, step 4): none where unsaid. */
  exportStyles?: BroughtExportStyle[];
  /**
   * The person's other workspaces' export styles (0471, step 4: `otherWorkspaces`), each with its files: none where
   * unsaid. The test may change them (the context's `otherStyles`), as another workspace's commits would.
   */
  otherStyles?: (OtherWorkspaceStyle & { files: { name: string; bytes: Uint8Array }[] })[];
  /** Whether your own styles are kept (0471, step 5): yes where unsaid. */
  keepsYours?: boolean;
  /**
   * The feature's own files in the person's other workspaces (0798, kuraa.host 6.4: `otherWorkspaces.ownFiles`), each
   * workspace with its keys and name: none where unsaid.
   */
  otherOwnFiles?: OtherWorkspaceFiles[];
  /** Its settings for the workspace, as the workspace keeps them: given as its schema makes them, where it has one. */
  settings?: FeatureSettings;
  /** You: this host's person's identity ID (FAKE_ME where unsaid; null: none yet). */
  me?: string | null;
  /** Each file's type (none where unsaid). */
  typeOf?(path: string): DocumentType | undefined;
  /** What the components in use contribute to its own points, by the point's id. */
  contributions?: { [point: string]: Contributed<unknown>[] };
  shownText?: { [path: string]: ShownText };
  /** The fields of files that are not documents, by path. */
  fileFields?: { [path: string]: { [field: string]: Json } };
  history?: FeatureHistory;
  edited?: EditedDocument[];
  /** When files were made and last changed (`fileTimes`), by path; none, not known. */
  fileTimes?: { [path: string]: { created: string; modified: string } };
  deviceData?: DeviceDataShelf | null;
  convert?(name: string, bytes: Uint8Array, o?: { comments?: boolean }): ConvertedFile | Promise<ConvertedFile>;
  folderText?(folder: string, names: readonly string[]): string | null;
  /**
   * What it keeps for the workspace beside the person's keys (0427 §5, `kept(name, { yours: true })`), by name, as
   * text: none where unsaid; null for a host that keeps nobody's (`kept` then gives null).
   */
  yours?: { [name: string]: string } | null;
}

/** A commit a fake host part made: its paths, its message, and who it was credited to. */
export interface FakeCommit {
  paths: string[];
  message: string;
  by: Person | null;
}

/** A fake workspace context, and what the test reads of it and does to it. */
export interface FakeHostContext extends WorkspaceContext, FakeBase {
  /** The workspace's files, as text, as the part has left them. */
  readonly files: Map<string, string>;
  /** Those of them that are bytes (given as `bytes`, or made by `create` from bytes), as they are. */
  readonly fileBytes: Map<string, Uint8Array>;
  /** The other workspaces' styles it reads, as given; the test changes them as another workspace's commits would. */
  readonly otherStyles: (OtherWorkspaceStyle & { files: { name: string; bytes: Uint8Array }[] })[];
  /** What it keeps for the workspace beside the person's keys, by name (0427 §5); null for a host that keeps nobody's. */
  readonly yoursFiles: Map<string, string> | null;
  /** Its commits: writes, header fields set, moves, files made, edits. */
  readonly commits: FakeCommit[];
  /** Something happened: each handler the part has for it told, and awaited. */
  emit<E extends keyof FeatureEvents>(event: E, payload: FeatureEvents[E]): Promise<void>;
  /**
   * Its settings changed (saved here, or in a merge): the part told what its schema makes of them (0417 §4). Rejects,
   * in the host's words, settings its schema does not take, as the host refuses them saved; the part not told.
   */
  setSettings(settings: FeatureSettings): Promise<void>;
}

/**
 * A host part's context for one workspace (0417 §4, §12), in memory: its files read and written, events emitted by the
 * test (`emit`), notices, commits and what it tells its pages captured, the budget settable, the clock moved by the
 * test (`advance`, `tick`), what it keeps and its settings in memory. `may` refused where the options leave it out.
 */
export function fakeHostContext(o: FakeHostOptions = {}): FakeHostContext {
  const f = o.feature;
  const { base, fake, check, id } = fakeBase({ ...o, id: o.id ?? f?.id });
  const suffixes = f?.companions ?? [];
  const files = new Map(Object.entries(o.files ?? {}));
  const fileBytes = new Map(Object.entries(o.bytes ?? {}));
  const otherStyles = [...(o.otherStyles ?? [])];
  let yourVersions = 0;
  for (const [p, b] of fileBytes) files.set(p, new TextDecoder().decode(b));
  // Its text changed: bytes no longer.
  const asText = (p: string) => void fileBytes.delete(p);
  const commits: FakeCommit[] = [];
  const on = new Map<string, Set<(p: never) => void | Promise<void>>>();
  const settingsTold = new Set<(s: FeatureSettings) => void | Promise<void>>();
  let settings = settingsBySchema(id, f?.settings, o.settings ?? {});
  const commit = (paths: string[], message: string, by?: Person | null) => void commits.push({ paths, message, by: by ?? null });
  const me = o.me === undefined ? FAKE_ME : o.me;
  const yours = fakeYours(base.kept, o.yours);
  const ctx: WorkspaceContext = {
    ...base,
    kept: yours.kept,
    settings: () => settings,
    onSettings: (fn) => (settingsTold.add(fn), () => void settingsTold.delete(fn)),
    tell: (message, path) => void fake.told.push({ message, path: path ?? null }),
    read: async (path) => files.get(path) ?? null,
    readBytes: async (path) => fileBytes.get(path) ?? (files.has(path) ? new TextEncoder().encode(files.get(path)) : null),
    live: async (path) => o.live?.[path] ?? null,
    // Its text stands for it: another once it is changed.
    stamp: async (path) => files.get(path) ?? null,
    fileTimes: async (path) => o.fileTimes?.[path] ?? null,
    exportStyles: async () => o.exportStyles ?? [],
    otherWorkspaces: {
      styles: async () => {
        check('workspaces.styles', 'reads the export styles of your other workspaces');
        return otherStyles.map(({ files: _files, ...s }) => s);
      },
      styleFiles: async (workspace, styleId) => {
        check('workspaces.styles', 'reads the export styles of your other workspaces');
        const s = otherStyles.find((x) => x.workspace === workspace && x.id === styleId);
        return s ? { version: s.version, files: s.files } : null;
      },
      // Your own styles (kuraa.host 6.2): among `otherStyles`, `yours`, under the key YOURS_KEY; each kept a new version.
      keepsYours: async () => {
        check('workspaces.styles', 'reads the export styles of your other workspaces');
        return o.keepsYours ?? true;
      },
      ownFiles: async () => {
        check('workspaces.own', 'reads its own files in your other workspaces');
        return (o.otherOwnFiles ?? []).map((w) => ({ keys: [...w.keys], name: w.name, files: w.files.map((f) => ({ ...f })) }));
      },
      keepYours: async ({ id, files: given, replacing }) => {
        check('you.styles', 'keeps an export style as one of yours');
        const yml = given.find((x) => x.name === 'style.yml');
        if (!yml) throw new Error('A style has its style.yml');
        let at = id;
        if (!replacing) for (let n = 2; otherStyles.some((x) => x.yours && x.id === at); n++) at = `${id}-${n}`;
        const version = `${(++yourVersions).toString(16).padStart(7, '0')}`;
        const kept = { workspace: YOURS_KEY, name: 'your styles', id: at, version, yml: new TextDecoder().decode(yml.bytes), yours: true, files: given };
        const i = otherStyles.findIndex((x) => x.yours && x.id === at);
        if (i < 0) otherStyles.push(kept);
        else otherStyles[i] = kept;
        return { workspace: YOURS_KEY, id: at, version };
      },
      removeYours: async (styleId) => {
        check('you.styles', 'takes away an export style of yours');
        const i = otherStyles.findIndex((x) => x.yours && x.id === styleId);
        if (i >= 0) otherStyles.splice(i, 1);
      },
    },
    shownText: async (path) => o.shownText?.[path] ?? null,
    fields: async (path) => {
      const text = files.get(path);
      if (text === undefined) return null;
      const header = o.typeOf?.(path)?.header;
      return header && typeof text === 'string' ? ((header.read(text) ?? {}) as { [field: string]: Json }) : (o.fileFields?.[path] ?? {});
    },
    write: async (path, text, w) => {
      check(text === null ? 'workspace.delete' : 'workspace.edit', text === null ? `deletes ${path}` : `writes ${path}`);
      const before = files.get(path) ?? null;
      if (before === text) return;
      asText(path);
      if (text === null) files.delete(path);
      else files.set(path, text);
      commit([path], `${text === null ? 'Remove' : before === null ? 'Add' : 'Change'} ${path}`, w?.by);
    },
    setHeader: async (path, fields, w) => {
      check('workspace.header', `changes the header of ${path}`);
      const header = o.typeOf?.(path)?.header;
      const text = files.get(path);
      if (!header || text === undefined) throw new Error(`${path} is not a document with a header`);
      asText(path);
      files.set(path, header.write(text, fields));
      commit([path], w?.message ?? `Change ${Object.keys(fields).join(', ')} of ${path}`, w?.by);
    },
    move: async (from, to) => {
      check('workspace.move', `moves ${from}`);
      const text = files.get(from);
      if (text === undefined) throw new Error(`No ${from} to move`);
      if (files.has(to)) throw new Error(`${to} is there already: ${from} not moved`);
      files.delete(from);
      files.set(to, text);
      commit([from, to], `Move ${from} to ${to}`);
    },
    // A file or folder (all under it), and a document's own files (`a.md.files/`), as the host renames and deletes (0465).
    rename: async (from, to, w) => {
      check('workspace.move', `renames ${from}`);
      const under = (p: string) => p === from || p.startsWith(`${from}/`) || p.startsWith(`${from}.files/`);
      const moving = [...files.keys()].filter(under);
      if (!moving.length) throw new Error('No such file or folder');
      if (from !== to && [...files.keys()].some((p) => p === to || p.startsWith(`${to}/`))) throw new Error(`${to} already exists`);
      const header = w?.title !== undefined ? o.typeOf?.(to)?.header : undefined;
      for (const p of moving) {
        const text = files.get(p)!;
        files.delete(p);
        const next = `${to}${p.slice(from.length)}`;
        files.set(next, header && p === from ? header.write(text, { title: w!.title! }) : text);
      }
      commit([from, to], w?.message ?? `Rename ${from} to ${to}`, w?.by);
    },
    // In one commit (1149): those refused, and why.
    renameAll: async (moves, w) => {
      check('workspace.move', `renames ${moves.map((m) => m.from).join(', ')}`);
      const refused: { from: string; why: string }[] = [];
      const done: string[] = [];
      for (const { from, to } of moves) {
        const moving = [...files.keys()].filter((p) => p === from || p.startsWith(`${from}/`) || p.startsWith(`${from}.files/`));
        const there = [...files.keys()].some((p) => p === to || p.startsWith(`${to}/`));
        if (!moving.length || there) {
          refused.push({ from, why: there ? `${to} already exists` : 'No such file or folder' });
          continue;
        }
        for (const p of moving) {
          const text = files.get(p)!;
          files.delete(p);
          files.set(`${to}${p.slice(from.length)}`, text);
        }
        done.push(from, to);
      }
      if (done.length) commit(done, w?.message ?? `Move ${done.length / 2} files`, w?.by);
      return refused;
    },
    remove: async (path, w) => {
      check('workspace.delete', `deletes ${path}`);
      const gone = [...files.keys()].filter((p) => p === path || p.startsWith(`${path}/`) || p.startsWith(`${path}.files/`));
      if (!gone.length) throw new Error('No such file');
      for (const p of gone) {
        files.delete(p);
        asText(p);
      }
      commit([path], w?.message ?? `Delete ${path}`, w?.by);
    },
    setHeaders: async (changes, w) => {
      check('workspace.header', `changes the headers of ${changes.map((c) => c.path).join(', ')}`);
      for (const c of changes) if (!o.typeOf?.(c.path)?.header || !files.has(c.path)) throw new Error(`${c.path} is not a document with a header`);
      for (const c of changes) files.set(c.path, o.typeOf!(c.path)!.header!.write(files.get(c.path)!, c.fields));
      if (changes.length) commit(changes.map((c) => c.path), w?.message ?? 'Change headers', w?.by);
    },
    list: async () => [...files.keys()],
    workspaceName: () => o.workspaceName ?? 'Workspace',
    typeOf: (path) => o.typeOf?.(path),
    convert: async (name, bytes, c) => {
      check('workspace.create', `converts ${name} to add it`);
      return o.convert ? o.convert(name, bytes, c) : { ok: false, message: `Nothing here converts ${name}` };
    },
    create: async (made, c) => {
      check('workspace.create', `adds ${made.map((x) => x.path).join(', ')}`);
      const there = made.find((x) => files.has(x.path));
      if (there) throw new Error(`${there.path} is there already`);
      for (const x of made) {
        files.set(x.path, x.text ?? new TextDecoder().decode(x.bytes ?? new Uint8Array()));
        if (x.bytes && x.text === undefined) fileBytes.set(x.path, x.bytes);
      }
      commit(made.map((x) => x.path), c.message, c.by);
      return { created: made.map((x) => x.path), skipped: [] };
    },
    // A folder's files made these (kuraa.host 6.2): those there not among them taken away, in the same commit.
    replaceFolder: async (given, made, c) => {
      check('workspace.delete', `replaces the files of ${given}`);
      const folder = given.replace(/\/+$/, '');
      if (/^\.git(\/|$)/.test(folder) || folder === '.kuraa') throw new Error(`The fake may not replace the files of ${folder}`);
      const out = made.find((x) => !x.path.startsWith(`${folder}/`));
      if (out) throw new Error(`${out.path} is not in ${folder}, whose files these replace`);
      const gone = [...files.keys()].filter((p) => p.startsWith(`${folder}/`) && !made.some((x) => x.path === p));
      for (const p of gone) {
        files.delete(p);
        fileBytes.delete(p);
      }
      for (const x of made) {
        files.set(x.path, x.text ?? new TextDecoder().decode(x.bytes ?? new Uint8Array()));
        if (x.bytes && x.text === undefined) fileBytes.set(x.path, x.bytes);
        else fileBytes.delete(x.path);
      }
      commit([...made.map((x) => x.path), ...gone], c.message, c.by);
      return { created: made.map((x) => x.path), skipped: [] };
    },
    history: o.history ?? { log: async () => [], changes: async () => ({}), read: async (at) => at.map(() => null) },
    edited: async () => o.edited ?? [],
    deviceData: o.deviceData ?? null,
    me: () => me,
    companionOf: (doc, c) => ownFile(doc, c?.suffix ?? f?.room?.companion ?? suffixes[0] ?? `.${id}`, c?.person ?? me ?? '', c?.extension ?? f?.room?.extension ?? '.json'),
    companions: async (doc, suffix) => {
      const wanted = suffix ?? f?.room?.companion ?? suffixes[0];
      return [...files].filter(([p]) => documentOf(p, wanted ? [wanted] : suffixes) === doc).map(([path, text]) => ({ person: path.slice(path.lastIndexOf('/@') + 2, path.lastIndexOf('/@') + 66), path, text }));
    },
    changeOwn: async (doc, change) => {
      check('workspace.edit', `changes what you keep beside ${doc}`);
      const path = ctx.companionOf(doc);
      const text = change(files.get(path) ?? null);
      if (text === (files.get(path) ?? null)) return;
      if (text === null) files.delete(path);
      else files.set(path, text);
      commit([path], `Change ${path}`);
    },
    documentOf: (path) => documentOf(path, suffixes),
    // Any feature's companion, as the host knows them (here, its own), or a document's own files (0109: `a.md.files/`).
    belongsTo: (path) => documentOf(path, suffixes) ?? /^(.*?[^/]\.[A-Za-z0-9]{1,12})\.files\//.exec(path)?.[1] ?? null,
    on: (event, fn) => {
      const set = on.get(event) ?? new Set();
      set.add(fn as (p: never) => void);
      on.set(event, set);
      return () => void set.delete(fn as (p: never) => void);
    },
    contributions: <T>(point: ContributionPoint<T>) => (o.contributions?.[point.id] ?? []) as Contributed<T>[],
    onContributions: () => () => undefined,
    edit: async (path, change, e) => {
      check('workspace.edit', `changes ${path}`);
      const before = files.get(path) ?? null;
      const after = change(before);
      if (after === null || after === before) return false;
      asText(path);
      files.set(path, after);
      commit([path], e.message, e.by);
      return true;
    },
    folderText: (folder, names) => o.folderText?.(folder, names) ?? null,
  };
  return Object.assign(ctx, fake, {
    files,
    fileBytes,
    otherStyles,
    yoursFiles: yours.files,
    commits,
    async emit<E extends keyof FeatureEvents>(event: E, payload: FeatureEvents[E]) {
      for (const fn of [...(on.get(event) ?? [])]) {
        try {
          await fn(payload as never);
        } catch (e) {
          fake.logs.push(`after ${event}: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
    },
    async setSettings(s: FeatureSettings) {
      settings = settingsBySchema(id, f?.settings, s);
      for (const fn of [...settingsTold]) await fn(settings);
    },
  });
}

/** What a fake person context is told, beside the base's. */
export interface FakePersonOptions extends FakeBaseOptions {
  feature?: HostFeature;
  /** The shown type a file of that name is (none where unsaid). */
  shownType?(name: string): ShownType | undefined;
  /** Its settings for the person (0205, part 4): none where unsaid. */
  settings?: FeatureSettings;
  /** What the features in use for the person contribute to its own points (0427 §5), by the point's id. */
  contributions?: { [point: string]: Contributed<unknown>[] };
}

/** A fake person context, and what the test reads of it and does to it. */
export interface FakePersonContext extends PersonContext, FakeBase {
  /** Its settings for the person changed (here, or on another computer of theirs): the part told. */
  setSettings(settings: FeatureSettings): Promise<void>;
  /** What is contributed to one of its points changed (a provider's part started or stopped): the part told (0427 §5). */
  setContributions(point: string, contributed: Contributed<unknown>[]): void;
}

/**
 * A host part's context for its person (0417 §4, §12): the base, faked as the workspace's is, their formats, and its
 * settings for them.
 */
export function fakePersonContext(o: FakePersonOptions = {}): FakePersonContext {
  const { base, fake } = fakeBase({ ...o, id: o.id ?? o.feature?.id });
  let settings = o.settings ?? {};
  const settingsTold = new Set<(s: FeatureSettings) => void | Promise<void>>();
  const contributed = fakeContributions(o.contributions);
  const ctx: PersonContext = {
    ...base,
    shownType: (name) => o.shownType?.(name),
    settings: () => settings,
    onSettings: (fn) => (settingsTold.add(fn), () => void settingsTold.delete(fn)),
    contributions: contributed.contributions,
    onContributions: contributed.onContributions,
  };
  return Object.assign(ctx, fake, {
    async setSettings(s: FeatureSettings) {
      settings = s;
      for (const fn of [...settingsTold]) await fn(s);
    },
    setContributions: contributed.set,
  });
}

/** A file kept by a name, in a map of them, as text (`kept`). */
function keptIn(files: Map<string, string>, name: string): Kept {
  if (!KEPT_NAME.test(name)) throw new Error(`"${name}" is not a name a part keeps a file under`);
  return {
    read: async () => files.get(name) ?? null,
    write: async (text) => void files.set(name, text),
    json: async () => {
      try {
        return files.has(name) ? (JSON.parse(files.get(name)!) as Json) : null;
      } catch {
        return null;
      }
    },
    setJson: async (value) => void files.set(name, JSON.stringify(value)),
    remove: async () => void files.delete(name),
  };
}

// ---------------------------------------------------------------------------
// The hooks brokers stand on (0427 §5, H8a): a part's downloads, what a workspace part keeps beside the person's keys,
// what is contributed to a person part's points, and the core's `kuraa.rendered`. A person part's services and its
// contributions are what its part returns (`services`, `contributes`): a test reads them there, and gives another
// feature's services to a fake context by name (`services`).

/** A part's downloads (`download(id)`), as the test says they stand: nothing fetched, a fetch recorded. */
function fakeDownloads(id: string, feature: HostFeature | undefined, given: { [id: string]: Partial<DownloadState> } = {}) {
  const states = new Map(Object.entries(given));
  const fetched: string[] = [];
  // Its size as the feature declares it (`downloadBytes`), unless the test says.
  const bytesOf = (d: string) => feature?.downloads?.find((x) => x.id === d)?.downloadBytes ?? 0;
  const stateOf = (d: string): DownloadState => ({ state: 'absent', progress: null, error: null, unavailable: null, bytes: bytesOf(d), ...states.get(d) });
  return {
    fetched,
    set: (d: string, state: Partial<DownloadState>) => void states.set(d, state),
    download(d: string): GivenDownload {
      if (feature && !(feature.downloads ?? []).some((x) => x.id === d)) throw new Error(`The feature ${id} asks for a download "${d}" it does not declare (downloads: [{ id: "${d}", … }]).`);
      return {
        id: d,
        state: async () => stateOf(d),
        fetch: async () => {
          const now = stateOf(d);
          if (now.unavailable) throw new Error(now.unavailable);
          fetched.push(d);
          states.set(d, { state: 'ready' });
        },
      };
    },
  };
}

/** What a workspace part keeps beside the person's keys (`kept(name, { yours: true })`), in memory; null: kept by nobody. */
function fakeYours(own: (name: string) => Kept, given: { [name: string]: string } | null | undefined) {
  const files = given === null ? null : new Map(Object.entries(given ?? {}));
  const kept = ((name: string, o?: { yours?: boolean }) => {
    if (!o?.yours) return own(name);
    if (!KEPT_NAME.test(name)) throw new Error(`"${name}" is not a name a part keeps a file under`);
    return files ? keptIn(files, name) : null;
  }) as WorkspaceContext['kept'];
  return { files, kept };
}

/** What is contributed to a person part's points, as the test says, and its listeners told as that changes. */
function fakeContributions(given: { [point: string]: Contributed<unknown>[] } = {}) {
  const now = { ...given };
  const told = new Set<() => void>();
  return {
    contributions: <T>(point: ContributionPoint<T>) => (now[point.id] ?? []) as Contributed<T>[],
    onContributions: (fn: () => void) => (told.add(fn), () => void told.delete(fn)),
    set(point: string, contributed: Contributed<unknown>[]) {
      now[point] = contributed;
      for (const fn of [...told]) fn();
    },
  };
}

/** What a fake `kuraa.rendered` is told. */
export interface FakeRenderedOptions {
  /** Each document's latest render as a PDF, by its path: its bytes, and its title (its path's name where unsaid). */
  pdfs?: { [path: string]: { pdf: Uint8Array; title?: string; commit?: string | null } };
  /** The workspace as a PDF's origin names it (its first commit): `fake-workspace` where unsaid; null before any. */
  workspace?: string | null;
  /** The workspace's name: `Workspace` where unsaid. */
  name?: string;
}

/** A fake `kuraa.rendered`, and what the test reads of it. */
export interface FakeRendered extends RenderedService {
  /** The paths asked for (`pdf`), in order. */
  readonly asked: string[];
}

/**
 * The core's `kuraa.rendered` (0427 §5), in memory: each document's PDF as the test gives it, refused as the host
 * refuses one not rendered yet. Given to a fake context by name (`services: { rendered: fakeRendered() }`).
 */
export function fakeRendered(o: FakeRenderedOptions = {}): FakeRendered {
  const asked: string[] = [];
  const workspace = o.workspace === undefined ? 'fake-workspace' : o.workspace;
  const name = o.name ?? 'Workspace';
  return {
    asked,
    pdf: async (path): Promise<RenderedPdf> => {
      asked.push(path);
      const r = o.pdfs?.[path];
      if (!r) throw new Error('Render it as a PDF first.');
      const title = r.title ?? path.replace(/\/$/, '').split('/').pop()!.replace(/\.[^.]*$/, '');
      return { pdf: r.pdf, title, workspace: name, origin: { workspace: workspace ?? '', name, path, commit: r.commit ?? null, sent: new Date().toISOString() } };
    },
    workspace: async () => workspace,
  };
}
