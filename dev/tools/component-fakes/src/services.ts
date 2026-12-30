// The editor's other services, faked (0423 §4, step 2): what a document's format does in an editor (`kuraa.formats`),
// the blocks drawn in it (`kuraa.blocks`), the open document's code session (`kuraa.code` 2) with
// 1's runners of code chunks, and what the host runs and its run
// routes (`kuraa.running`, 1000 M2), each in memory, what the part
// asks of them recorded, changes told when the test says. And the device's notifications (`kuraa.page.notifications`,
// 1114 §2). Given to `fakePageContext` by name (`services`).
import type { BlockClaim, BlockDrawn, BlockEditor, BlockNeed, BlocksService, ChunkRef, CodeChunkDrawer, CodeChunkFound, CodeChunkRun, CodeService, CodeSession, DocumentRunner, DocumentRuns, FormatsService, PackageInfo, Room, RunInfo, RunningService, RunRequest } from '@kuraa-writer/page-kit';
import { listeners } from './base.js';
import { serviceName, servicesByName, type NoticeKindGroup, type NotificationListed, type PageNotificationsService } from '@kuraa-writer/page-kit';

type FormatEditor = NonNullable<ReturnType<FormatsService['editor']>>;
type FormatPage = NonNullable<ReturnType<FormatsService['format']>>;
type Languages = ReturnType<FormatsService['languages']>;

/** What fake formats are told. */
export interface FakeFormatsOptions {
  /** Each document type's editor module, by the type's id; none where unsaid. */
  editors?: { [type: string]: FormatEditor };
  /** Each format's page half (`kuraa.formats` 1.1: its header's form, languages, Source view's look, styles), by the type's id. */
  formats?: { [type: string]: FormatPage };
  /** The languages the formats give to highlight in, by name. */
  languages?: Languages;
  /** The document types the page has, by id (`kuraa.formats` 1.1). */
  types?: { [id: string]: NonNullable<ReturnType<FormatsService['type']>> };
}

/** Fake formats, and what the test does to them. */
export interface FakeFormats extends FormatsService {
  /** A type's editor module given (null: none, or turned off): those listening told. */
  setEditor(type: string, editor: FormatEditor | null): void;
  /** How many listen now (`onChange`, not stopped). */
  listening(): number;
}

/** What a document's format does in an editor (`kuraa.formats`), as the test says. */
export function fakeFormats(o: FakeFormatsOptions = {}): FakeFormats {
  const editors = { ...o.editors };
  const formats = { ...o.formats };
  const languages = { ...o.languages };
  const told = listeners<[]>();
  return {
    editor: (type) => editors[type] ?? null,
    format: (type) => formats[type] ?? null,
    // Its page half's source, given a context offering the fake formats' own services.
    source: (type) => formats[type]?.source?.({ service: ((asked: string | { readonly id: string }) => Object.values(formats).map((f) => servicesByName(f.services)?.[serviceName(asked)]).find(Boolean) ?? null) as never }) ?? null,
    type: (id) => o.types?.[id] ?? null,
    languages: () => languages,
    onChange: (fn) => told.add(fn),
    setEditor(type, editor) {
      if (editor) editors[type] = editor;
      else delete editors[type];
      told.tell();
    },
    listening: () => told.size,
  };
}

/** What fake blocks are told. */
export interface FakeBlocksOptions {
  /**
   * Each renderer, by the language it draws (`mermaid`): its label, and what it draws of a block's text (SVG, or what is
   * wrong); `<svg>` with the text in it where unsaid.
   */
  renderers?: {
    [language: string]: {
      label?: string;
      draw?(text: string, width: number): BlockDrawn;
      /** What it needs downloaded first (kuraa.blocks 1.1), until `fetch`; none where unsaid. */
      needs?: BlockNeed[];
      /** Its editor of a block from its drawing (kuraa.blocks 1.1); none where unsaid (the block not changed so). */
      edit?(el: HTMLElement, text: string, change: (text: string) => void): BlockEditor;
    };
  };
}

/** Fake blocks, and what the test reads of them and does to them. */
export interface FakeBlocks extends BlocksService {
  /** What was drawn, for whom, at what width; what was kept for renders. */
  readonly drawn: { claim: BlockClaim; text: string; width: number }[];
  readonly kept: { claim: BlockClaim; text: string }[];
  /** What was fetched for each renderer (kuraa.blocks 1.1), by its claim. */
  readonly fetched: BlockClaim[];
  /** A renderer came, or the theme shown changed: those listening told. */
  changed(): void;
}

const ESCAPED: { [c: string]: string } = { '<': '&lt;', '>': '&gt;', '&': '&amp;' };

/** The blocks drawn by renderers (`kuraa.blocks`), as the test says: claimed by a fence's first word (```mermaid, ```{mermaid}). */
export function fakeBlocks(o: FakeBlocksOptions = {}): FakeBlocks {
  const renderers = o.renderers ?? {};
  const told = listeners<[]>();
  const drawn: FakeBlocks['drawn'] = [];
  const kept: FakeBlocks['kept'] = [];
  const fetched: BlockClaim[] = [];
  const here = new Set<string>();
  const missing = (language: string) => (here.has(language) ? [] : (renderers[language]?.needs ?? []));
  return {
    claims(info, engineRuns) {
      const chunk = /^\s*\{\s*([A-Za-z0-9_-]+)/.exec(info);
      const language = chunk?.[1] ?? /^\s*([A-Za-z0-9_-]+)/.exec(info)?.[1];
      if (!language || !(language in renderers)) return null;
      // Written as a chunk, an engine that runs the language takes it.
      if (chunk && engineRuns?.(language)) return null;
      return { renderer: language, label: renderers[language]!.label ?? language, language, edits: !!renderers[language]!.edit };
    },
    async draw(claim, text, width) {
      drawn.push({ claim, text, width });
      const r = renderers[claim.language];
      if (!r) return { error: `${claim.label} draws nothing here now.` };
      if (missing(claim.language).length) return { error: `${claim.label} draws this once ${missing(claim.language).map((n) => n.label).join(', ')} is downloaded.` };
      return r.draw?.(text, width) ?? { svg: `<svg xmlns="http://www.w3.org/2000/svg"><text>${text.replace(/[<>&]/g, (c) => ESCAPED[c]!)}</text></svg>` };
    },
    keep: (claim, text) => void kept.push({ claim, text }),
    onChange: (fn) => told.add(fn),
    needs: async (claim) => missing(claim.language),
    async fetch(claim) {
      fetched.push(claim);
      const cannot = missing(claim.language).find((n) => n.unavailable);
      if (cannot) throw new Error(cannot.unavailable!);
      here.add(claim.language);
      told.tell();
    },
    async edit(claim, el, text, _width, change) {
      const r = renderers[claim.language];
      return r?.edit && !missing(claim.language).length ? r.edit(el, text, change) : null;
    },
    drawn,
    kept,
    fetched,
    changed: () => told.tell(),
  };
}

/** What a fake code service is told. */
export interface FakeCodeOptions {
  /** The engines that run here (`r`, `python`); none where unsaid. */
  engines?: string[];
  /** Why code cannot run now, though an engine would run it; null where unsaid. */
  unavailable?: string | null;
  /** The open document's session (`session()`); none where unsaid. */
  session?: CodeSession | null;
}

/** A fake runner, and what the test reads of it and does to it. */
export interface FakeRunner extends DocumentRunner {
  readonly room: Room;
  /** The chunks as last set; the runs asked (with the part of a chunk, where one), the chunks run first, cleared. */
  chunks(): readonly CodeChunkFound[];
  readonly runs: { chunk: CodeChunkFound; part?: string }[];
  readonly runFirsts: { pos: number; chunks: number[] }[];
  readonly cleared: number[];
  readonly interrupted: number;
  /** How the chunk at a position stands, as the test says (none: never run); those listening told. */
  setRun(pos: number, run: Partial<Omit<CodeChunkRun, 'error' | 'chunk'>> | null): void;
}

/** A fake code service (`kuraa.code` 2, with 1's runners and drawers, for a part whose manifest names 1), and what the test reads of it and does to it. */
export interface FakeCode extends CodeService {
  /** The runners made, one for each room asked of. */
  readonly runners: FakeRunner[];
  /** What draws chunks now (the first `drawChunks`' not stopped), or none. */
  drawer(): CodeChunkDrawer | null;
  /** The open document's session is another: those listening told. */
  setSession(session: CodeSession | null): void;
}

/**
 * The open document's session as the test says (`kuraa.code` 2), and code chunks' runners and drawers (1's), in memory: a runner for each room asked of, its chunks as set,
 * the runs asked recorded, how each chunk stands as the test says; nothing runs.
 */
export function fakeCode(o: FakeCodeOptions = {}): FakeCode {
  const engines = new Set(o.engines ?? []);
  let session = o.session ?? null;
  const sessions = listeners<[]>();
  const drawers: CodeChunkDrawer[] = [];
  const drawerTold = listeners<[]>();
  const runners: FakeRunner[] = [];
  const byRoom = new Map<Room, FakeRunner>();
  const runnerOf = (room: Room): FakeRunner => {
    const told = listeners<[]>();
    let chunks: readonly CodeChunkFound[] = [];
    const states = new Map<number, Partial<Omit<CodeChunkRun, 'error' | 'chunk'>>>();
    const key = (c: CodeChunkFound) => ({ label: c.label, index: c.index, codeHash: c.code });
    const r: FakeRunner = {
      room,
      setChunks: (found) => void (chunks = [...found]),
      indexAt: (pos) => chunks.find((c) => c.pos === pos)?.index,
      canRun: (engine) => engines.has(engine),
      unavailable: () => o.unavailable ?? null,
      stands(pos, found) {
        const c = chunks.find((x) => x.pos === pos) ?? found?.() ?? null;
        if (!c || !engines.has(c.engine)) return null;
        const s = states.get(pos);
        return {
          chunk: {
            chunk: { ...key(c), engine: c.engine },
            above: chunks.filter((x) => x.index < c.index && x.engine === c.engine).map(key),
            outputAfter: null,
            session: null,
          },
          last: null,
          pending: null,
          stale: false,
          unavailable: o.unavailable ?? null,
          ...s,
        };
      },
      run: async (chunk, part) => void r.runs.push({ chunk, ...(part === undefined ? {} : { part }) }),
      runFirst: async (pos, list) => void r.runFirsts.push({ pos, chunks: list }),
      interrupt: async () => void (r as { interrupted: number }).interrupted++,
      clear: async (pos) => void r.cleared.push(pos),
      onChange: (fn) => told.add(fn),
      drawer: () => drawers[0] ?? null,
      onDrawer: (fn) => drawerTold.add(fn),
      chunks: () => chunks,
      runs: [],
      runFirsts: [],
      cleared: [],
      interrupted: 0,
      setRun(pos, run) {
        if (run) states.set(pos, run);
        else states.delete(pos);
        told.tell();
      },
    };
    return r;
  };
  return {
    session: () => session,
    onSession: (fn) => sessions.add(fn),
    drawChunks(draw) {
      drawers.push(draw);
      drawerTold.tell();
      return () => {
        const i = drawers.indexOf(draw);
        if (i < 0) return;
        drawers.splice(i, 1);
        drawerTold.tell();
      };
    },
    runner(room) {
      let r = byRoom.get(room);
      if (!r) {
        r = runnerOf(room);
        byRoom.set(room, r);
        runners.push(r);
      }
      return r;
    },
    runners,
    drawer: () => drawers[0] ?? null,
    setSession(s) {
      session = s;
      sessions.tell();
    },
  };
}

/** What a fake running service is told (`kuraa.running`, 1000 M2). */
export interface FakeRunningOptions {
  /** What the host runs, and where; nothing where unsaid. */
  info?: RunInfo;
  /** Each document's runs as the host keeps them, by path; none, a session never started, where unsaid. */
  runs?: { [path: string]: Partial<DocumentRuns> };
  /** The workspace's packages, by engine; none where unsaid. */
  packages?: { [engine: string]: PackageInfo[] };
  /** Why the host refuses a run, where it does: its words; runs queued where unsaid. */
  refuse?: string;
}

/** A fake running service, and what the test reads of it and does to it. */
export interface FakeRunning extends RunningService {
  /** The runs asked, the sessions interrupted and restarted, the outputs cleared and the packages changed, in order. */
  readonly asked: { call: 'run' | 'interrupt' | 'restart' | 'clear' | 'install' | 'remove'; path?: string; engine?: string; request?: Omit<RunRequest, 'by'>; chunk?: ChunkRef; names?: string[] }[];
  /** What the host runs changed: those listening told. */
  setInfo(info: RunInfo): void;
}

const NOTHING_RUNS: RunInfo = { enabled: false, engines: [], allowInstalls: false, environment: null };

/** What the open workspace's host runs and its run routes (`kuraa.running`), in memory: nothing runs, what is asked recorded. */
export function fakeRunning(o: FakeRunningOptions = {}): FakeRunning {
  let info = o.info ?? NOTHING_RUNS;
  const told = listeners<[]>();
  const asked: FakeRunning['asked'] = [];
  let n = 0;
  const ok = { ok: true };
  return {
    asked,
    info: () => info,
    onInfo: (fn) => told.add(fn),
    setInfo(now) {
      info = now;
      told.tell();
    },
    runs: async (path) => ({ runs: [], pending: [], session: { path, engine: null, environment: null, state: 'none', message: null, id: null, steps: [] }, ...o.runs?.[path] }),
    run: async (request) => {
      asked.push({ call: 'run', path: request.path, request });
      if (o.refuse) throw new Error(o.refuse);
      return { id: `run-${++n}`, path: request.path, chunk: request.chunk, state: 'queued', outputs: [], by: { name: 'Ada', color: '#d33' }, queuedAt: new Date(n).toISOString(), finishedAt: null, ms: null };
    },
    interrupt: async (path) => {
      asked.push({ call: 'interrupt', path });
      return ok;
    },
    restart: async (path) => {
      asked.push({ call: 'restart', path });
      return ok;
    },
    clear: async (path, chunk) => {
      asked.push({ call: 'clear', path, ...(chunk ? { chunk } : {}) });
      return ok;
    },
    packages: async (engine) => o.packages?.[engine] ?? [],
    install: async (engine, refs) => {
      asked.push({ call: 'install', engine, names: refs });
      return { ok: true, message: '', log: '', restart: false };
    },
    remove: async (engine, names) => {
      asked.push({ call: 'remove', engine, names });
      return { ok: true, message: '', log: '', restart: false };
    },
  };
}

/** Fake notifications of the device's, and what the test reads of them and does to them. */
export interface FakePageNotifications extends PageNotificationsService {
  /** What the part made of them, in order: seen, dismissed, a button pressed, one opened. */
  readonly done: { call: 'seen' | 'dismiss' | 'act' | 'open'; key: string; action?: string }[];
  /** The list as it is now: those listening told. */
  set(list: readonly NotificationListed[]): void;
}

/**
 * The device's notifications (`kuraa.page.notifications`), in memory: seen and dismissed as the hub does it (what was
 * new no longer new; an event dismissed gone, a condition dismissed staying, marked), a button pressed and one opened
 * recorded; one about a document opens. `workspaces`: the names of other workspaces than the one open, by a
 * notification's key. `kinds`: those a person may turn off, by component.
 */
export function fakePageNotifications(list: readonly NotificationListed[] = [], workspaces: { [key: string]: string } = {}, kinds: readonly NoticeKindGroup[] = []): FakePageNotifications {
  let now = [...list];
  /** *Notifications on this device*, as the part turned it. */
  let here: boolean | null = true;
  const told = listeners<[readonly NotificationListed[]]>();
  const done: FakePageNotifications['done'] = [];
  const set = (to: readonly NotificationListed[]) => told.tell((now = [...to]));
  return {
    done,
    set,
    now: () => now,
    onChange: (fn) => told.add(fn),
    seen: async (keys) => {
      for (const key of keys) done.push({ call: 'seen', key });
      set(now.map((n) => (keys.includes(n.key) && n.unseen ? (({ unseen: _, ...rest }) => rest)(n) : n)));
    },
    dismiss: async (key) => {
      done.push({ call: 'dismiss', key });
      set(now.flatMap((n) => (n.key !== key ? [n] : n.nature === 'event' ? [] : [{ ...n, dismissed: true as const }])));
    },
    act: async (key, action) => void done.push({ call: 'act', key, action }),
    kinds: async () => kinds,
    here: async () => here,
    setHere: async (on) => void (here = on),
    open: (key) => {
      done.push({ call: 'open', key });
      return !!now.find((n) => n.key === key)?.about?.path;
    },
    workspaceOf: (key) => workspaces[key] ?? null,
  };
}
