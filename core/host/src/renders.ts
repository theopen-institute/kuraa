// Rendering documents to HTML, Word, PDF and EPUB (0106), through the engines and renderers features give (0427 §6).
//
// The host knows neither R nor pandoc: an engine that is on renders the file
// types it says it does (run-kit's DocumentRenderer), in the environment code
// runs in, with the workspace read-only and no network. The document is
// rendered as it is now: its open room is written to the file first.
//
// Outputs never go into the working tree. Each document's latest render in
// each format is kept in .git/kuraa/cache/renders/, with what was said about it, and
// served to the app (GET /api/renders/file) for the preview and for saving.
// One render runs at a time per document; asking again for one waiting to
// run joins it, and for one that has begun, renders again once it is done
// (what was changed meanwhile, a style chosen say, is rendered).
//
// Documents of a kind a renderer with no environment renders (Markdown:
// decision 0107, pandoc.wasm and Typst) are rendered by it, code running here
// or not, unless it says an engine should (a PDF asking for LaTeX) and one can.
// It reads the workspace's files only through the host (read()).
//
// Tools (decision 0045): a render may use one (TeX), which the runner mounts
// for it. A render whose log says the tool lacks parts (LaTeX packages) runs
// again once they are added, where installs are allowed: a few times at most,
// as long as each round adds something (a package's own needs show only once
// it loads). One that needs a tool this computer does not have says so, with
// what to offer people (`needs`).
import { constants } from 'node:fs';
import { z } from 'zod';
import { copyFile, lstat, mkdir, open, readFile, writeFile } from 'node:fs/promises';
import { hashing } from './base/crypto.js';
import { dirname, join, posix, resolve } from 'node:path';
import { renderDrawingText, STANDARD_FORMATS, type Renderer, type RenderDrawing, type RenderFormat, type RenderFormatInfo, type RenderLinks, type RenderResult } from '@kuraa-writer/run-kit';
import { emptiedDir, emptyDir } from '@kuraa-writer/run-kit/node';
import type { Drawings } from './drawings.js';
import type { PresenceUser } from '@kuraa-writer/session/server';
import type { Contributed, ContributionPoint, Json } from '@kuraa-writer/feature-kit';
import { formRead, isFormerLibraryChoice, notIncludedText, withIncludes, WORKSPACE_BIBLIOGRAPHY, type DocumentType } from '@kuraa-writer/kernel';
import type { Runner } from './runner.js';
import { extensionOf } from './run-environment.js';
import type { Downloads } from './downloads.js';
import type { MadeFrom, SentComment, WebAssemblyJobs } from '@kuraa-writer/run-kit';
import { writeAtomic } from './base/files.js';
import { checkMadeFrom } from './madefrom.js';
import PQueue from 'p-queue';
import type { RenderInfo, RenderState } from '@kuraa-writer/core-routes';
import { inState } from './base/stateFolder.js';

export type { RenderFormat, RenderFormatInfo };
/** The most times a render runs again after adding parts its tools lacked. */
const MAX_REPAIRS = 4;
/** The largest output kept. */
const MAX_OUTPUT = 256 * 1024 * 1024;
/** The longest name given as an author: as long as a name of yours may be (you.ts). */
const MAX_AUTHOR = 200;
/** The most of a render's log kept and sent. */
const MAX_LOG = 200_000;
/** How long past its time limit a render is given before it is given up (backstop()). */
const GRACE_MS = 60_000;
/**
 * What a render where code runs may take besides (backstop()), which its time limit does not count: building the
 * environment (Podman's limit is an hour) and adding to its tools (tools.ts': half an hour).
 */
const BUILDING_MS = 90 * 60_000;
/** A length of time, as people read it. */
const span = (ms: number) => (ms < 1000 ? `${ms} ms` : ms < 120_000 ? `${Math.round(ms / 1000)} seconds` : `${Math.round(ms / 60_000)} minutes`);
/** The most renders with no environment (0107) at once on a host: each a worker in the host's process, with pandoc's memory. */
const STANDALONE_RENDERS = 2;

/**
 * So many at a time, the most read at each turn (it may change as the host runs); the rest wait their turn, in order
 * (p-queue).
 */
class Slots {
  private readonly queue = new PQueue();

  constructor(private readonly most: () => number) {}

  /**
   * A slot, once one is free, as the function that gives it back; `waits` is called if it must wait. Rejects if
   * `signal` is aborted first (the host closing).
   */
  take(signal: AbortSignal, waits: () => void): Promise<() => void> {
    this.queue.concurrency = this.most();
    if (this.queue.pending >= this.queue.concurrency || this.queue.size > 0) {
      if (signal.aborted) return Promise.reject(new Error('The host is closing.'));
      waits();
    }
    // Given up while it waits, if the host closes first; never once it is held, which p-queue would count let go of
    // while its render still runs.
    const waiting = new AbortController();
    const stop = () => waiting.abort();
    signal.addEventListener('abort', stop, { once: true });
    return new Promise((resolve, reject) => {
      this.queue.add(() => {
        signal.removeEventListener('abort', stop);
        // Held from here until it is given back.
        return new Promise<void>((given) => resolve(given));
      }, { signal: waiting.signal }).catch(() => reject(new Error('The host is closing.')));
    });
  }
}

// What the app is told of a document's renders (0831 R10e): its routes' definitions'.
export type { RenderInfo, RenderState } from '@kuraa-writer/core-routes';

/** A format's id, as a request may name one: Kuraa's own, or a renderer's (`acme.slides`). */
export const FORMAT_ID = /^[a-z0-9][a-z0-9-]{0,40}(?:\.[a-z0-9][a-z0-9-]{0,40})?$/;

/** A described format checked: a label, an extension with its dot, a media type; else null (0196, step 9). */
function describedFormat(f: unknown): RenderFormatInfo | null {
  const d = f as Partial<RenderFormatInfo> | null;
  if (!d || typeof d.id !== 'string' || !FORMAT_ID.test(d.id) || STANDARD_FORMATS.some((s) => s.id === d.id)) return null;
  if (typeof d.label !== 'string' || !d.label.trim() || d.label.length > 40) return null;
  if (typeof d.extension !== 'string' || !/^\.[A-Za-z0-9][A-Za-z0-9.-]{0,20}$/.test(d.extension)) return null;
  if (typeof d.mediaType !== 'string' || !/^[a-z]+\/[a-z0-9.+-]+(;.*)?$/i.test(d.mediaType)) return null;
  return { id: d.id, label: d.label.trim(), extension: d.extension, mediaType: d.mediaType };
}

/**
 * The formats a document renders to, in order (Kuraa's own first, as they are listed), each described: what its
 * renderers say they make, Kuraa's own as Kuraa names them, another as its renderer describes it, one it does not
 * describe left out.
 */
export function formatsOf(renderers: readonly ({ formats: RenderFormat[]; describes?: RenderFormatInfo[] } | null | undefined)[]): RenderFormatInfo[] {
  const out: RenderFormatInfo[] = STANDARD_FORMATS.filter((s) => renderers.some((r) => r?.formats.includes(s.id)));
  for (const r of renderers) {
    for (const id of r?.formats ?? []) {
      if (out.some((f) => f.id === id)) continue;
      const d = describedFormat(r?.describes?.find((x) => x.id === id));
      if (d) out.push(d);
    }
  }
  return out;
}

/** A folder's documents joined, to render: the folders where what they refer to is found, and files to put beside it (a Word template, a cover: 0106). */
export interface CompiledBook {
  text: string;
  resources: string[];
  files?: { name: string; from: string }[];
  /** Where each document begins in it, by path (0182): for links to it. */
  anchors?: { [path: string]: string };
  /** Its documents' comments, where asked for (0999: a Word book with comments), each naming its document's anchor (`within`). */
  comments?: SentComment[];
  /** Where each of its documents begins, in its order (their anchors): each document's part runs to the next (0999). */
  parts?: string[];
}

/** A document's comments put into its Word render (0216), as the annotations feature gives them: bounded, as any request is. */
export const Comments = z.array(z.object({
  quote: z.object({ exact: z.string().min(1).max(20_000), prefix: z.string().max(200).optional(), suffix: z.string().max(200).optional() }).nullable(),
  by: z.string().max(200),
  text: z.string().max(20_000),
  highlightOnly: z.boolean().optional(),
  replies: z.array(z.object({ by: z.string().max(200), text: z.string().max(20_000), date: z.string().max(40).optional().catch(undefined) })).max(500),
  date: z.string().max(40).optional().catch(undefined),
  resolved: z.boolean().optional(),
})).max(2_000).optional();

/** A name as it is given for a file's author (0458): on one line, trimmed, not too long; empty where there is none. */
export function authorName(name: string | null | undefined): string {
  // Control characters are no part of a name, and XML 1.0 cannot hold most of them.
  return (name ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_AUTHOR);
}

/** What renders a path: a folder (ending in `/`: 0093) is compiled to Markdown, and rendered as that. */
const asRendered = (path: string): string => (path.endsWith('/') ? `${path === '/' ? '' : path}book.md` : path);

/** What a compiled folder's book is called (its output's name): the folder's name. */
export const bookName = (path: string): string => (path === '/' ? 'book' : path.replace(/\/$/, '').split('/').pop() || 'book');

/** How a render is made: by a renderer with no environment (0107), by an engine where code runs, or why not. */
/** Made here: by a renderer with no environment, or by an engine where code runs. */
type LocalRoute = { alone: Renderer } | { engine: NonNullable<ReturnType<Runner['rendererFor']>> };
/** Made here, or sent to another device (made here if none makes it, `here`: the device saving its battery, 0389), or why not. */
type RenderRoute = LocalRoute | { remote: true; here?: LocalRoute } | { why: string };

/** What one render was asked to compile (a folder: 0093) or put in (a document's comments, in Word: 0216). */
interface Asked {
  compile?: Json;
  comments?: readonly SentComment[];
  /** Rendered for another device (0368, step 4): by this device's own renderers only, with code only where it may. */
  served?: Served;
  /** The name to give as the author in what it makes, where that names none (0458): the person's who asked, if they chose to. */
  author?: string;
}

/** A render made for another device (0368, step 4): whether it may run code for that device, and when it no longer wants it. */
export interface Served {
  mayRunCode: boolean;
  /** Aborted once that device no longer wants it (1000 A11): stopped then, where no one else asked for it too. */
  signal?: AbortSignal;
}

/** A render listed: waiting its turn, or under way. */
interface Listed {
  state: RenderState;
  done: Promise<RenderState>;
  begun?: boolean;
  /** Aborted once no one wants it (1000 A11): it stops, and what it made, or that it stopped, is not kept. */
  stop: AbortController;
  /** How many want it: each device it is made for until it no longer does, a person here for good. */
  wanted: number;
}

/** What a render stopped as no one wants it any more says. */
const STOPPED = 'The render was stopped.';

/** One more wants a render: for good, or until `signal` is aborted. The last gone, it stops. */
function want(r: Listed, signal?: AbortSignal): void {
  r.wanted++;
  const gone = () => {
    if (!--r.wanted) r.stop.abort();
  };
  if (signal?.aborted) gone();
  else signal?.addEventListener('abort', gone, { once: true });
}

/**
 * Renders sent to another device of the workspace where this one cannot make them (0368, step 4): the host's, through
 * its peers.
 */
export interface RemoteRenders {
  /** Whether a device online now would render a document of this path's kind to `format` for this one. */
  can(path: string, format: RenderFormat): Promise<boolean>;
  /** The formats the devices online now would render a document of this path's kind to, for this one. */
  formats(path: string): Promise<RenderFormat[]>;
  /** Render it there, as it is now committed here, naming `author` where it names none (0458): what was made, and on which device; or why not. */
  render(path: string, format: RenderFormat, comments: readonly SentComment[], progress: (m: string) => void, signal: AbortSignal, author?: string): Promise<{ device: string; ok: boolean; message: string; log: string; output: Buffer | null } | { why: string | null }>;
}

export class Renders {
  private readonly current = new Map<string, Listed>();
  /** One render at a time per document. */
  private readonly queues = new Map<string, Promise<unknown>>();
  /** What renders came to, being written now. */
  private readonly keeping = new Set<Promise<void>>();
  private readonly closing = new AbortController();
  /** Renders where code runs, at once on this host: as many as its sessions. */
  private readonly engines = new Slots(() => this.o.runner.maxSessions);
  /** Renders with no environment (0107), at once on this host. */
  private readonly alone = new Slots(() => STANDALONE_RENDERS);

  constructor(private readonly o: {
    root: string;
    stateDir: string;
    runner: Runner;
    /** What components fetch when first needed (downloads.ts, 0625): offered when a render needs one (0135). */
    downloads: Downloads;
    /** Told once a render has finished, done or failed (0391: a long one is a notice). */
    finished?: (s: RenderState) => void;
    /** Write the document's open room, if it has one, to its file, and commit it. */
    flush(path: string): Promise<void>;
    /** What code rendering a document reads now: the commits, and the files that differ from them (0081). */
    madeFrom(path: string): Promise<MadeFrom>;
    /** A folder's documents joined, to compile it (0093: '' the top level) to a format, as `request` asks (0126: the feature's to read); a string says why not. */
    compile(folder: string, request: Json, format: RenderFormat): Promise<CompiledBook | string>;
    /**
     * A workspace file a renderer with no environment reads for a document
     * (0107): inside the workspace, not .git, through no link, not hidden from
     * the document's readers; null if not.
     */
    read(path: string, file: string): Promise<Buffer | null>;
    /** Where renderers run their WebAssembly, for a host that runs none (0300). */
    webAssembly?: WebAssemblyJobs;
    /** Which other device could render a file of this extension (`.md`) to `format`, where this one cannot, in words (0368); null: none. */
    elsewhere?: (extension: string, format: RenderFormat) => Promise<string | null>;
    /** Renders sent to another device that would make them for this one, where this one cannot (0368, step 4). */
    remote?: RemoteRenders;
    /** Whether the device saves its battery (0389): a render another device would make sent there first, made here if none does. */
    savingBattery?(): boolean;
    /** Links in what is about to be rendered, resolved by the components in use (0182: documents by their ids). */
    links?(of: { text: string; path: string | null; anchors: { [path: string]: string } }): Promise<RenderLinks>;
    /** The contributions of the components in use to a format's own point (0906: the callout kinds components add). */
    formatContributions?<T>(point: ContributionPoint<T>): Contributed<T>[];
    /** Blocks' drawings kept (0196, step 12): each block that has one is drawn in what is rendered. */
    drawings?: Drawings;
    /** The type a path's documents have (a folder's book is its `book.md`'s): its blocks drawn are read by its own parse. */
    typeFor?(path: string): DocumentType | undefined;
    log(m: string): void;
    /** How long past its time limit a render is given before it is given up (default GRACE_MS; the tests' is shorter). */
    graceMs?: number;
  }) {}

  /**
   * The drawings kept for the blocks of what is rendered, each with the name it has in scratch; and how many blocks of
   * a language drawn here have none (not drawn since they last changed: their text, the render says).
   */
  private async blockDrawings(path: string, joined: CompiledBook | null, whole: string | null): Promise<{ found: { drawing: RenderDrawing; from: string }[]; undrawn: number }> {
    const kept = this.o.drawings;
    if (!kept) return { found: [], undrawn: 0 };
    // Its blocks as its type reads them (a block of code in the language its format reads, 0428 §3: `semantics.code`),
    // not as Markdown's fences would be: a type with no such blocks has none drawn. A chunk that runs is run, not drawn.
    const type = this.o.typeFor?.(asRendered(path));
    const codeOf = type?.semantics?.code;
    if (!type || !codeOf) return { found: [], undrawn: 0 };
    // eslint-disable-next-line kuraa/read-not-absent -- render inputs and outputs only
    const text = joined ? joined.text : whole ?? (await readFile(resolve(this.o.root, path), 'utf8').catch(() => null));
    if (!text) return { found: [], undrawn: 0 };
    const blocks: { language: string; text: string }[] = [];
    type.parse(text).doc.descendants((node) => {
      const code = codeOf(node);
      if (code?.language && !code.run) blocks.push({ language: code.language, text: node.textContent });
      return !node.isTextblock;
    });
    if (!blocks.length) return { found: [], undrawn: 0 };
    const known = await kept.known();
    const found = new Map<string, { drawing: RenderDrawing; from: string }>();
    let undrawn = 0;
    for (const b of blocks) {
      if (!known.has(b.language)) continue;
      const t = renderDrawingText(b.text);
      const key = `${b.language}\n${t}`;
      if (found.has(key)) continue;
      const from = await kept.find(b.language, t);
      if (!from) {
        undrawn++;
        continue;
      }
      found.set(key, { drawing: { language: b.language, text: t, file: `drawings/${found.size + 1}.svg` }, from });
    }
    return { found: [...found.values()], undrawn };
  }

  private dir(path: string): string {
    return inState(this.o.stateDir, 'renders', hashing('sha1').update(path).digest('hex').slice(0, 20));
  }

  private outputFile(path: string, format: RenderFormat): string {
    return join(this.dir(path), `output.${format}`);
  }

  /** Why a document cannot be rendered where code runs, here and now, or null if it can. */
  private async engineUnavailable(path: string): Promise<string | null> {
    const { runner } = this.o;
    if (!runner.enabled) return runner.standaloneFor(asRendered(path), this.o.typeFor?.(asRendered(path))) ? 'This needs code to run, which is off on this host. Whoever runs the host can turn it on.' : 'Rendering is off on this host, as running code is off. Whoever runs the host can turn it on.';
    if (!runner.rendererFor(asRendered(path))) return 'Nothing on this host renders this kind of file.';
    const { environment } = await runner.describe();
    if (!environment?.available) return environment?.message ?? 'There is nowhere to render documents.';
    return null;
  }

  /**
   * How a format of a document is rendered (0107): by a renderer that needs no
   * environment, where one renders its kind and can make the format here,
   * unless it would rather an engine did (`prefersEngine`, asked once the input
   * is there) and one can; else by an engine, where code runs; else why not.
   */
  private async route(path: string, format: RenderFormat, input?: string, served?: Served): Promise<RenderRoute> {
    const here = await this.routeHere(path, format, input);
    // For another device: this one's own renderers only, never sent on; with code only for those it runs code for.
    if (served) return 'engine' in here && !served.mayRunCode ? { why: 'This device renders documents with code only for the devices it runs code for.' } : here;
    if (!('why' in here)) {
      // Saving battery (0389): sent to a device online that would make it, first; made here if none does.
      const local = here as LocalRoute;
      if (this.o.savingBattery?.() && this.o.remote && !path.endsWith('/') && (await this.o.remote.can(path, format).catch(() => false))) return { remote: true, here: local };
      return local;
    }
    // Not here: sent to a device online that would make it for this one (0368, step 4). Not a folder's book: its
    // documents are joined here, from this device's copies.
    if (this.o.remote && !path.endsWith('/') && (await this.o.remote.can(path, format).catch(() => false))) return { remote: true };
    if (!this.o.elsewhere) return here;
    // Not here: which other device of the workspace could (0368), said after why not.
    const there = await this.o.elsewhere(extensionOf(asRendered(path)), format).catch(() => null);
    return there ? { why: `${here.why} ${there}` } : here;
  }

  private async routeHere(path: string, format: RenderFormat, input?: string): Promise<RenderRoute> {
    const { runner } = this.o;
    const alone = runner.standaloneFor(asRendered(path), this.o.typeFor?.(asRendered(path)));
    const found = runner.rendererFor(asRendered(path));
    const engine = async () => (found?.renderer.formats.includes(format) && !(await this.engineUnavailable(path)) ? found : null);
    if (alone?.formats.includes(format)) {
      const cannot = await alone.unavailable(format);
      if (!cannot) {
        // Where code runs, as the host's Settings may ask (Render Markdown where code runs), or as the renderer would rather.
        const prefers = runner.renderWhereCodeRuns || (input && alone.prefersEngine ? await alone.prefersEngine({ input, format }).catch(() => null) : null);
        const e = prefers ? await engine() : null;
        return e ? { engine: e } : { alone };
      }
      const e = await engine();
      return e ? { engine: e } : { why: cannot };
    }
    // A format not Kuraa's own that nothing here renders it to (one a renderer elsewhere describes, 0196 step 9): said
    // as that, not as why code cannot run; Kuraa's own are said as before.
    const own = STANDARD_FORMATS.some((f) => f.id === format);
    if (!own && !found?.renderer.formats.includes(format)) return { why: `This document cannot be rendered to ${format}.` };
    const why = await this.engineUnavailable(path);
    if (why) return { why };
    return found?.renderer.formats.includes(format) ? { engine: found } : { why: `This document cannot be rendered to ${format}.` };
  }

  async info(path: string): Promise<RenderInfo> {
    const alone = this.o.runner.standaloneFor(asRendered(path), this.o.typeFor?.(asRendered(path)));
    const found = this.o.runner.rendererFor(asRendered(path));
    // And those a device online would make for this one (0368, step 4): Kuraa's own formats, as only those are described.
    const remote = this.o.remote && !path.endsWith('/') ? await this.o.remote.formats(path).catch(() => []) : [];
    const described = formatsOf([alone, found?.renderer, remote.length ? { formats: remote } : null]);
    const formats = described.map((f) => f.id);
    const renders: RenderState[] = [];
    for (const format of formats) {
      const live = this.current.get(`${path}\0${format}`);
      const saved = live?.state ?? (await this.saved(path, format));
      if (saved) renders.push(saved);
    }
    // Whether it can be rendered at all: to HTML, as for the page.
    const page = formats.length ? await this.route(path, 'html') : { why: 'Nothing on this host renders this kind of file.' };
    return { formats, described, unavailable: 'why' in page ? page.why : null, renders };
  }

  /** A format of a document, as people see it and its output is named and sent; null where nothing renders it to that. */
  formatInfo(path: string, format: RenderFormat): RenderFormatInfo | null {
    const alone = this.o.runner.standaloneFor(asRendered(path), this.o.typeFor?.(asRendered(path)));
    const found = this.o.runner.rendererFor(asRendered(path));
    return formatsOf([alone, found?.renderer]).find((f) => f.id === format) ?? null;
  }

  private async saved(path: string, format: RenderFormat): Promise<RenderState | null> {
    try {
      const state = JSON.parse(await readFile(join(this.dir(path), `${format}.json`), 'utf8')) as RenderState;
      if (state.output?.madeFrom !== undefined) {
        const made = checkMadeFrom(state.output.madeFrom);
        if (made) state.output.madeFrom = made;
        else delete state.output.madeFrom;
      }
      return state;
      // eslint-disable-next-line kuraa/read-not-absent -- render inputs and outputs only
    } catch {
      return null;
    }
  }

  /** What the latest output of a format was made from, if it says. */
  async madeFrom(path: string, format: RenderFormat): Promise<MadeFrom | null> {
    const live = this.current.get(`${path}\0${format}`);
    return (live?.state ?? (await this.saved(path, format)))?.output?.madeFrom ?? null;
  }

  /** The latest output of a format, if there is one. */
  async output(path: string, format: RenderFormat): Promise<Buffer | null> {
    try {
      return await readFile(this.outputFile(path, format));
      // eslint-disable-next-line kuraa/read-not-absent -- render inputs and outputs only
    } catch {
      return null;
    }
  }

  /** Whether any render is under way or waiting its turn here (0710: a server device runs on for it). */
  busy(): boolean {
    return this.current.size > 0;
  }

  /**
   * Render a document, or join its render in this format under way. Resolves once it has started; `done` when it has
   * finished. A document's Word render may put in its comments, as Word's (0216). `author`: the name its file gives as
   * its author where it names none (0458); joining a render under way, that render's.
   */
  async render(path: string, format: RenderFormat, person: PresenceUser | null, compile?: Json, comments?: readonly SentComment[], served?: Served, author?: string): Promise<{ state: RenderState; done: Promise<RenderState> }> {
    const by = person?.name ?? null;
    const key = `${path}\0${format}`;
    const under = this.current.get(key);
    // One waiting to run reads the document when it runs: joined. One that has begun may have read it before what was
    // asked for now was written (a style chosen as it renders): rendered again after it, in a render of its own.
    if (under && !under.begun && !under.stop.signal.aborted) {
      want(under, served?.signal);
      return under;
    }
    // Listed before anything is awaited: asked again meanwhile, it is this render that is joined, not a second one
    // started that would take the first's place (and the first, finishing, take away what the second was asked with).
    const now = new Date().toISOString();
    const state: RenderState = {
      path, format, state: 'rendering', message: 'Waiting to render…', progress: null, log: '', by,
      startedAt: now, finishedAt: null, output: null,
    };
    let finish!: (s: RenderState) => void;
    const entry: Listed = { state, done: new Promise<RenderState>((r) => (finish = r)), stop: new AbortController(), wanted: 0 };
    want(entry, served?.signal);
    this.current.set(key, entry);
    const over = () => {
      if (this.current.get(key) === entry) this.current.delete(key);
    };
    // What it was asked to compile (a folder: 0093) or put in (a document's comments, in Word: 0216): this render's own.
    const name = authorName(author);
    const asked: Asked = { ...(path.endsWith('/') ? { compile: compile ?? {} } : comments?.length ? { comments } : {}), ...(served ? { served } : {}), ...(name ? { author: name } : {}) };
    let route: RenderRoute;
    try {
      route = await this.route(path, format, undefined, served);
      state.output = (await this.saved(path, format))?.output ?? null;
    } catch (e) {
      over();
      finish(Object.assign(state, { state: 'failed' as const, message: (e as Error).message, finishedAt: now }));
      throw e;
    }
    if ('why' in route) {
      over();
      finish(Object.assign(state, { state: 'failed' as const, message: route.why, finishedAt: now }));
      return entry;
    }
    const job = (this.queues.get(path) ?? Promise.resolve()).then(() => {
      entry.begun = true;
      return this.run(state, person, asked, AbortSignal.any([this.closing.signal, entry.stop.signal]));
    });
    const done = job.then(() => state, (e: Error) => {
      Object.assign(state, { state: 'failed', message: e.message, finishedAt: new Date().toISOString(), progress: null });
      return state;
    }).then(async (s) => {
      // Kept, then no longer live: else, between the two, it is neither, and what it made from (or that it is done at
      // all) is asked of a file not yet written.
      // Stopped, no one wanting it: not kept, over what the last one came to.
      if (!entry.stop.signal.aborted) {
        const kept = this.keep(s).catch((e: Error) => this.o.log(`could not keep the render of ${path}: ${e.message}`));
        this.keeping.add(kept);
        await kept;
        this.keeping.delete(kept);
      }
      over();
      return s;
    });
    this.queues.set(path, done);
    void done.then((s) => {
      if (this.queues.get(path) === done) this.queues.delete(path);
      finish(s);
      try {
        if (!entry.stop.signal.aborted) this.o.finished?.(s);
      } catch (e) {
        this.o.log(`after the render of ${path}: ${(e as Error).message}`);
      }
    });
    return entry;
  }

  /**
   * A document in a form its renderer reads (0428 §4: the type's `interchange`, the renderer's `reads`): its file where
   * that is what it holds, or where the type gives none of them; else the text converted, in scratch, in a file of the
   * renderer's own kind.
   */
  private async asRead(path: string, input: string, whole: string | null, scratch: string, renderer: Renderer): Promise<{ input: string; text?: string }> {
    const asItIs = { input, ...(whole === null ? {} : { text: whole }) };
    const as = formRead(this.o.typeFor?.(path), renderer.reads);
    if (!as) return asItIs;
    const text = whole ?? (await readFile(input, 'utf8'));
    const converted = as(text);
    if (converted === text) return asItIs;
    const to = join(scratch, 'in', `${bookName(path)}${renderer.extensions[0] ?? ''}`);
    await mkdir(dirname(to), { recursive: true });
    // eslint-disable-next-line kuraa/write-whole -- the render's input, made afresh in its scratch folder, read once
    await writeFile(to, converted);
    return { input: to };
  }

  /**
   * A document's text with the documents it includes put in (1158), as they are now; null where it includes none. A
   * string in `missing` says which are not there, or are not for everyone who may read it.
   */
  private async whole(path: string): Promise<{ text: string | null; missing: string }> {
    // eslint-disable-next-line kuraa/read-not-absent -- render inputs and outputs only
    const text = await readFile(resolve(this.o.root, path), 'utf8').catch(() => null);
    if (text === null) return { text: null, missing: '' };
    const whole = await withIncludes(path, text, {
      typeOf: (p) => this.o.typeFor?.(p),
      read: async (p) => {
        await this.o.flush(p);
        return (await this.o.read(path, p))?.toString('utf8') ?? null;
      },
    });
    return { text: whole.text === text ? null : whole.text, missing: notIncludedText(whole.missing) };
  }

  /** The links in what is rendered, resolved (0182): a document's text as its file has it, or the book joined. */
  private async renderLinks(path: string, joined: CompiledBook | null, whole: string | null): Promise<RenderLinks> {
    if (!this.o.links) return {};
    // eslint-disable-next-line kuraa/read-not-absent -- render inputs and outputs only
    const text = joined ? joined.text : whole ?? (await readFile(resolve(this.o.root, path), 'utf8').catch(() => null));
    if (text === null || !text.includes('doc:')) return {};
    return this.o.links({ text, path: joined ? null : path, anchors: joined?.anchors ?? {} });
  }

  private async run(state: RenderState, person: PresenceUser | null, asked: Asked, wanted: AbortSignal): Promise<void> {
    const { path, format } = state;
    // No one wants it any more, rather than the host closing (which leaves what was made).
    const unwanted = () => wanted.aborted && !this.closing.signal.aborted;
    if (unwanted()) throw new Error(STOPPED);
    state.message = 'Rendering…';
    // A folder (0093): its documents joined, each as it is now, into one in scratch.
    const { compile } = asked;
    let joined: CompiledBook | null = null;
    if (compile !== undefined) {
      state.message = 'Putting the documents together…';
      const r = await this.o.compile(path === '/' ? '' : path.slice(0, -1), compile, format);
      if (typeof r === 'string') {
        Object.assign(state, { state: 'failed', message: r, finishedAt: new Date().toISOString(), progress: null });
        return;
      }
      joined = r;
      state.message = 'Rendering…';
    }
    // The document as it is now: what is being typed reaches the file (and a commit) first.
    if (!joined) await this.o.flush(path);
    const included = joined ? { text: null, missing: '' } : await this.whole(path);
    if (included.missing) {
      Object.assign(state, { state: 'failed', message: included.missing, finishedAt: new Date().toISOString(), progress: null });
      return;
    }
    const madeFrom = joined ? undefined : await this.o.madeFrom(path).catch((e: Error) => {
      this.o.log(`could not say what ${path} was rendered from: ${e.message}`);
      return undefined;
    });
    // Emptied, not made again: Podman on a Mac can take a folder removed and made again for one missing.
    // Another folder if what a render left there cannot be removed (0136): it never stops the next one.
    const scratch = await emptiedDir(inState(this.o.stateDir, 'run', 'render', hashing('sha1').update(path).digest('hex').slice(0, 12)));
    const progress = (m: string) => (state.progress = m);
    // Blocks drawn by block renderers (0196, step 12): their drawings kept here, put in scratch beside the document.
    const drawings = await this.blockDrawings(path, joined, included.text).catch((e: Error) => {
      this.o.log(`could not find the drawings of ${path}'s blocks: ${e.message}`);
      return { found: [], undrawn: 0 };
    });
    // A document's comments (0216): given to a renderer that takes them for the format (0242), which puts them into
    // what it makes as that format's own; the core knows no format's comments (0311: engine-r's Word fallback its own).
    // A book's (0999): its documents', where compile was asked for them, each in its document's part.
    const comments = joined ? (joined.comments?.length ? joined.comments : undefined) : asked.comments;
    /** The document to render: its file, or (a folder: 0093) the book joined in scratch, the workspace being read-only to the render and staying as it is. */
    const prepare = async (): Promise<string> => {
      if (drawings.found.length) {
        await mkdir(join(scratch, 'drawings'), { recursive: true });
        for (const d of drawings.found) await copyFile(d.from, join(scratch, d.drawing.file));
      }
      if (!joined) return resolve(this.o.root, path);
      const input = join(scratch, 'in', `${bookName(path)}.md`);
      await mkdir(dirname(input), { recursive: true });
      // eslint-disable-next-line kuraa/write-whole -- the render's input, made afresh in its scratch folder, read once
      await writeFile(input, joined.text);
      // Beside it, by the names its header gives them: a Word template, a cover (0106).
      for (const f of joined.files ?? []) await copyFile(f.from, join(scratch, 'in', f.name));
      return input;
    };
    // Links the components in use resolve (0182: a document by its id): to its section of a book, else its words alone.
    const links = await this.renderLinks(path, joined, included.text).catch((e: Error) => {
      this.o.log(`could not resolve the links in ${path}: ${e.message}`);
      return {};
    });
    // The workspace's own bibliography (0195), read with every document: its header names none.
    // Not where the file is still what that path held before it was a bibliography: Pandoc could not read it.
    const own = resolve(this.o.root, WORKSPACE_BIBLIOGRAPHY);
    // eslint-disable-next-line kuraa/read-not-absent -- render inputs and outputs only
    const isBibliography = (await lstat(own).catch(() => null))?.isFile() && !isFormerLibraryChoice(await readFile(own, 'utf8').catch(() => null));
    const bibliography = isBibliography ? { bibliography: [own] } : {};
    let tools: ReturnType<Runner['renderTools']> | null = null;
    let release: (() => void) | null = null;
    try {
      let result: RenderResult;
      let input = await prepare();
      let route = await this.route(path, format, input, asked.served);
      // A renderer that reads a form the document's type gives (0428 §4) is given it as that, where its type writes it
      // otherwise (the book joined is already what its joiner made it).
      let text: { text?: string } = {};
      if ('alone' in route && !joined) ({ input, ...text } = await this.asRead(path, input, included.text, scratch, route.alone));
      // Saving battery (0389): another device's first; where none makes it, here, as ever.
      let first: Awaited<ReturnType<RemoteRenders['render']>> | null = null;
      if ('remote' in route && route.here) {
        const got = await this.o.remote!.render(path, format, comments ?? [], progress, wanted, asked.author);
        if ('why' in got) {
          route = route.here;
          progress('Rendering here…');
        } else first = got;
      }
      const renderer = 'alone' in route ? route.alone : 'engine' in route ? route.engine.renderer : null;
      // Sent elsewhere, the comments go with it: what renders it there puts them in, or says it did not.
      const takes = !!comments?.length && (!!renderer?.takesComments?.includes(format) || 'remote' in route);
      /** What another device made (0368, step 4): its bytes, kept here as if made here. */
      let made: Buffer | null = null;
      const resources = joined ? { resources: joined.resources } : {};
      // The person exporting, to name as its author (0458): given to a renderer that does for the format, as comments
      // are; what another makes is left as it made it (1000 M5: the core knows no format's insides).
      const author = asked.author && renderer?.takesAuthor?.includes(format) ? { author: asked.author } : {};
      const extra = { ...resources, ...(Object.keys(links).length ? { links } : {}), ...bibliography, ...(drawings.found.length ? { drawings: drawings.found.map((d) => d.drawing) } : {}), ...(takes ? { comments: [...comments!], ...(joined?.parts ? { parts: joined.parts } : {}) } : {}), ...author };
      if (!('why' in route) && !('remote' in route)) {
        // So many at a time on this host, whatever the document (0106): where code runs, each is a process with the
        // memory a session has, as many as the host runs sessions; with no environment, each a worker in the host's own.
        release = await ('alone' in route ? this.alone : this.engines).take(wanted, () => progress('Waiting for another render…'));
        state.progress = null;
      }
      if ('why' in route) result = { ok: false, message: route.why, log: '' };
      else if ('remote' in route) {
        // Made on another device (0368, step 4), from what this one committed (flushed above).
        const got = first ?? (await this.o.remote!.render(path, format, comments ?? [], progress, wanted, asked.author));
        if ('why' in got) {
          const who = await this.o.elsewhere?.(extensionOf(asRendered(path)), format).catch(() => null);
          result = { ok: false, message: [got.why ?? 'No other device would render it now.', who].filter(Boolean).join(' '), log: '' };
        } else {
          made = got.output;
          result = { ok: got.ok && !!made, message: `${got.message} Rendered on ${got.device}.`.trim(), log: got.log };
        }
      } else if ('alone' in route) {
        // Rendered with no environment (0107): given what it reads, as the host lets it have it.
        const r = route.alone;
        result = await this.backstop(0, wanted, (signal) => r.render({
          scratch,
          workspace: this.o.root,
          read: (file) => this.o.read(asRendered(path), file),
          timeLimitMs: this.o.runner.renderTimeLimitMs,
          signal,
          log: (m) => this.o.log(`${r.id} render: ${m}`),
          status: progress,
          ...(this.o.webAssembly ? { webAssembly: this.o.webAssembly } : {}),
          // A format's own points' contributions (0906: the callout kinds components add), as the host gathers them.
          contributions: (point) => this.o.formatContributions?.(point) ?? [],
        }, { input, ...text, format, ...extra }));
      } else {
        const found = route.engine;
        tools = this.o.runner.renderTools(person && person.email ? person : null, progress);
        const added: string[] = [];
        for (let round = 0; ; round++) {
          const from = round ? await prepare() : input;
          const used = tools;
          const made = await this.backstop(BUILDING_MS, wanted, async (signal) => found.renderer.render(await this.o.runner.renderContext(found.engine, scratch, signal, progress, used, asRendered(path)), { input: from, format, ...extra }));
          result = made;
          if (made.ok || made.givenUp || round >= MAX_REPAIRS || wanted.aborted) break;
          // Parts its tools lacked (LaTeX packages): added, then rendered again.
          const repair = await tools.repair(result.log);
          if (!repair) break;
          if (!repair.ok) {
            result = { ...result, message: `${result.message} ${repair.message}` };
            break;
          }
          added.push(...repair.added);
          progress('Rendering again…');
          await emptyDir(scratch);
        }
        if (added.length) result = { ...result, message: `${result.message} Added ${added.join(', ')} to this computer for it.` };
      }
      if (result.ok && drawings.undrawn) {
        const n = drawings.undrawn;
        result = { ...result, message: `${result.message} ${n === 1 ? 'A block is' : `${n} blocks are`} shown as ${n === 1 ? 'its' : 'their'} text: ${n === 1 ? 'it has' : 'they have'} not been drawn since ${n === 1 ? 'it' : 'they'} last changed. Open the document to draw ${n === 1 ? 'it' : 'them'}, then render it again.` };
      }
      state.needs = result.needs ? (this.o.downloads.offer(result.needs.tool) ?? this.o.runner.toolOffer(result.needs.tool)) : null;
      state.log = result.log.length > MAX_LOG ? `…\n${result.log.slice(-MAX_LOG)}` : result.log;
      const put = takes ? result.comments : undefined;
      // Asked for, but what rendered it puts comments into no format: said, not left to be found missing.
      // A book asked for with its documents' comments (0999), and they have none: said too.
      const without = result.ok && comments?.length && !takes && !renderer?.takesComments?.length ? ' Without its comments: what rendered it puts none in.'
        : result.ok && joined?.comments && !joined.comments.length ? ' No comments to put in.' : '';
      state.message = result.ok && put ? `${result.message} ${Renders.said(put)}` : `${result.message}${without}`;
      // Stopped, though it was made all the same: thrown away.
      if (unwanted()) throw new Error(STOPPED);
      if (result.ok && (made || result.output)) {
        const bytes = made ?? (await readOutput(scratch, result.output!));
        if (!bytes) {
          state.state = 'failed';
          state.message = 'The render finished, but what it made could not be read.';
        } else {
          await mkdir(this.dir(path), { recursive: true });
          const file = this.outputFile(path, format);
          await writeAtomic(file, bytes);
          state.state = 'done';
          state.output = { at: new Date().toISOString(), size: bytes.length, ...(madeFrom ? { madeFrom } : {}) };
        }
      } else state.state = 'failed';
    } finally {
      tools?.release();
      release?.();
      state.progress = null;
      state.finishedAt = new Date().toISOString();
      await emptyDir(scratch).catch(() => undefined);
    }
  }

  /**
   * A renderer's render, given up if it has not finished a while past the host's time limit (0106): the contract asks
   * a renderer to stop at the limit, and one that does not, or never settles, keeps no document's renders waiting for
   * ever. The signal it was given is aborted then, to end what it started. `beyond`: what may take longer besides
   * (building an environment and adding to tools, where code runs, which the limit does not count).
   */
  private async backstop(beyond: number, wanted: AbortSignal, render: (signal: AbortSignal) => Promise<RenderResult>): Promise<RenderResult & { givenUp?: true }> {
    const limit = this.o.runner.renderTimeLimitMs;
    const stop = new AbortController();
    let timer: NodeJS.Timeout | undefined;
    const givenUp = new Promise<RenderResult & { givenUp: true }>((resolve) => {
      timer = setTimeout(() => {
        stop.abort();
        resolve({ ok: false, message: `The render took longer than this host allows (${span(limit)}) and was stopped.`, log: '', givenUp: true });
      }, limit + (this.o.graceMs ?? GRACE_MS) + beyond);
      timer.unref();
    });
    try {
      return await Promise.race([render(AbortSignal.any([wanted, stop.signal])), givenUp]);
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * What a Word render with comments says of them (0216): how many there are, and how many are at the start; a book's
   * (0999), how many are at the start of their documents, and how many were left out.
   */
  private static said(c: { placed: number; atStart: number; leftOut?: number }): string {
    const n = (k: number) => `${k} ${k === 1 ? 'comment' : 'comments'}`;
    const out = c.leftOut ? ` ${n(c.leftOut)} left out: ${c.leftOut === 1 ? 'its words are' : 'their words are'} not in the book.` : '';
    if (!c.placed && !c.atStart) return `No comments to put in.${out}`;
    const start = c.leftOut !== undefined ? ` (${c.atStart} on a whole document, at its start)` : ` (${c.atStart} at the start: on the whole document, or their words not found)`;
    return `With ${n(c.placed + c.atStart)}${c.atStart ? start : ''}.${out}`;
  }

  private async keep(state: RenderState): Promise<void> {
    await mkdir(this.dir(state.path), { recursive: true });
    // Whole or not at all (writeAtomic, synced before it is renamed): a torn write left it unreadable, and the output
    // it names forgotten (saved() said null).
    await writeAtomic(join(this.dir(state.path), `${state.format}.json`), JSON.stringify(state));
  }

  /** Stops what is rendering, and waits for what a render already done came to to be written: else, said to be done, it would be forgotten at the next start. */
  async close(): Promise<void> {
    this.closing.abort();
    await Promise.all(this.keeping);
  }
}

/**
 * A file a render's process made, inside scratch: only through real folders (not
 * links it may have left), and only a plain file of a sensible size. Null if not.
 */
export async function readOutput(scratch: string, relative: string): Promise<Buffer | null> {
  const parts = posix.normalize(relative).split('/');
  if (!parts.length || parts.some((p) => !p || p === '.' || p === '..')) return null;
  let at = scratch;
  for (const dir of parts.slice(0, -1)) {
    at = join(at, dir);
    // eslint-disable-next-line kuraa/read-not-absent -- render outputs only
    const st = await lstat(at).catch(() => null);
    if (!st?.isDirectory()) return null;
  }
  const file = join(at, parts[parts.length - 1]!);
  try {
    if (process.platform === 'win32' && !(await lstat(file)).isFile()) return null;
    const handle = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    try {
      const st = await handle.stat();
      if (!st.isFile() || st.size > MAX_OUTPUT) return null;
      return await handle.readFile();
    } finally {
      await handle.close();
    }
    // eslint-disable-next-line kuraa/read-not-absent -- render outputs only
  } catch {
    return null;
  }
}
