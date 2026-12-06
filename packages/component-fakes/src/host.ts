// A host part's context, faked (0417 §12): a workspace of files in memory, what the part writes and says captured, the
// budget and the clock the test's. Its part is made from it as the host makes one (`feature.workspace(ctx)`), and
// asked by its routes with `callRoute`. What the host checks beyond `may` (which files are a feature's own, who may
// change a file, a room open) is not checked here: a real host, `startTestHost`, does that.
import { documentOf, hostListed, ownFile, SPEND, type Budget, type Contributed, type ExtensionPoint, type FeatureSettings, type Json, type Notice, type Person } from '@kuraa-writer/feature-kit';
import type { BaseContext, GivenCredential, ConvertedFile, DeviceDataShelf, EditedDocument, FeatureEvents, FeatureHistory, HostFeature, Kept, PersonContext, WorkspaceContext, WorkspacePart, PersonPart } from '@kuraa-writer/feature-kit/host';
import { KEPT_NAME } from '@kuraa-writer/feature-kit/host';
import { budgetOf, clockOf, EVERY_MAY, FAKE_ME, listeners, refusal, settingsBySchema } from './base.js';

type DocumentType = NonNullable<ReturnType<WorkspaceContext['typeOf']>>;
type ShownText = NonNullable<Awaited<ReturnType<WorkspaceContext['shownText']>>>;
type ShownType = NonNullable<ReturnType<PersonContext['shownType']>>;

/** What a fake base context is told. */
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
  /** The hosts its manifest declares (`hosts`), beside its credentials'. */
  hosts?: readonly string[];
  /** The network, as the test answers it: each request `fetch` lets through (none given: refused, as offline). */
  network?(url: URL, init?: RequestInit): Response | Promise<Response>;
}

/** What a test reads of, and does to, a fake base context. */
export interface FakeBase {
  /** What it logged. */
  readonly logs: string[];
  /** The notices it gave the person. */
  readonly notices: Notice[];
  /** What it told its page halves, and the path each was about (null: every page). */
  readonly told: { message: Json; path: string | null }[];
  /** What it keeps, by name, as text. */
  readonly keptFiles: Map<string, string>;
  /** The requests `fetch` let through to the test's network, in order. */
  readonly fetched: { url: string; init?: RequestInit }[];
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
  const kept = (name: string): Kept => {
    if (!KEPT_NAME.test(name)) throw new Error(`"${name}" is not a name a part keeps a file under`);
    return {
      read: async () => keptFiles.get(name) ?? null,
      write: async (text) => void keptFiles.set(name, text),
      json: async () => {
        try {
          return keptFiles.has(name) ? (JSON.parse(keptFiles.get(name)!) as Json) : null;
        } catch {
          return null;
        }
      },
      setJson: async (value) => void keptFiles.set(name, JSON.stringify(value)),
      remove: async () => void keptFiles.delete(name),
    };
  };
  const check = (entry: string, doing: string) => {
    if (!may.includes(entry)) throw refusal(id, entry, doing);
  };
  // Its credentials and the network (0417's credentials step), checked as the host checks them.
  const declared = new Set((o.feature?.credentials ?? []).map((c) => c.name));
  const credentials = new Map(Object.entries(o.credentials ?? {}));
  const credentialsTold = listeners<[]>();
  const hosts = [...(o.hosts ?? []), ...(o.feature?.credentials ?? []).flatMap((c) => c.hosts ?? [])];
  const fetched: { url: string; init?: RequestInit }[] = [];
  const fake = {
    logs,
    fetched,
    setCredential(name: string, value: GivenCredential | null) {
      credentials.set(name, value);
      credentialsTold.tell();
    },
    notices: [] as Notice[],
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
      fake.notices.push(n);
    },
    tell: (message) => void fake.told.push({ message, path: null }),
    service: <T extends object>(name: string): T | null => {
      if (!o.services || !(name in o.services)) throw new Error(`The feature ${id} uses the service ${name} without its manifest saying so`);
      return (o.services[name] ?? null) as T | null;
    },
    every: clock.every,
    serial: clock.serial,
    credential: async (name) => {
      if (o.feature && !declared.has(name)) throw new Error(`The feature ${id} asks for a credential "${name}" it does not declare (credentials: [{ name: "${name}", … }]).`);
      return credentials.get(name) ?? null;
    },
    onCredentialsChange: credentialsTold.add,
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
  /** Documents open in rooms here, as their rooms have them now (`live`). */
  live?: { [path: string]: string };
  /** Its settings for the workspace, as the workspace keeps them: given as its schema makes them, where it has one. */
  settings?: FeatureSettings;
  /** You: this host's person's identity ID (FAKE_ME where unsaid; null: none yet). */
  me?: string | null;
  /** Each file's type (none where unsaid). */
  typeOf?(path: string): DocumentType | undefined;
  /** What the components in use contribute to its own points, by the point's id. */
  contributions?: { [point: string]: Contributed<unknown>[] };
  shownText?: { [path: string]: ShownText };
  history?: FeatureHistory;
  edited?: EditedDocument[];
  deviceData?: DeviceDataShelf | null;
  convert?(name: string, bytes: Uint8Array, o?: { comments?: boolean }): ConvertedFile | Promise<ConvertedFile>;
  folderText?(folder: string, names: readonly string[]): string | null;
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
  const commits: FakeCommit[] = [];
  const on = new Map<string, Set<(p: never) => void | Promise<void>>>();
  const settingsTold = new Set<(s: FeatureSettings) => void | Promise<void>>();
  let settings = settingsBySchema(id, f?.settings, o.settings ?? {});
  const commit = (paths: string[], message: string, by?: Person | null) => void commits.push({ paths, message, by: by ?? null });
  const me = o.me === undefined ? FAKE_ME : o.me;
  const ctx: WorkspaceContext = {
    ...base,
    settings: () => settings,
    onSettings: (fn) => (settingsTold.add(fn), () => void settingsTold.delete(fn)),
    tell: (message, path) => void fake.told.push({ message, path: path ?? null }),
    read: async (path) => files.get(path) ?? null,
    live: async (path) => o.live?.[path] ?? null,
    shownText: async (path) => o.shownText?.[path] ?? null,
    write: async (path, text, w) => {
      check(text === null ? 'workspace.delete' : 'workspace.edit', text === null ? `deletes ${path}` : `writes ${path}`);
      const before = files.get(path) ?? null;
      if (before === text) return;
      if (text === null) files.delete(path);
      else files.set(path, text);
      commit([path], `${text === null ? 'Remove' : before === null ? 'Add' : 'Change'} ${path}`, w?.by);
    },
    setHeader: async (path, fields, w) => {
      check('workspace.header', `changes the header of ${path}`);
      const header = o.typeOf?.(path)?.header;
      const text = files.get(path);
      if (!header || text === undefined) throw new Error(`${path} is not a document with a header`);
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
    list: async () => [...files.keys()],
    typeOf: (path) => o.typeOf?.(path),
    convert: async (name, bytes, c) => {
      check('workspace.create', `converts ${name} to add it`);
      return o.convert ? o.convert(name, bytes, c) : { ok: false, message: `Nothing here converts ${name}` };
    },
    create: async (made, c) => {
      check('workspace.create', `adds ${made.map((x) => x.path).join(', ')}`);
      const there = made.find((x) => files.has(x.path));
      if (there) throw new Error(`${there.path} is there already`);
      for (const x of made) files.set(x.path, x.text ?? new TextDecoder().decode(x.bytes ?? new Uint8Array()));
      commit(made.map((x) => x.path), c.message, c.by);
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
    documentOf: (path) => documentOf(path, suffixes),
    // Any feature's companion, as the host knows them (here, its own), or a document's own files (0109: `a.md.files/`).
    belongsTo: (path) => documentOf(path, suffixes) ?? /^(.*?[^/]\.[A-Za-z0-9]{1,12})\.files\//.exec(path)?.[1] ?? null,
    on: (event, fn) => {
      const set = on.get(event) ?? new Set();
      set.add(fn as (p: never) => void);
      on.set(event, set);
      return () => void set.delete(fn as (p: never) => void);
    },
    contributions: <T>(point: ExtensionPoint<T>) => (o.contributions?.[point.id] ?? []) as Contributed<T>[],
    onContributions: () => () => undefined,
    edit: async (path, change, e) => {
      check('workspace.edit', `changes ${path}`);
      const before = files.get(path) ?? null;
      const after = change(before);
      if (after === null || after === before) return false;
      files.set(path, after);
      commit([path], e.message, e.by);
      return true;
    },
    folderText: (folder, names) => o.folderText?.(folder, names) ?? null,
  };
  return Object.assign(ctx, fake, {
    files,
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
}

/** A fake person context, and what the test reads of it and does to it. */
export interface FakePersonContext extends PersonContext, FakeBase {
  /** Its settings for the person changed (here, or on another computer of theirs): the part told. */
  setSettings(settings: FeatureSettings): Promise<void>;
}

/**
 * A host part's context for its person (0417 §4, §12): the base, faked as the workspace's is, their formats, and its
 * settings for them.
 */
export function fakePersonContext(o: FakePersonOptions = {}): FakePersonContext {
  const { base, fake } = fakeBase({ ...o, id: o.id ?? o.feature?.id });
  let settings = o.settings ?? {};
  const settingsTold = new Set<(s: FeatureSettings) => void | Promise<void>>();
  const ctx: PersonContext = {
    ...base,
    shownType: (name) => o.shownType?.(name),
    settings: () => settings,
    onSettings: (fn) => (settingsTold.add(fn), () => void settingsTold.delete(fn)),
  };
  return Object.assign(ctx, fake, {
    async setSettings(s: FeatureSettings) {
      settings = s;
      for (const fn of [...settingsTold]) await fn(s);
    },
  });
}
