// The contract for running code, as components.
//
// The host knows no language and no place to run code. Both come from components,
// which the operator loads and turns on with flags:
//
//   Engine       a language: how to run its code and report what it produced
//                (engine-r: R through evaluate, as knitr does)
//   Environment  a place processes run, and what they may touch there
//                (env-podman: a locked-down container; others could run them
//                on this computer, or on a remote server)
//   Tool         a toolchain those processes may use, downloaded on request and
//                kept once per computer (tool-tinytex: TeX, for PDFs with LaTeX)
//   Sync         a place the workspace keeps a copy and syncs with, beyond its
//                own devices (sync-git: the online copy). Not about running
//                code, but loaded the same way, so it lives in this contract.
//   ReferenceSource  a place outside the workspace a person keeps what they
//                cite, reached with their own credential (references-zotero:
//                Zotero, by an API key; decision 0177). Loaded the same way.
//   Device       what a person reads, writes or records on away from Kuraa,
//                reached with their own pairing (device-remarkable: a
//                reMarkable, through its cloud; decision 0181). Loaded the same way.
//
// The two never know each other's implementation. They meet only through this
// contract: an engine asks the environment it is given to start a process
// (StartRequest: a command, the folders it needs, a Policy, and optionally how
// to provision a container), and gets back a running process (SandboxProcess:
// its streams, how to interrupt or end it, and how its paths look from inside).
//
// People using the app are trusted with document content only, so the policy
// matters: an environment says whether it enforces it (`sandboxed`), and a host
// uses one that does not only if its operator says so (--allow-unsandboxed).
//
// A component module exports a RunComponent, with engines, environments, tools,
// or several: `export default defineRunComponent({ name, engines, environments })`. The host
// refuses a component whose apiVersion differs from RUN_API_VERSION.
import { basename, delimiter, join, posix, win32 } from 'node:path';
import which from 'which';
import type { Readable, Writable } from 'node:stream';
import type { Acknowledgment } from '@kuraa/kernel';

export type { Acknowledgment, AcknowledgmentGroup } from '@kuraa/kernel';

/** One piece of a chunk's output, in the order it was produced (the session keeps them, its model says so). */
export type ChunkOutput =
  | { type: 'text'; text: string }
  | { type: 'message'; text: string }
  | { type: 'warning'; text: string }
  | { type: 'error'; text: string }
  | { type: 'note'; text: string }
  | { type: 'image'; mime: string; data: string; width: number; height: number }
  | { type: 'table'; columns: string[]; types: string[]; data: string[][]; rownames: string[] | null; nrow: number; ncol: number };

/**
 * Which chunk a run belongs to. Chunks have no ids in the file, so a client
 * matches outputs to chunks by label, then by code, then by position.
 */
export interface ChunkRef {
  /** The chunk's label, if it has one. */
  label: string | null;
  /** Position among the document's runnable chunks. */
  index: number;
  /** hashText of the chunk's code when it ran. */
  codeHash: string;
  /** Only part of the chunk ran (a line or a selection). */
  partial?: boolean;
}

export type RunState = 'queued' | 'running' | 'done' | 'failed' | 'interrupted' | 'cancelled';

/**
 * A chunk's run as a session remembers it. A session's steps, in the order they
 * ran, say what it holds: which version of which chunk it has run.
 */
export interface RunStep {
  label: string | null;
  index: number;
  codeHash: string;
  /** The whole chunk ran, without an error. */
  complete: boolean;
}

/** What a run's outputs were computed from: what its session had run before it. */
export interface RunBasis {
  /** The session it ran in. */
  session: string;
  steps: RunStep[];
}

/**
 * What an output was made from (0081): the commit of each history its code could read, and the files it
 * could read that differed from them. Enough to put those files together again, as they were.
 */
export interface MadeFrom {
  /** The workspace's own branch, at the commit it was on (null: none yet). */
  commit: string | null;
  /** Each space its code could read (0066), with the commit it was read at. */
  spaces: { id: string; commit: string }[];
  /** Files its code could read that differed from those commits (edited, new or taken away): the first 50. */
  uncommitted: string[];
  /** How many more there were. */
  more?: number;
}

export interface RunRecord {
  id: string;
  path: string;
  chunk: ChunkRef;
  /** The engine that ran it, by id (absent on runs from older hosts). */
  engine?: string;
  /** What its session had run before it (absent on runs that never started, or from older hosts). */
  basis?: RunBasis;
  /** What its code could read, as it ran (0081; absent on runs that never started, or from older hosts). */
  madeFrom?: MadeFrom;
  state: RunState;
  outputs: ChunkOutput[];
  by: { name: string; color: string };
  /** The device of the workspace it ran on, when that is another device than the one showing it (0058). */
  device?: string;
  queuedAt: string;
  finishedAt: string | null;
  ms: number | null;
}

const MADE_HASH = /^[0-9a-f]{40}([0-9a-f]{24})?$/;
const MADE_SPACE = /^[0-9a-f]{32}$/;
/** The most files with changes not yet committed that a record names (MadeFrom.uncommitted). */
export const MADE_FROM_NAMED = 50;

/** What an output was made from (0081), read back from a file or another device: its shape checked, or null. @since 3.1 */
export function checkMadeFrom(v: unknown): MadeFrom | null {
  if (!v || typeof v !== 'object') return null;
  const m = v as Record<string, unknown>;
  if (m.commit !== null && !(typeof m.commit === 'string' && MADE_HASH.test(m.commit))) return null;
  if (!Array.isArray(m.spaces) || !Array.isArray(m.uncommitted)) return null;
  const spaces: MadeFrom['spaces'] = [];
  for (const s of m.spaces as Record<string, unknown>[]) {
    if (!s || typeof s !== 'object' || typeof s.id !== 'string' || !MADE_SPACE.test(s.id) || typeof s.commit !== 'string' || !MADE_HASH.test(s.commit)) return null;
    spaces.push({ id: s.id, commit: s.commit });
  }
  const uncommitted = (m.uncommitted as unknown[]).filter((p): p is string => typeof p === 'string');
  if (uncommitted.length !== m.uncommitted.length || uncommitted.length > MADE_FROM_NAMED) return null;
  const more = typeof m.more === 'number' && Number.isInteger(m.more) && m.more > 0 ? m.more : undefined;
  return { commit: m.commit as string | null, spaces, uncommitted, ...(more ? { more } : {}) };
}

export { readWorkspaceFile, readWorkspaceFileSync, writeWorkspaceFile } from './workspace-files.js';
export { emptiedDir, emptyDir } from './scratch.js';
export { APT_UPDATE } from './apt.js';

/**
 * The run contract's major version: bumped whenever it changes incompatibly, and a component written for another is
 * refused. 3 since 0298: what a component asks the person for (a key, a pairing, a token) is declared one way by every
 * kind (`CredentialDeclaration`), the core keeping it, sharing it and showing it in Settings; a reference source's,
 * device's and voice's own `connect`, `pair`, `pairing`, `reach` and `travels` go. 2 since 0242: a device draws a
 * document's comments and writes where it came from into what it is sent. Members marked `@since 1.n` or `2.n` were
 * added before 3 and are all there.
 */
export const RUN_API_VERSION = 3;
/**
 * The run contract's minor version (0196; RUN_API_VERSION is its major): bumped by what is added, each addition
 * marked `@since 3.n`. A component written for 3.n (`defineRunComponent` stamps the kit's) is refused by a host whose
 * minor is older. What was 2.1 to 2.3 is in 3.0: a device's pages and its marks where they lie (0251, 0252), voices
 * (0254), WebAssembly run elsewhere and a renderer's `webAssembly` (0300). 3.0 has `acknowledges` too. 3.1 (0319): a
 run's record (`RunRecord`, from the session's model) and the core's `runs` service, for the component that shares runs
 between devices.
 */
export const RUN_API_MINOR = 1;

/**
 * The id of a tool, a sync, a renderer, a reference source, a device or a voice source: it names folders, files and
 * the API's paths.
 * One of Kuraa's own is lower-case letters, digits and dashes ('zotero'); one from elsewhere is its publisher's, a
 * dot, and its own (0196: 'acme.mendeley'), so that components nobody coordinated do not take each other's ids.
 */
export const RUN_ID = /^[a-z0-9][a-z0-9-]{0,40}(?:\.[a-z0-9][a-z0-9-]{0,40})?$/;

// ---------------------------------------------------------------------------
// Policy: what a process may touch. Sandboxed environments enforce it.

export interface Policy {
  /** How the process sees the workspace; 'none' for helpers that must not see it (package installers). */
  workspace: 'read-only' | 'read-write' | 'none';
  /** Whether it may use the network. */
  network: boolean;
  /** Memory limit, e.g. '4g'. */
  memory: string;
  /** CPU limit, in CPUs. */
  cpus: number;
  /** Most processes it may run at once. */
  pids: number;
  /**
   * The most it may write to the folders it writes (scratch, and any private
   * temporary space), e.g. '2g': the computer's disk is not its to fill. Folders
   * an engine mounts read-write for itself (a package cache) and a workspace the
   * operator lets it write are not counted. An environment past it ends the
   * process, saying why (SandboxProcess.exited's reason).
   */
  disk: string;
  /**
   * Workspace paths it must not see at all. `.git` by default: code that could
   * write a git hook there would escape the sandbox the next time git runs.
   */
  hide: string[];
}

export const DEFAULT_POLICY: Policy = { workspace: 'read-only', network: false, memory: '4g', cpus: 2, pids: 512, disk: '2g', hide: ['.git'] };

// ---------------------------------------------------------------------------
// Environments

/**
 * The three folders a process gets, as it sees them, and how to translate. On
 * the host they are the workspace, a scratch folder (writable: plots, temporary
 * files), and the engine's files (read-only: a driver script). An environment
 * makes them, and any further mounts, visible to the process at the paths it
 * reports, with the access asked for. One that runs processes elsewhere (a
 * remote server) copies or syncs them; what the process writes to scratch must
 * be back on the host by the time the process reports it (the engine reads
 * plots from there).
 */
export interface PathView {
  workspace: string;
  scratch: string;
  files: string;
  /** A host path inside one of the three folders, as the process sees it. */
  inside(hostPath: string): string;
  /** A path the process gave, as a host path (to read what it wrote to scratch). */
  outside(insidePath: string): string;
}

/** A further host folder the process sees, at a fixed path inside (a package library, say). */
export interface Mount {
  host: string;
  inside: string;
  access: 'read-only' | 'read-write';
}

/**
 * How to provision a container with what an engine's command needs (R and its
 * packages, say). Environments that run containers build it; others ignore it
 * and must already have the program.
 */
export interface ImageRecipe {
  /** A Containerfile. */
  containerfile: string;
  /** Files to put next to it (the build context), by name. */
  context?: Record<string, string>;
}

export interface StartRequest {
  /** A short name, for logs and container names. */
  name: string;
  /** Host folders: see PathView. */
  workspace: string;
  scratch: string;
  files: string;
  /** Further folders, e.g. a package library and cache. */
  mounts?: Mount[];
  policy: Policy;
  /**
   * The command, built once the environment's view of the paths is known.
   * argv[0] is a program name the environment resolves (on its PATH).
   */
  command(view: PathView): { argv: string[]; cwd: string; env?: Record<string, string> };
  /** How to provision a container for the command, for environments that use containers. */
  image?: ImageRecipe;
  log(message: string): void;
  /** Progress the user should see, e.g. while an image builds. */
  status(message: string): void;
  /**
   * Aborted when the process is no longer wanted while the environment is still
   * starting it (its session was stopped, the host is closing): what was begun
   * for it alone (building an image nobody else waits for) is ended, and
   * start() rejects. Once started, the process is ended through its own kill().
   */
  signal?: AbortSignal;
}

export interface SandboxProcess {
  /** May fail once the process has ended (EPIPE); an environment keeps such errors from crashing the host. */
  stdin: Writable;
  stdout: Readable;
  stderr: Readable;
  view: PathView;
  /** Ask the running code to stop (SIGINT). The process should survive it. */
  interrupt(): void;
  /** End the process. */
  kill(): void;
  /**
   * Resolves once the process has ended and what it wrote to stdout and stderr
   * has been read. Never rejects. `reason` says, for people, why the environment
   * ended it, if it did (it went past a limit of the policy).
   */
  exited: Promise<{ code: number | null; signal: string | null; reason?: string }>;
}

export interface EnvironmentStatus {
  available: boolean;
  /** What to tell the user: why it is unavailable, or what it is. */
  message: string;
  /**
   * The architecture its processes run on, as `uname -m` names it ('x86_64',
   * 'aarch64'), if it knows: a tool is installed for it, and used only there.
   */
  arch?: string;
}

/** A place processes run. Engines start every process through one; see the top of this file. */
export interface Environment {
  id: string;
  /** Where code runs, as a phrase: 'in a Podman container'. */
  label: string;
  /** A sentence on what it is and what it shields (the Components panel). */
  description?: string;
  /**
   * Whether it enforces the Policy, keeping code away from the computer the
   * host runs on. A host uses one that does not only with --allow-unsandboxed.
   */
  sandboxed: boolean;
  /** Whether it can run processes now, and what to tell people (why not, or what it is). */
  check(options: unknown): Promise<EnvironmentStatus>;
  /** Start a process. `options` are the operator's, for this environment. */
  start(req: StartRequest, options: unknown): Promise<SandboxProcess>;
}

// ---------------------------------------------------------------------------
// Engines

/** What the host gives an engine for one workspace: its sessions and its package manager both get this. */
export interface ComponentContext {
  /** Where its processes run: start every one through this. */
  environment: Environment;
  /** The operator's options for the environment, to pass to its start(). */
  environmentOptions: unknown;
  /** The workspace, on the host. */
  workspace: string;
  /** The engine's files for this workspace (read-only to its processes): see PathView. */
  files: string;
  /** The engine's own folder on the host, shared by every workspace (a package cache, say). */
  dataDir: string;
  /** A stable short id for the workspace, for per-workspace things kept in dataDir. */
  workspaceKey: string;
  /** What the workspace's processes may touch, as the operator allows. */
  policy: Policy;
  /**
   * What the workspace asks of this engine (its section of .kuraa/run.json).
   * Unvalidated, and written by people the host does not trust: check it before
   * it reaches a command, a Containerfile or a path.
   */
  requirements: unknown;
  /** The operator's options for this engine. */
  options: unknown;
  /**
   * Whether people here may install packages (the host's --allow-installs).
   * What a workspace's requirements would have fetched from the network (packages
   * in its image, say) is taken only then: elsewhere, refuse what asks for it.
   */
  allowInstalls?: boolean;
  /** Aborted when the host closes: pass it on to start(), and end what was started. */
  signal?: AbortSignal;
  log(message: string): void;
  /** Progress people should see. */
  status(message: string): void;
}

export interface EngineContext extends ComponentContext {
  /** The session's scratch folder on the host (writable by its processes): see PathView. */
  scratch: string;
  /** Install packages for the workspace (the host checks it is allowed, and runs one install at a time). */
  install(refs: string[]): Promise<PackageResult>;
  /** Remove packages from the workspace's library. */
  remove(names: string[]): Promise<PackageResult>;
  /** Packages the session loaded from the environment itself (not the workspace's library), to record. */
  usedFromEnvironment(packages: { name: string; version: string }[]): void;
}

export interface RunRequest {
  id: string;
  code: string;
  /** The chunk header, e.g. `r label, fig.width = 6`. */
  header: string;
  /** The document's folder, on the host. */
  dir: string;
}

export interface RunResult {
  outputs: ChunkOutput[];
  interrupted: boolean;
}

/**
 * A running session. The host calls run() one request at a time, and may call
 * interrupt() or stop() at any moment, also while the session is still starting:
 * stop() then must keep its process from starting at all. A session that cannot
 * start rejects `ready` and resolves `ended`.
 */
export interface EngineSession {
  /** Resolves once the session can run code, with a description (e.g. the R version). */
  ready: Promise<string>;
  /**
   * Run code. What the code produced is untrusted: an engine passes on only
   * outputs it has checked, and reads files the process names only inside scratch.
   *
   * It settles, whatever happens: once the session has been stopped (stop()) or
   * has ended by itself, a run under way resolves (interrupted, with what it had)
   * or rejects, saying why, at once. A host waits only a short while for it then
   * before it gives the run up as failed and runs the document's next.
   */
  run(req: RunRequest): Promise<RunResult>;
  interrupt(): void;
  stop(): Promise<void>;
  /** Resolves when the session ends by itself (it exited, or crashed), with why. */
  ended: Promise<string>;
}

export interface Engine {
  id: string;
  label: string;
  /** A sentence on what it does (the Components panel). */
  description?: string;
  /** Chunk engine names it runs, as in a knitr header: ['r']. */
  handles: string[];
  open(ctx: EngineContext): EngineSession;
  /** If the engine manages packages for a workspace. */
  packages?: PackageManager;
  /** If the engine renders documents (R: R Markdown and Markdown, to HTML, Word and PDF). */
  render?: DocumentRenderer;
}

// ---------------------------------------------------------------------------
// Rendering documents: a whole document to a file people read elsewhere (knitting).
// Like a run, a render's processes start through the environment, with the
// workspace read-only and no network, whatever the workspace asks for.

/**
 * A format a document is rendered to, by its id: one of Kuraa's own (`STANDARD_FORMATS`: 'html', 'docx', 'pdf',
 * 'epub'), or one a renderer describes (`describes`; 0196, step 9), its id its publisher's (`acme.slides`).
 */
export type RenderFormat = string;

/** A format as people see it and as its output is named and sent (0196, step 9). @since 1.2 */
export interface RenderFormatInfo {
  id: RenderFormat;
  /** What people call it: 'Word', 'Slides'. */
  label: string;
  /** Its output's file extension, with the dot: '.docx'. */
  extension: string;
  /** Its output's media type: 'application/pdf'. One that is HTML is shown, opened alone, with nothing it may run. */
  mediaType: string;
}

/** Kuraa's own formats: their names and their outputs'. @since 1.2 */
export const STANDARD_FORMATS: readonly RenderFormatInfo[] = [
  { id: 'html', label: 'HTML', extension: '.html', mediaType: 'text/html; charset=utf-8' },
  { id: 'docx', label: 'Word', extension: '.docx', mediaType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  { id: 'pdf', label: 'PDF', extension: '.pdf', mediaType: 'application/pdf' },
  { id: 'epub', label: 'EPUB', extension: '.epub', mediaType: 'application/epub+zip' },
];

export interface RenderContext extends ComponentContext {
  /**
   * An empty folder on the host for this render, writable by its processes
   * (see PathView): intermediate files and the output go here, never into the
   * workspace.
   */
  scratch: string;
  /**
   * The longest its processes may run once started, in ms (building an image
   * does not count): past it, the renderer ends them and says so. A host gives
   * up a render that goes on well past it (and past what building may take),
   * aborting `signal`.
   */
  timeLimitMs: number;
  /** Aborted when the render is no longer wanted (the host is closing, or gave it up): end its processes. */
  signal: AbortSignal;
  /**
   * Tools this render may use (TeX, say): see Tool. Absent on a host that offers
   * none. Parts a tool lacks (read from the log of a failed render) are the
   * host's to add: it renders again once they are there.
   */
  tools?: RenderTools;
}

/** Tools for one render. */
export interface RenderTools {
  /**
   * Use a tool in this render: the mounts, PATH and environment variables its
   * processes need, or why it cannot be used. Adds the parts the workspace
   * records first, where the host allows it.
   */
  use(id: string): Promise<ToolUse>;
}

export type ToolUse =
  | {
    ok: true;
    /** Read-only. */
    mounts: Mount[];
    /** Folders inside, to put first on PATH. */
    path: string[];
    env: Record<string, string>;
  }
  | {
    ok: false;
    /** Why not, in plain words. */
    reason: string;
    /**
     * People here may download it (installs are allowed, it exists for this
     * architecture): a renderer then answers with `needs` rather than make do
     * without it.
     */
    canDownload: boolean;
  };

/**
 * Links the host resolved for a render (0182: a document by its id, `doc:k7f3q2`), by their address as
 * written: where each goes (`#…`, a section of a book joined from several), or null for its words alone;
 * and, for one whose text is its address (an autolink), the text it reads as (null: as written).
 */
export type RenderLinks = { [href: string]: { to: string | null; text: string | null } };

/** A string as Lua writes one: in double quotes, its backslashes, quotes and control characters escaped. */
function luaString(s: string): string {
  return `"${s.replace(/[\\"]/g, (c) => `\\${c}`).replace(/[\u0000-\u001f\u007f]/g, (c) => `\\${c.charCodeAt(0)}`)}"`;
}

/**
 * Links a host resolved (RenderLinks), as a pandoc Lua filter that does what pandoc.wasm's render does with them
 * (0182): for renderers whose pandoc runs elsewhere (R Markdown, through rmarkdown). A link whose address is one of
 * them goes where it says, or is its words alone; one whose words are its address reads as the text given; an
 * autolink pandoc read as raw HTML (`<doc:…>`, a scheme it does not know) as the link it is.
 */
export function linksLuaFilter(links: RenderLinks): string {
  const entries = Object.entries(links).map(([href, l]) => `  [${luaString(href)}] = { to = ${l.to === null ? 'nil' : luaString(l.to)}, text = ${l.text === null ? 'nil' : luaString(l.text)} },`);
  return `-- Links resolved by Kuraa for this render (0182).
local links = {
${entries.join('\n')}
}

local function words(text)
  local out = {}
  for w in text:gmatch('%S+') do
    if #out > 0 then out[#out + 1] = pandoc.Space() end
    out[#out + 1] = pandoc.Str(w)
  end
  return out
end

local function resolved(target, content)
  local to = links[target]
  if not to then return nil end
  if to.text and pandoc.utils.stringify(content) == target then content = words(to.text) end
  if not to.to then return content end
  return pandoc.Link(content, to.to)
end

function Link(el)
  if not links[el.target] then return nil end
  local out = resolved(el.target, el.content)
  if out and out.t == 'Link' then
    el.content = out.content
    el.target = out.target
    return el
  end
  return out
end

function RawInline(el)
  if el.format ~= 'html' then return nil end
  local href = el.text:match('^<([^<>%s]+)>$')
  if not href or not links[href] then return nil end
  return resolved(href, { pandoc.Str(href) })
end
`;
}

/**
 * A block's drawing, for a render (0196, step 12): the block's language (its first class, lowercase) and its text, as
 * renderDrawingText has it, and the drawing, an SVG file in the render's scratch (relative to it: `drawings/….svg`).
 */
export interface RenderDrawing {
  language: string;
  text: string;
  file: string;
}

/** A block's text as drawings are matched by it: its lines' ends `\n`, without what is blank at its end. */
export const renderDrawingText = (text: string): string => text.replace(/\r\n?/g, '\n').replace(/\s+$/, '');

/**
 * Drawings (RenderDrawing), as a pandoc Lua filter that does what pandoc.wasm's render does with them: for renderers
 * whose pandoc runs elsewhere (R Markdown, through rmarkdown). The render's scratch, where the drawings are, is the
 * environment's `KURAA_SCRATCH` as that pandoc sees it (its working folder, without it). A code block of a language
 * and text given is the drawing, as an image in a paragraph of its own.
 */
export function drawingsLuaFilter(drawings: RenderDrawing[]): string {
  const entries = drawings.map((d) => `  [${luaString(`${d.language}\n${d.text}`)}] = ${luaString(d.file)},`);
  return `-- Blocks drawn by block renderers, kept by Kuraa for this render (0196, step 12).
local drawings = {
${entries.join('\n')}
}
local scratch = os.getenv('KURAA_SCRATCH')

function CodeBlock(el)
  local language = el.classes[1]
  if not language then return nil end
  local text = el.text:gsub('\\r\\n?', '\\n'):gsub('%s+$', '')
  local file = drawings[language:lower() .. '\\n' .. text]
  if not file then return nil end
  if scratch and scratch ~= '' then file = scratch:gsub('/$', '') .. '/' .. file end
  return pandoc.Para({ pandoc.Image({}, file, '', { class = 'kuraa-drawing' }) })
end
`;
}

export interface RenderRequest {
  /**
   * The document, on the host: inside the workspace, or, joined from several
   * (0093), a file the host made, with the files it names beside it (a Word
   * template, a cover: 0106), which a renderer reads as they are.
   */
  input: string;
  format: RenderFormat;
  /**
   * Folders on the host (inside the workspace) where what the document refers
   * to (images, a bibliography) is found, besides its own: a folder compiled
   * from documents in several (0093). Renderers that cannot use them leave them.
   */
  resources?: string[];
  /** Links resolved by the host (0182): a renderer that cannot change them leaves them as they are. */
  links?: RenderLinks;
  /**
   * Blocks drawn by block renderers (0196, step 12): each fenced block of the language whose text is the one given
   * (renderDrawingText: its lines' ends `\n`, nothing blank at its end) shown as the drawing in place of the block,
   * an image. A renderer that cannot leaves the blocks as text. @since 1.3
   */
  drawings?: RenderDrawing[];
  /**
   * Bibliographies on the host (inside the workspace) read besides those the
   * document's header names (0195: the workspace's own, where it has one).
   * Given to pandoc before the header's (`--bibliography` each, which takes the
   * place of the header's list, so those are given too, after): a key both
   * hold is the header's file's.
   */
  bibliography?: string[];
  /**
   * A document's comments (0216, 0242), described apart from any format, to put into what it makes as that format's
   * own (Word's comments): each on the words it quotes, found as a reader sees the text, its replies after it as
   * comments of their own on the same words; one on the whole document, or whose words are not found, at the start of
   * the text, saying so; a highlight with nothing written left out. What a comment says is text: nothing in it is
   * markup of the document's format. Given only for a format the renderer names in `takesComments`. @since 1.7
   */
  comments?: SentComment[];
}

export interface RenderResult {
  ok: boolean;
  /**
   * Where the output is, relative to scratch ('out/document.html'). The host
   * reads it from there, refusing links and anything but a plain file: the
   * process that made it ran people's code.
   */
  output?: string;
  /** What to tell people, in plain words: what was made, or why not. */
  message: string;
  /** What the tools said (rmarkdown's and pandoc's log), for when something went wrong. */
  log: string;
  /**
   * What the document needs that this computer does not have yet, and people
   * here may download: the app offers to, and renders again when it is there.
   */
  needs?: { tool: string };
  /**
   * Where it was given `comments`: how many it put on their words, and how many at the start (on the whole document,
   * or their words not found). The host says so after its message. @since 1.7
   */
  comments?: { placed: number; atStart: number };
}

/**
 * A renderer (decision 0107): renders documents without an environment, so
 * without Podman, running no code of theirs. It is given what it reads: the
 * document, and the files of the workspace it refers to only as the host lets
 * it have them (`RendererContext.read`). Where both a renderer and an engine
 * render a file type, the renderer does, unless it says the engine should
 * (`prefersEngine`: a PDF asking for LaTeX) and one is there.
 */
export interface Renderer {
  /** Lower-case letters, digits and dashes. */
  id: string;
  label: string;
  /** File extensions it renders, lower case, with the dot: ['.md']. */
  extensions: string[];
  /** The formats it renders to: Kuraa's own, and those it describes. */
  formats: RenderFormat[];
  /** The formats it renders to that are not Kuraa's own, described (0196, step 9). @since 1.2 */
  describes?: RenderFormatInfo[];
  /** Why it cannot render to a format here (a program it needs is not on this computer), or null. */
  unavailable(format: RenderFormat): Promise<string | null>;
  /** Why this render is better made where code runs (a PDF asking for LaTeX), or null. */
  prefersEngine?(req: RenderRequest): Promise<string | null>;
  /**
   * The formats it puts a document's comments into, as their own (`RenderRequest.comments`): ['docx']. To a renderer
   * without, the host gives none; where it renders Pandoc's Markdown to Word, the host puts them into a copy of the
   * text as pandoc's markup for Word's comments, as it did before 1.7. @since 1.7
   */
  takesComments?: RenderFormat[];
  render(ctx: RendererContext, req: RenderRequest): Promise<RenderResult>;
  /**
   * File extensions it converts into Markdown, lower case, with the dot
   * (['.docx', '.rtf']): an import (0116). With `convert`.
   */
  convertsFrom?: string[];
  /**
   * A file of one of those types (`input`, in scratch, put there by the host)
   * as Markdown, with the media it held (images) written under scratch, where
   * the Markdown names them by `media` paths. Given nothing of the workspace.
   */
  convert?(ctx: RendererContext, req: ConvertRequest): Promise<ConvertResult>;
  /**
   * What it downloads when it is first needed, rather than coming with the app
   * (0135): pandoc, Typst. Its `render` answers with `needs` (a download's id)
   * while one it needs is not here; the host lists them with the tools, and
   * downloads one when asked (whether or not code runs here: they run none).
   */
  downloads?: RendererDownload[];
}

/** Something a renderer that needs no environment fetches when it is first needed (0135), kept once per computer. */
export interface RendererDownload {
  /** A short id: 'pandoc'. A render's `needs` names it. */
  id: string;
  /** Its name, as people know it: 'pandoc'. */
  label: string;
  /** A sentence on what it is for (the Components panel). */
  description: string;
  version: string;
  /** Roughly how much it downloads, in bytes. */
  downloadBytes: number;
  /** Whether it is on this computer: its size there and when it came, or null. */
  present(): Promise<{ size: number; at: string } | null>;
  /** Fetch it (checked), saying how far it has come, in plain words. */
  fetch(o: { progress(message: string): void; signal?: AbortSignal }): Promise<void>;
  /** Remove what was fetched (a copy something else carries stays). */
  remove(): Promise<void>;
}

/** A file to convert into Markdown (0116). */
export interface ConvertRequest {
  /** The file, in the render's scratch folder. */
  input: string;
  /**
   * Whether to keep the comments it holds (a Word document's, 0199): each marked in the Markdown where it is
   * (`commentMarks`) and given in `ConvertResult.comments`. Without it, comments are left out.
   * @since 1.1
   */
  comments?: boolean;
}

/** A comment a converted file held (0199): its text (Markdown), who wrote it and when, where the file says. @since 1.1 */
export interface ConvertedComment {
  /** As the Markdown's marks name it. */
  id: string;
  body: string;
  author: string | null;
  /** ISO 8601, where the file says. */
  date: string | null;
}

/**
 * How a converted file's Markdown marks where a comment is (0199): `start` before the words it is on, `end` after
 * them, both together where it is on no words. The same as feature-kit's `commentMarks`. @since 1.1
 */
export const commentMarks = (id: string): { start: string; end: string } => ({ start: `⟦c:${id}⟧`, end: `⟦/c:${id}⟧` });

export interface ConvertResult {
  ok: boolean;
  /** The Markdown (pandoc's), its images named by the paths in `media`. */
  markdown?: string;
  /** Media it held: each one's path as the Markdown names it, and where it is, relative to scratch. */
  media?: { name: string; file: string }[];
  /** The comments it held, where they were asked for (`ConvertRequest.comments`), marked in `markdown`. @since 1.1 */
  comments?: ConvertedComment[];
  /** In plain words: what was made, or why not. */
  message: string;
  log: string;
}

/** What the host gives a renderer for one render. */
export interface RendererContext {
  /** An empty folder for this render: the output goes here (`RenderResult.output`, relative to it). */
  scratch: string;
  /** The workspace's folder: what the document refers to is relative to it, or to `RenderRequest.resources`. */
  workspace: string;
  /**
   * A file of the workspace (a path relative to it) as this render may have
   * it: inside the workspace, not in .git, through no link, not hidden from
   * the document's readers (0066); null if not, or not there.
   */
  read(path: string): Promise<Buffer | null>;
  /**
   * The longest the render may take, in ms: past it, the renderer stops and says so. A host gives up a render that
   * goes on a while past it, aborting `signal`.
   */
  timeLimitMs: number;
  signal: AbortSignal;
  log(message: string): void;
  /** What is happening now, for people waiting. */
  status(message: string): void;
  /**
   * Where the host runs no WebAssembly itself (an iPhone's, whose JavaScript has no JIT): somewhere that does, running
   * the programs it carries on files handed to it (0300). Absent, a renderer runs its WebAssembly itself. @since 2.3
   */
  webAssembly?: WebAssemblyJobs;
}

/** A program's files, by path ('work/a.md', 'out/document.typ'), as bytes (0300). @since 2.3 */
export type JobFiles = Record<string, Uint8Array>;

/**
 * One run of a program (0300), given these files and nothing else: its folders are those their paths begin with
 * (work/, out/), seen by it as /work and /out. @since 2.3
 */
export interface ProgramJob {
  /**
   * One of `WebAssemblyJobs.programs`:
   *   'pandoc'  pandoc, with these arguments (its command line, as pandoc.wasm is given it under WASI);
   *   'typst'   Typst compiling `args[0]` (/out/document.typ) to a PDF beside it (.pdf for .typ), with the fonts it
   *             comes with, no package, and no file but these.
   */
  program: string;
  args: string[];
  files: JobFiles;
}

/** What a job came to (0300). @since 2.3 */
export interface ProgramRun {
  /** Its exit status: 0, done. */
  code: number;
  /** What it wrote: each file it made or changed, by its path as in the job. */
  files: JobFiles;
  /** What it printed. */
  said: string;
  /** Why it failed, where it says so other than by printing (Typst's diagnostics). */
  error?: string;
}

/** Somewhere WebAssembly runs, for a host that runs none (0300): a sealed page of the app's, its programs carried. @since 2.3 */
export interface WebAssemblyJobs {
  /** The programs it has: 'pandoc', 'typst'. */
  programs: string[];
  /** A job, run; given up, its program stopped, when `signal` aborts. */
  run(job: ProgramJob, signal: AbortSignal): Promise<ProgramRun>;
}

/** Renders documents of some file types to some formats, through the engine's environment. */
export interface DocumentRenderer {
  /** File extensions it renders, lower case, with the dot: ['.rmd', '.md']. */
  extensions: string[];
  /** The formats it renders to: Kuraa's own, and those it describes. */
  formats: RenderFormat[];
  /** The formats it renders to that are not Kuraa's own, described (0196, step 9). @since 1.2 */
  describes?: RenderFormatInfo[];
  /** The formats it puts a document's comments into, as their own (`RenderRequest.comments`), as a Renderer's. @since 1.7 */
  takesComments?: RenderFormat[];
  render(ctx: RenderContext, req: RenderRequest): Promise<RenderResult>;
}

// ---------------------------------------------------------------------------
// Packages: declared per workspace, stored once per host.

export interface PackageInfo {
  name: string;
  version: string;
  /** In the workspace's own library, or part of the environment (its image). */
  source: 'workspace' | 'environment';
}

export interface PackageResult {
  ok: boolean;
  /** What to tell the user. */
  message: string;
  /** The installer's output, for when something went wrong. */
  log: string;
  /** A fresh session is needed to use what changed (e.g. system libraries were added). */
  restart: boolean;
}

export interface PackageContext extends ComponentContext {
  /** Commit files the manager changed in the workspace (its manifest), crediting whoever asked. */
  commit(paths: string[], message: string): Promise<void>;
}

/**
 * Packages for a workspace. Refs and names come from people the host does not
 * trust (the app, code in a chunk, a manifest in the workspace): a manager
 * checks them before they reach an installer or a path.
 */
export interface PackageManager {
  list(ctx: PackageContext): Promise<PackageInfo[]>;
  install(ctx: PackageContext, refs: string[]): Promise<PackageResult>;
  remove(ctx: PackageContext, names: string[]): Promise<PackageResult>;
  /** Bring the workspace's library in line with its manifest (a fresh clone, another machine). Null if nothing to do. */
  restore(ctx: PackageContext): Promise<PackageResult | null>;
  /** Record packages a session used from the environment, so the workspace works where the environment lacks them. */
  recordUsed(ctx: PackageContext, packages: { name: string; version: string }[]): Promise<void>;
}

// ---------------------------------------------------------------------------
// Tools: toolchains downloaded when someone asks, kept once per computer, and
// seen, read-only, only by the processes that use them (decision 0045). The
// host keeps them in its data folder (tools/<id>/<version>-<arch>/), installs
// them through the environment, with the network and no workspace, and only
// where installs are allowed; it knows none by name.

/** What a tool's installer prints last on standard output, before its answer as JSON. */
export const TOOL_REPLY_PREFIX = '\u001fkuraa-tool\u001f';

/** A command for a tool's installer, run in its image. argv[0] is a program on its PATH. */
export interface ToolCommand {
  argv: string[];
  env?: Record<string, string>;
}

/**
 * A toolchain processes may use: TeX, say. Its installer runs in a container
 * of its own (`image`), with the network, its files at view.files, and the
 * tool's folder writable at `inside`, the path processes later see it at; it
 * answers with a last line on standard output: TOOL_REPLY_PREFIX and JSON,
 *   install: { ok, message?, arch?, parts?: string[] }   (parts: what it has now)
 *   add:     { ok, message?, added?: string[] }          (part names added)
 * What it prints to standard error is shown to people as progress.
 */
export interface Tool {
  /** A short id: 'tinytex'. Renderers ask for it by this. */
  id: string;
  /** What it is for, plainly, as a name: 'PDF with LaTeX'. */
  label: string;
  /** A sentence on what it is for (the Components panel). */
  description: string;
  /** The version it installs (pinned): folder names and tool.json record it. */
  version: string;
  /** Roughly how much it downloads, in bytes. */
  downloadBytes: number;
  /** Architectures it has builds for, as `uname -m` names them. */
  architectures: string[];
  /** Where processes see its folder, read-only: '/opt/kuraa/tools/tinytex'. */
  inside: string;
  /** Folders inside to put first on PATH, for an architecture. */
  path(arch: string): string[];
  /** Environment variables for processes that use it. */
  env?(arch: string): Record<string, string>;
  installer: {
    /** The installer's container image. */
    image: ImageRecipe;
    /** Its scripts, by file name, made visible read-only at view.files. */
    files: Record<string, string>;
    /** The command that installs into the empty folder `inside`. `arch` is the environment's, if it said. */
    install(view: PathView, o: { arch: string | null }): ToolCommand;
  };
  /** If it has parts of its own, added on demand (LaTeX packages). */
  parts?: ToolParts;
}

export interface ToolParts {
  /** What they are, in plain words, plural: 'LaTeX packages'. */
  label: string;
  /** Where a workspace records the parts its documents needed, committed with it: '.kuraa/tex-packages.json'. */
  record: string;
  /**
   * Whether a name is one to give the installer. Names come from people and
   * from logs of people's documents: anything else is refused.
   */
  valid(name: string): boolean;
  /** What a failed process's log says is missing, as names `add` takes. */
  missing(log: string): string[];
  /** The command that adds parts to the tool at `inside`. */
  add(view: PathView, o: { arch: string; names: string[] }): ToolCommand;
}

// ---------------------------------------------------------------------------
// Syncs: places a workspace keeps a copy of itself beyond its own devices, and
// syncs with (decision 0059). The personal backup (sync-git: GitHub, GitLab, any
// git server) is the first. Unlike engines, environments and tools, a sync runs in
// the host, with the host's rights and its person's git credentials: it is given
// the workspace's repository, never a process to start. A sync is its person's
// (0115): what it brings in (`bringIn`) is judged as work from one of their own
// devices, this one, so it is no way for other people to meet.

/** What asking another computer said (a fetch, a push). */
export interface SyncNetworkResult {
  ok: boolean;
  /** What it wrote as its answer (a push's `--porcelain` lines). */
  out: string;
  /** What it said, for people: its errors, else its answer. */
  said: string;
}

/**
 * The workspace's git repository, as a sync may use it: in Kuraa's terms
 * (0221, step 2), so it works whatever git the device has.
 */
export interface SyncGit {
  /** The workspace folder. */
  readonly dir: string;
  /** A setting's value, or null. @since 1.5 */
  setting(key: string): Promise<string | null>;
  /** Every value a setting has. @since 1.5 */
  settings(key: string): Promise<string[]>;
  /** The settings whose names match (a regular expression, as git takes it), with their values. @since 1.5 */
  settingsMatching(pattern: string): Promise<[string, string][]>;
  /** @since 1.5 */
  setSetting(key: string, value: string): Promise<void>;
  /** @since 1.5 */
  addSetting(key: string, value: string): Promise<void>;
  /** A setting taken away: every value, or those matching `value` (a regular expression). @since 1.5 */
  unsetSetting(key: string, o?: { all?: boolean; value?: string }): Promise<void>;
  /** @since 1.5 */
  addRemote(name: string, url: string): Promise<void>;
  /** @since 1.5 */
  removeRemote(name: string): Promise<void>;
  /** The refs under these prefixes (`refs/heads/`), with the commits they point to. @since 1.5 */
  refs(...prefixes: string[]): Promise<{ name: string; oid: string }[]>;
  /** How many commits the local branches have that a remote's (as last fetched) lack. @since 1.5 */
  ahead(remote: string): Promise<number>;
  /** Fetch from a remote (hooks off, `env` for its credentials). @since 1.5 */
  fetch(remote: string, refspecs: string[], o?: { env?: Record<string, string>; timeoutMs?: number }): Promise<SyncNetworkResult>;
  /** Push to a remote (hooks off, `--porcelain`). @since 1.5 */
  push(remote: string, refspecs: string[], o?: { env?: Record<string, string>; timeoutMs?: number }): Promise<SyncNetworkResult>;
}

/** What the host gives a sync for one workspace. */
export interface SyncContext {
  git: SyncGit;
  /** Environment for git talking to other computers: never a prompt for a password or a host key. */
  nonInteractive: Record<string, string>;
  /** Push this long after the last commit. */
  delayMs: number;
  /** Fetch, merge and push this often (0: never on its own). */
  everyMs: number;
  log(message: string): void;
  /** Run in turn with the host's commits and merges (reading which commits the branches are at, so none is half made). */
  serial<T>(fn: () => Promise<T>): Promise<T>;
  /**
   * Bring the branches fetched into refs/remotes/<name>/ into the workspace's,
   * merging as every device does, in turn with the host's other git work.
   * Returns what the merge into the open branch kept, to say. Absent where no
   * host runs (the command line): the work is left for a host to bring in.
   */
  bringIn?(name: string): Promise<string>;
}

/** One place a sync keeps a copy: an online copy, say. */
export interface SyncTargetStatus {
  /** Its name (a git remote, for sync-git). */
  name: string;
  /** Where, with any password in it left out. */
  url: string;
  /** When this device and it last had the same work (ISO), if they have. */
  lastSync: string | null;
  /** Why the last sync with it did not go through, if it did not. */
  error: string | null;
  /** Syncing with it now. */
  busy: boolean;
  /** Commits here it does not have yet, as far as this device knows (from its last fetch or push); null if unknown. */
  pending?: number | null;
}

/** A sync opened for one workspace. */
export interface SyncSession {
  /** Sync on its own from now (every `everyMs`). */
  start(): void;
  /** The names of its targets. */
  names(): Promise<string[]>;
  list(): Promise<SyncTargetStatus[]>;
  /** Add a target (an address, say), synced with at once. Returns its name. Throws, in words for people, if it cannot be. */
  add(target: string): Promise<string>;
  /** No longer a target. The copy there is not touched. */
  remove(name: string): Promise<void>;
  /** Something was committed. */
  changed(): void;
  /** Sync with every target now: what each brought, or why it did not go through. */
  syncAll(): Promise<{ ok: boolean; messages: string[] }>;
  /** Sync with one target: fetching first unless `fetchFirst` is false (only pushing). What it said, or null if it did not go through. */
  sync(name: string, fetchFirst?: boolean): Promise<string | null>;
  /** Push what the targets lack, waiting at most `ms` (the host is stopping, its last saves just made). */
  pushPending?(ms: number): Promise<void>;
  close(): void;
}

// ---------------------------------------------------------------------------
// Credentials (decision 0298, step 3)
//
// What a component asks the person for to reach something of theirs outside Kuraa: a reference library's key, a
// device's pairing, a voice service's key, an online copy's token for its site. Declared by the component, one way for
// every kind: the core keeps it on this computer beside the person's key, never in a workspace; shares it among their
// computers where they say so (0206), sealed; and shows one row for it in Settings, the same for every kind. The
// component checks what was entered, and is given what was kept wherever it reaches the person's things.

/** Whose account a credential reaches, as people know it; and whatever more the component keeps with it. */
export interface CredentialAccount {
  name: string;
}

/** What the host gives a component checking a credential. */
export interface CredentialContext {
  /** A folder of its own on this computer for what it keeps with the credential (made before it is given), removed with it. */
  cacheDir: string;
  log(message: string): void;
}

/** What a component asks the person for (0298). @since 3.0 */
export interface CredentialDeclaration<A extends CredentialAccount = CredentialAccount> {
  /** What is entered ('API key', 'One-time code', 'Token'), an example of one, and how to get one (with which permissions). */
  label: string;
  placeholder?: string;
  help?: string;
  /** What having it lets Kuraa do there, said before it is entered ('read and change everything in your reMarkable cloud'). */
  reach?: string;
  /** A name entered with it, where the service takes one (a git host's user name); absent: none is asked. */
  user?: { label: string; placeholder?: string };
  /**
   * Whether it may go to the person's other computers (0206), sealed in their settings' store when they say so:
   * `true`, as a key, the same anywhere, may; `'if-allowed'`, only where they allow it first (a pairing the device's
   * account may count as one device, and refuse on another). Absent: no, it stays on the computer it was given to.
   */
  travels?: boolean | 'if-allowed';
  /**
   * One for each site, not one for the component (an online copy's token, by the site its address is on): kept and
   * shown by site, entered where an address of that site is.
   */
  perSite?: boolean;
  /**
   * Check what was entered: what to keep (what was entered, or what it was exchanged for, as a one-time code is for a
   * pairing), and whose account it is. Throws, in words for people, if it is not one.
   */
  check(entered: { secret: string; user?: string; site?: string }, ctx: CredentialContext): Promise<{ credential: string; account: A }>;
}

export interface Sync {
  /** Its id, which the API names it by: 'online'. */
  id: string;
  /** What people call it: 'Personal backup'. */
  label: string;
  /** A sentence on what it does. */
  description?: string;
  /** For adding a target in the app: an example address, and how to get one. */
  placeholder?: string;
  help?: string;
  /** What it signs in to a target's site with, where it takes one: by site (`perSite`). Its sessions are given it (`SyncContext.git`). */
  credential?: CredentialDeclaration;
  /** Open it for one workspace. */
  open(ctx: SyncContext): SyncSession;
}

// ---------------------------------------------------------------------------
// Reference libraries (decision 0177)
//
// A place outside the workspace where a person keeps what they cite (Zotero),
// reached with that person's own credential (an API key), which the host keeps
// on this computer and never gives a page or a workspace. The component is given
// a folder of its own for the copy of each library it keeps, and asks nothing of
// the workspace: writing what is cited into the workspace's bibliography is the
// host's, the same whichever source an entry came from. Items are given as CSL
// JSON, so nothing outside the component depends on the source's own schema.

/** An item as CSL JSON: `type`, `title`, `author`, `issued`, … (only what a source has). */
export type CslItem = Record<string, unknown>;

/** What the host gives a reference source, beyond the credential. */
export interface ReferenceContext {
  /** A folder of its own on this computer, for the copies of libraries it keeps. Made before it is given. */
  cacheDir: string;
  log(message: string): void;
}

/** One library a credential reaches, and what it may do there. */
export interface ReferenceLibraryInfo {
  /** Its id, as the source names it: `users/123`, `groups/456` for Zotero. */
  id: string;
  /** What people call it: 'My Library', a group's name. */
  name: string;
  /** Whether its items may be read, its notes read (0177, step 3), and it changed. */
  read: boolean;
  notes: boolean;
  write: boolean;
}

/** Who a credential is, and the libraries it reaches. */
export interface ReferenceAccount {
  /** Its name at the source, as people know the account there (Zotero: the username). */
  name: string;
  libraries: ReferenceLibraryInfo[];
}

/** One item of a library. */
export interface ReferenceItem {
  /** Its address, which never changes: `http://zotero.org/users/123/items/ABCD2345`. */
  id: string;
  /** The citation key the item says it has at its source, if any (Zotero: its own field, or Better BibTeX's in Extra). */
  citationKey: string | null;
  /** The item as CSL JSON, whole: the host leaves out what it does not write into a workspace. */
  csl: CslItem;
  /** For browsing (0177, step 2), where the source keeps them: the collections it is in (their ids). */
  collections?: string[];
  /** Its type at the source ('journalArticle'), where that says more than CSL's. */
  kind?: string;
  /** When it was added to the library (ISO). */
  added?: string;
  /** How many notes and attachments it has. */
  notes?: number;
  attachments?: number;
  /** An address that shows it in the source's own app (`zotero://select/…`). */
  openIn?: string;
  /** Its files (0179): its attachments, each a file kept at the source, one on someone's own disk, or a web link. */
  files?: ReferenceFile[];
}

/** A file of an item (0179): one of its attachments. */
export interface ReferenceFile {
  /** Its key at the source, which `ReferenceLibrary.file` is asked by. */
  key: string;
  title: string;
  /** Its type ('application/pdf'), where the source says. */
  type: string;
  /** Its file's name, where it has one. */
  name: string | null;
  /**
   * stored: kept at the source, to fetch (`file`); linked: on the disk of whoever added it, not to be fetched from
   * here; link: a web page, at `url`.
   */
  kind: 'stored' | 'linked' | 'link';
  url?: string;
  /** Its file's MD5 (hex), where the source says (a file kept there): the same bytes elsewhere are the same file (0251). @since 2.1 */
  md5?: string;
}

/**
 * An annotation on a PDF kept at a reference library's source (0251), as the source has it: its kind, page, colour
 * and comment. Only what Kuraa needs to keep its own in step: not where it lies. @since 2.1
 */
export interface PdfAnnotation {
  /** Its id at the source (Zotero's: its key). */
  id: string;
  /** Its version there: a change or deletion is sent at it. */
  version: number;
  kind: 'highlight' | 'underline' | 'ink' | 'note' | 'text' | 'image' | 'other';
  /** Its page, from 0. */
  page: number;
  /** Its colour (hex), its comment, and, for one on text, the text. */
  colour: string;
  comment: string;
  text?: string;
}

/**
 * An annotation to write on a PDF kept at the source (0251): a mark made elsewhere (a tablet's), drawn as a PDF reader
 * draws one made in it. Places are in the file's own space: points, y upwards, as the page's box names them
 * (`ShownGlyphPage.box`). @since 2.1
 */
export interface PdfAnnotationWrite {
  /**
   * The mark it is made from, by an id that never changes (`urn:kuraa:remarkable:<document>:<mark>`): the source
   * makes its own id from it, the same each time, so writing it twice from anywhere makes it once.
   */
  from: string;
  kind: 'highlight' | 'ink';
  /** Its page, from 0, and the page's label as the file gives it (its number from 1 where it gives none). */
  page: number;
  pageLabel: string;
  /** Its colour (hex); left out of a change, the colour at the source is left as it is (changed there, it is theirs). */
  colour?: string;
  /** A highlight's: the PDF's text of it, and each line's box ([left, bottom, right, top]). */
  text?: string;
  rects?: [number, number, number, number][];
  /** Ink's: each stroke's points ([x, y, x, y, …]), and its pen's width in points. */
  paths?: number[][];
  width?: number;
  /**
   * Where it is in its page's reading order: the glyphs before it on the page that are not spaces (a ligature one),
   * and its top in points from the page's top.
   */
  order: { offset: number; top: number };
}

/** What became of an annotation written (ReferenceLibrary.writeAnnotations). @since 2.1 */
export type PdfAnnotationWritten =
  /** Written: its id and new version, and its colour as the source keeps it, where one was written. */
  | { id: string; version: number; colour?: string }
  /** Not written: one made from the same mark is there already (made before, from here or another computer), at this version. */
  | { exists: { id: string; version: number } }
  /** Not written: it changed at the source since the version it was sent at. */
  | { changed: true }
  /** Not written: it was deleted at the source. */
  | { gone: true }
  /** Not written: refused, in words. */
  | { failed: string };

/** A collection of a library (0177, step 2): a folder of items, in a tree. */
export interface ReferenceCollection {
  id: string;
  name: string;
  /** The collection it is in; null at the top. */
  parent: string | null;
  /** How many items are in it (not counting those in collections inside it). */
  size: number;
}

/** A note of a library (0177, step 3): an item's, or one on its own. */
export interface ReferenceNote {
  /** Its address, which never changes. */
  id: string;
  /** The item it belongs to (its address); null for a note on its own. */
  parent: string | null;
  /** Its first line, as the source names notes. */
  title: string;
  /** Its version at the source: what a change to it is sent against. */
  version: number;
}

/** A note read: as Pandoc Markdown, as safe HTML to show, what it cites, and what a document cannot hold the same. */
export interface ReferenceNoteRead {
  note: ReferenceNote;
  /** Its body as Pandoc Markdown (no header), citations by the keys `keyOf` gave. */
  markdown: string;
  /** It drawn as HTML from the Markdown's own schema (nothing of the source's HTML, so nothing that runs), to show. */
  shown: string;
  /** The items it cites, by address. */
  cites: string[];
  /** What it holds that a document cannot hold the same, in words; none where it comes through whole. */
  lost: string[];
  /**
   * Why it cannot be kept in step with a document both ways (0177, step 3: linking), in words: what is lost, what
   * would not go back, or a conversion that does not come back the same; none where it can be.
   */
  why?: string[];
  /** Its images, by the keys the source names them by (Zotero's attachments'), each shown from where `imageSrc` said. */
  images?: string[];
}

/** How a document's citations are named at a source, for a note written from it (0177, step 3). */
export interface ReferenceNoteWriting {
  /** An item's address by the key the document cites it by; null where it is not from the source. */
  uriOf(key: string): string | null;
  /** An item's CSL JSON by its address, where known: for the note's citations to show. */
  itemData?(uri: string): CslItem | undefined;
}

/** How a page of a library's items is chosen (0177, step 2). */
export interface ReferenceQuery {
  /** Only those in this collection; null or absent: the whole library. */
  collection?: string | null;
  /** Only those matching these words, as `search` matches them. */
  text?: string;
  /** In this order: by first author (the default), year (newest first), title, or when added (newest first). */
  sort?: 'author' | 'year' | 'title' | 'added';
  start: number;
  limit: number;
}

/** A library opened, kept as a copy on this computer. */
export interface ReferenceLibrary {
  /** Bring the copy up to date with the source (only what changed since it last was). Throws, in words for people. */
  update(): Promise<void>;
  /** When the copy was last brought up to date (ISO), or null if it never was. */
  updated(): string | null;
  /** Items matching what was typed (a key, an author, a year, words of a title), best first, from the copy. */
  search(text: string, limit: number): Promise<ReferenceItem[]>;
  /** One item by its address, from the copy; null if it has none such. */
  item(id: string): Promise<ReferenceItem | null>;
  /** How many items the copy holds. */
  size(): number;
  /** Its collections, from the copy (0177, step 2: browsing). Absent in a source written before it. */
  collections?(): Promise<ReferenceCollection[]>;
  /** A page of its items, from the copy, and how many there are in all (0177, step 2). Absent in a source written before it. */
  items?(q: ReferenceQuery): Promise<{ total: number; items: ReferenceItem[] }>;
  /** An item's notes, from the copy (0177, step 3), where the credential may read notes. Absent in a source written before it. */
  notes?(item: string | null): Promise<ReferenceNote[]>;
  /**
   * A note read, from the copy (0177, step 3), its citations written with the keys `keyOf` gives for the items'
   * addresses (null: none, the citation kept as the text the source shows); null if it has no such note.
   */
  note?(id: string, keyOf: (uri: string) => string | null, o?: { imageSrc?(key: string): string }): Promise<ReferenceNoteRead | null>;
  /** The file of one of a note's images (its key as `images` names it), from the source: its bytes and type; null if it has none such. */
  image?(note: string, key: string): Promise<{ bytes: Uint8Array; type: string } | null>;
  /** An item's file kept at the source (one of `files`, kind stored): its bytes, type and name; null if it has none such. Kept on this computer once fetched. */
  file?(item: string, key: string): Promise<{ bytes: Uint8Array; type: string; name: string | null } | null>;
  /**
   * The same file as it comes (0185: its progress shown): its type, name and size (null where the source does not
   * say), and its bytes as they arrive, from the source or from this computer where kept. Stopping early (the reader
   * gone) leaves nothing half kept. Null if it has none such. Where a source has only `file`, the host uses that.
   */
  fileStream?(item: string, key: string): Promise<{ type: string; name: string | null; size: number | null; body: AsyncIterable<Uint8Array> } | null>;
  /**
   * A new note added at the source (0177, step 3: it only adds), on an item (its address) or on its own, made from a
   * document's body (Pandoc Markdown), its citations named by `w`; empty, an empty note (0239: one started from an
   * item, to be written in place). Where the document holds what a note cannot,
   * nothing is sent and that is said (`cannot`, in words). Throws, in words, where the source refuses it (a
   * credential that may not write). Absent in a source written before it.
   */
  addNote?(parent: string | null, markdown: string, w: ReferenceNoteWriting): Promise<{ note: ReferenceNote } | { cannot: string[] }>;
  /**
   * A note changed at the source to `markdown` (0177, step 3: a linked document kept in step), only if it is still
   * at `version`: its new version; `changed` where it changed meanwhile (nothing written: merge, and send again);
   * `cannot` where the text holds what a note cannot (nothing written). Nothing is sent that would change nothing.
   * Throws, in words, where the source refuses it. Absent in a source written before it.
   */
  updateNote?(id: string, markdown: string, version: number, w: ReferenceNoteWriting): Promise<{ version: number } | { changed: true } | { cannot: string[] }>;
  /**
   * The file kept at the source whose bytes have this MD5 (hex), from the copy: the item it belongs to (its address)
   * and its key; null where none has (0251: a PDF put on a tablet by hand, found to be one of the library's). @since 2.1
   */
  fileByHash?(md5: string): Promise<{ item: string; key: string } | null>;
  /** The annotations on one of the source's files (its key), from the source (0251). Throws, in words. @since 2.1 */
  annotations?(file: string): Promise<PdfAnnotation[]>;
  /**
   * Annotations written on one of the source's files (its key), in order, each made from a mark (0251). With no
   * `version`, made, where none made from the same mark is there (else `exists`); with one, changed only if still at
   * it (else `changed`, or `gone` where deleted there). A change writes where it lies, its kind and text, and its
   * colour where given; never its comment or tags, which are the source's. Throws, in words, where the source cannot
   * be reached or refuses them all (a credential that may not write). @since 2.1
   */
  writeAnnotations?(file: string, writes: { annotation: PdfAnnotationWrite; version?: number }[]): Promise<PdfAnnotationWritten[]>;
  /** An annotation deleted at the source (its id), only if still at `version`: else `changed`, or `gone` where deleted already. @since 2.1 */
  deleteAnnotation?(id: string, version: number): Promise<'deleted' | 'changed' | 'gone'>;
  /**
   * What was deleted at the source since one of its versions (the library's, as `deleted` gave it last; 0 for all it
   * keeps): the ids, and its version now, to ask from next time (0251: a mark deleted there not written again). @since 2.1
   */
  deleted?(since: number): Promise<{ ids: string[]; version: number }>;
  close(): void;
}

export interface ReferenceSource {
  /** Its id, which the API names it by: 'zotero'. */
  id: string;
  /** What people call it: 'Zotero'. */
  label: string;
  /** A sentence on what it is. */
  description?: string;
  /** Its credential (0298): the person's key, checked to say who it is and what libraries it reaches. */
  credential: CredentialDeclaration<ReferenceAccount>;
  /** Open one library the credential reaches, kept as a copy in `ctx.cacheDir`. */
  open(credential: string, library: string, ctx: ReferenceContext): ReferenceLibrary;
  /**
   * Be told, as it happens, of each library the credential reaches that has a new version (0177: linked documents
   * kept in step at once): its id. Returns how to stop. Absent in a source that cannot tell (they are asked every
   * minute instead).
   */
  watch?(credential: string, onChange: (library: string) => void, ctx: ReferenceContext): () => void;
}

/**
 * The core's `references` service (0196 §5, step 10): the person's reference libraries, reached with their own key,
 * given to a feature that `uses` it (`ctx.service<ReferencesService>(REFERENCES_SERVICE)`), only on a host that is
 * its person's own (null elsewhere: nobody uses another's key). Their keys, and which of their libraries are on, stay
 * the core's (Settings); what is done with the libraries (citing, browsing, notes) is the feature's. @since 1.4
 */
export const REFERENCES_SERVICE = 'references';

/** One of the person's libraries switched on, opened: its source, what it is, and its copy. @since 1.4 */
export interface OpenedLibrary {
  source: { id: string; label: string };
  info: ReferenceLibraryInfo;
  library: ReferenceLibrary;
}

/** The core's `references` service (REFERENCES_SERVICE). @since 1.4 */
export interface ReferencesService {
  /** The reference sources this host has, by id and name, whether the person has a key for one or not. */
  sources(): { id: string; label: string }[];
  /** The person's libraries switched on, each opened, in the order their sources are listed: none without a key. */
  opened(): Promise<OpenedLibrary[]>;
  /**
   * A library's copy brought up to date: now, waited for (`now`), or else in the background, begun only where it was
   * never made or is stale.
   */
  refresh(l: OpenedLibrary, o?: { now?: boolean }): Promise<void>;
  /** What went wrong the last time a library's copy was brought up to date, in words; null if nothing did. */
  problem(l: OpenedLibrary): string | null;
  /** Why no library can be searched, in words, where none can: no key, every library switched off, no source here. */
  whyNone(): Promise<string>;
  /** Whether the person lets Kuraa change a library's notes as they edit them (Settings: theirs to switch on). */
  editsOn(l: OpenedLibrary): Promise<boolean>;
  /**
   * One library the person's key reaches, switched on or not, opened, its copy made first where it never was (and
   * brought up to date in the background where it is old); null where the key does not reach it, or there is none.
   * `info.write` says whether the key may change it. @since 2.3
   */
  library(source: string, library: string): Promise<OpenedLibrary | null>;
  /** Whether the person lets their devices' marks be written to a library (0251; Settings: theirs to switch on). @since 2.3 */
  marksOn(l: OpenedLibrary): Promise<boolean>;
  /**
   * Whose account the person's key for a source reaches, and each library it reaches as they have it: searched
   * (`on`), its notes edited from Kuraa (`edits`, 0191), their devices' marks written to it (`marks`, 0251). Null
   * where they have no key for it. For the feature whose settings these are (0298: the Library's). @since 3.0
   */
  account(source: string): Promise<{ name: string; libraries: (ReferenceLibraryInfo & { on: boolean; edits: boolean; marks: boolean })[] } | null>;
  /** A library switched on or off, its notes' editing or its marks allowed or not: the person's choice, kept with their key. Throws, in words, where it cannot be. @since 3.0 */
  setLibrary(source: string, library: string, change: { on?: boolean; edits?: boolean; marks?: boolean }): Promise<void>;
  /**
   * Be told, as it happens, that one of the person's libraries changed, where a source can tell (ReferenceSource.watch,
   * with their key, watched again as their keys change); else nothing is said. Returns how to stop.
   */
  watch(onChange: () => void): () => void;
  /**
   * A file of the person's own, kept beside their key on this computer, never in a workspace (0191: what keeps a link
   * in step, a note's text not yet sent): by a name of lowercase words, digits and dashes (`drafts/1f3a…`), for this
   * workspace alone where `workspace` is said.
   */
  kept(name: string, o?: { workspace?: boolean }): KeptFile;
}

/** A file kept beside the person's key (ReferencesService.kept). @since 1.4 */
export interface KeptFile {
  /** Its text, or null where there is none. */
  read(): Promise<string | null>;
  /** Written whole, readable by this computer's person alone. */
  write(text: string): Promise<void>;
  remove(): Promise<void>;
}

// ---------------------------------------------------------------------------
// Devices (decision 0181): what a person reads, writes or records on away from
// Kuraa, reached with their own pairing (kept with their settings on this
// computer, never in a workspace). One connection, with abilities a component
// offers or not, each optional: step 1 is being sent a document, and saying when
// the device changed; the marks made on what was sent, and captures (new material
// made on the device), are later steps, added as optional members: marks are
// steps 2 and 3's (highlights, then ink), captures step 5's (notebooks).

/** What the host gives a device's component: a folder of its own for what it remembers, a log, and a reader of PDFs. */
export interface DeviceContext {
  /** A folder of its own on this computer (made before it is given), removed with the pairing. Never in a workspace. */
  cacheDir: string;
  log(message: string): void;
  /**
   * A PDF's text where it lies, page by page (0242): read by the format the host shows PDFs with (its shown type's
   * `layout`), given the bytes alone, bounded in time. For drawing comments beside their passages and placing ink by
   * the words under it. Rejects where no format here reads PDFs, or the file is not one it reads.
   */
  pdfText(pdf: Uint8Array): Promise<PdfPage[]>;
}

/** Whose device a pairing reaches, as people know them; and what their plan keeps, in words, where that matters. */
export interface DeviceAccount {
  name: string;
  limits?: string;
}

/** A file sent to a device, as it holds it. */
export interface SentItem {
  /** Its id on the device, which never changes. */
  id: string;
  /** Its version there: another once something on the device changed it (a mark made). */
  version: string;
  /** Its name there, as people see it. */
  name: string;
  /** The folders below the component's own place it is in. */
  folder: string[];
  /**
   * Where it came from, as the file says (written when it was sent: `DeviceSendOptions.origin`); null where it says
   * nothing Kuraa wrote. Given by `sent()`, which reads it once for each item and remembers it (what was sent never
   * changes); absent from what `send` and captures give.
   */
  origin?: PdfOrigin | null;
}

/** What a document is sent with (0242): where it came from, and its comments. */
export interface DeviceSendOptions {
  /** Written into the file, so that any computer reading it from the device can tell where it came from (`SentItem.origin`). */
  origin?: PdfOrigin;
  /**
   * A document's comments, drawn into the file as the device shows them (a reMarkable: highlights on their passages,
   * the comments beside them in the margin, those with no room or no place on a page at the end).
   */
  comments?: SentComment[];
}

/** A document sent: the item it is on the device; where comments were given, how many beside their passages and how many at the end. */
export interface SentDocument extends SentItem {
  inMargin?: number;
  atEnd?: number;
}

/** Being sent a document. */
export interface DeviceSend {
  /** The formats it takes. */
  formats: ('pdf' | 'epub')[];
  /**
   * Add a file in the component's own place on the device, `folder` below it (made if not there), named `name`.
   * Never replaces, moves or changes anything already there. Throws, in words for people.
   */
  send(file: Uint8Array, format: 'pdf' | 'epub', name: string, folder: string[], o?: DeviceSendOptions): Promise<SentDocument>;
  /** What is in its own place, each item with its current version and where it came from. */
  sent(): Promise<SentItem[]>;
  /** An item's file, as it is there. */
  file(item: SentItem): Promise<Uint8Array>;
  /**
   * A document of the formats it takes anywhere on the device, by its id (0251: a PDF linked to a reference library's,
   * wherever the person keeps it, sent by Kuraa or put there by hand): its version, name and folders from the
   * library's top; null where it is gone or not such a document. Once found, its `file` and `marks` may be read as an
   * item sent's are. @since 2.1
   */
  find?(id: string): Promise<SentItem | null>;
}

/** A highlight made on a device, on a page of what was sent: its text, as the device read it from the page. */
export interface DeviceHighlight {
  kind: 'highlight';
  /** Its id on the device, which never changes (a reMarkable's: the page's and the CRDT id of its first fragment). */
  id: string;
  /** The text highlighted, its fragments (one per line on the device) joined. */
  text: string;
  /** Its colour, as people name it ('yellow'). */
  colour: string;
  /** Where in the page's text the device says it starts, if it says. */
  start?: number;
  /** Its colour as it is shown (hex). @since 2.1 */
  hex?: string;
  /**
   * Where the device drew it: a box for each of its fragments (a line, on a reMarkable), in the file's points, `x`
   * from the page's middle and `y` from its top, as `DeviceInk.box`. Where to find its text on the page, not its
   * shape: a PDF reader's highlight follows the glyphs (0251). @since 2.1
   */
  rects?: { x: number; y: number; w: number; h: number }[];
}

/**
 * Ink made on a device (step 3): strokes lying close together (a word written in the margin, a circle, an
 * underline, an arrow), drawn as an SVG of their own.
 */
export interface DeviceInk {
  kind: 'ink';
  /** Its id on the device, which never changes (a reMarkable's: the page's and the CRDT id of its first stroke). */
  id: string;
  /** The strokes, drawn: an SVG document of the component's own making, with nothing in it but paths. */
  svg: string;
  /**
   * Where it is on the page, in the file's points: `x` from the page's middle (left of it negative), `y` from its
   * top; null where the device keeps it relative to something else on the page (a reMarkable's ink on a page with
   * typed text, anchored to the text).
   */
  box: { x: number; y: number; w: number; h: number } | null;
  /**
   * Its strokes where they lie, as `box` is (absent where it is null): each one's points ([x, y] in the file's points,
   * `x` from the page's middle, `y` from its top), its pen's width in points, and its colour (hex), in the order drawn
   * (0251: written into a PDF reader's ink). @since 2.1
   */
  strokes?: { points: [number, number][]; width: number; colour: string }[];
  /**
   * What text it is about (0242: placed by the component, by the text of the page it was made on, `DeviceContext.pdfText`):
   * the words it lies over, the line beside it, or what it was near. Absent where it is about the page alone: on a
   * page added on the device, anchored to typed text, or a page whose text could not be read.
   */
  about?: InkPlace;
}

/** A page of what was sent, with the marks made on it. */
export interface MarkedPage {
  /** The page's id on the device. */
  id: string;
  /** Its page in the file sent, from 0; null for a page added on the device. */
  page: number | null;
  marks: (DeviceHighlight | DeviceInk)[];
}

/** Giving back the marks made on what was sent (step 2: highlights; step 3: ink). */
export interface DeviceMarks {
  /** The marks on an item sent, page by page (only pages with marks). Throws, in words for people. */
  marks(item: SentItem): Promise<MarkedPage[]>;
}

/** Something made on a device, to bring into the workspace (step 5: a notebook). */
export interface Capture {
  /** Its id on the device, which never changes. */
  id: string;
  /** Its version there. */
  version: string;
  /** Its name there, as people see it: the document's title. */
  name: string;
  /** The folders below the component's own place it is in. */
  folder: string[];
}

/** A capture as a document: its body as Markdown, and the files it names (drawings), each named in its own folder. */
export interface CaptureContent {
  markdown: string;
  files: { name: string; bytes: Uint8Array; type: string }[];
}

/**
 * Giving what was made on the device (step 5): what is in the component's own place there, listed; and, where it
 * can (0233), one anywhere on the device, found by its id as the library names it: browsed there, then copied or
 * linked.
 */
export interface DeviceCaptures {
  /** What there is to bring in from the component's own place. */
  list(): Promise<Capture[]>;
  /**
   * One anywhere on the device, by its id (a library entry's): null where there is none, it is gone, or it is not
   * something to bring in. Its `folder`: the folders it is in from the library's top. Reads no document's content
   * where the device can say what it is without. @since 1.6
   */
  find?(id: string): Promise<Capture | null>;
  /** One `list` or `find` gave, as a document: its Markdown naming its files as `filesDir/<name>`. Throws, in words for people. */
  take(capture: Capture, filesDir: string): Promise<CaptureContent>;
}

/** An item of a device's whole library (0181, the Devices view): a folder or a document, never its content. */
export interface LibraryEntry {
  id: string;
  name: string;
  /** Its folder's id: '' at the top. */
  parent: string;
  folder: boolean;
  /** When it last changed (ISO), where the device says. */
  modified: string | null;
}

/**
 * A paragraph of a notebook's typed text, in its style, or a drawing (its handwriting): as the Devices view shows a
 * notebook, and bringing one in writes it. A numbered item has its number, counted from one in each list.
 */
export type NotebookBlock =
  | { kind: 'text'; style: 'plain' | 'heading' | 'bold' | 'bullet' | 'bullet2' | 'check' | 'checked' | 'numbered'; text: string; number?: number }
  /** An SVG of the component's own making (strokes' numbers alone), and its share of the page's width (percent). */
  | { kind: 'drawing'; svg: string; share: number };

/** A document of a device's library opened to read: a file as it is there, or a notebook's pages. */
export type OpenedDocument =
  | { name: string; format: 'pdf' | 'epub'; bytes: Uint8Array }
  | { name: string; format: 'notebook'; pages: NotebookBlock[][] };

/**
 * The device's whole library, to browse (0181, the Devices view): listed, and a document read when it is opened,
 * never otherwise. Nothing of it is written anywhere but the component's own place on this computer.
 */
export interface DeviceLibrary {
  /** Every folder and document (none in the trash); `own`, the folder Kuraa keeps to, where there is one. */
  list(): Promise<{ entries: LibraryEntry[]; own: string | null }>;
  /** A document, read now. Throws, in words, where it is gone or cannot be read. */
  open(id: string): Promise<OpenedDocument>;
}

/**
 * A stroke on a device's page, as it is drawn (0252): in the page's units (`DrawnDocument.dpi` to the inch), `x` from
 * the page's middle (left of it negative), `y` from its top; or, in a group anchored to typed text, from the group's
 * anchor (`PageGroup`). @since 2.1
 */
export interface PageStroke {
  /** Its id on the device, which never changes. */
  id: string;
  /** Its pen, as the device names it ('ballpoint', 'fineliner', 'highlighter', …). */
  pen: string;
  /** Its colour, as CSS has it ('#000000'). */
  colour: string;
  /** How opaque it is drawn, where it is not wholly (a highlighter's). */
  opacity?: number;
  /** How wide it is drawn, in the page's units. */
  width: number;
  /** Its points, `x` and `y` after one another. */
  points: number[];
}

/** A highlight on a page's text: its words, and a rectangle for each line of them, in the page's units. @since 2.1 */
export interface PageHighlight {
  id: string;
  text: string;
  colour: string;
  rects: { x: number; y: number; w: number; h: number }[];
}

/**
 * Strokes kept relative to a character of the page's typed text (a reMarkable's handwriting on a page you have typed
 * on, moving with the text as it is laid out): `paragraph` and `offset` say which character (`offset` past the
 * paragraph's end: its line's end), or `end`, the text's end; its strokes' `x` from `originX`, their `y` from the top
 * of that character's line. @since 2.1
 */
export interface PageGroup {
  id: string;
  anchor: { paragraph: number; offset: number } | 'end';
  originX: number;
  strokes: PageStroke[];
}

/** A paragraph of a page's typed text, in its style (as `NotebookBlock`'s). @since 2.1 */
export interface PageParagraph {
  style: 'plain' | 'heading' | 'bold' | 'bullet' | 'bullet2' | 'check' | 'checked' | 'numbered';
  text: string;
  number?: number;
}

/** A page of a device's document, as the device draws it (0252). @since 2.1 */
export interface DrawnPage {
  /** Its id on the device. */
  id: string;
  /** Its page in the document's PDF, from 0; null for a notebook's page or one added on the device. */
  pdfPage: number | null;
  /** Its size in the page's units, where it is its own (a notebook's page; a PDF's page is as big as the PDF's). */
  size: { width: number; height: number } | null;
  /** What it is drawn on, as the device names it ('P Dots S'), where it says; null for none or a PDF's page. */
  template: string | null;
  /** Strokes placed on the page itself. */
  strokes: PageStroke[];
  /** Strokes kept relative to its typed text. */
  groups: PageGroup[];
  highlights: PageHighlight[];
  /**
   * Its typed text, where it has some: where its block is, how wide, and its paragraphs; and (to edit it: 0252, step 5)
   * its characters as the device keeps them, the paragraphs' text with the newlines between and after them, each with
   * its id there (`ids[i]` is `chars[i]`'s).
   */
  text: { x: number; y: number; width: number; paragraphs: PageParagraph[]; chars?: string; ids?: string[] } | null;
}

/** A document of a device's library, its pages as they are drawn (0252). @since 2.1 */
export interface DrawnDocument {
  name: string;
  format: 'pdf' | 'epub' | 'notebook';
  /** Its version there: another once anything on it changed. */
  version: string;
  /** The page's units to the inch (a Paper Pro's: 229); a PDF's point is `dpi / 72` of them. */
  dpi: number;
  pages: DrawnPage[];
}

/**
 * An edit of a device's page, made in Kuraa (0252, steps 3 and 4): a stroke drawn (in the page's units, on the page
 * itself: `x` from its middle, `y` from its top; a pen and colour the device has, as `DrawnPage` names them, and how
 * wide); a highlight made on a PDF's page (its words, its colour, a rectangle for each line of them, in the same
 * units); or a mark (a stroke, a highlight) deleted by its id. @since 2.1
 */
export type PageEdit =
  | { kind: 'stroke'; page: string; pen: string; colour: string; width: number; points: number[] }
  | { kind: 'highlight'; page: string; colour: string; text: string; rects: { x: number; y: number; w: number; h: number }[] }
  | { kind: 'delete'; page: string; id: string }
  | PageTextEdit;

/**
 * Typed text edited (0252, step 5), by the ids its characters had when read (`DrawnPage.text.ids`), so that it is
 * written beside whatever the device's person typed meanwhile: words inserted after a character (`after`, or the
 * text's start: null), characters deleted (one gone meanwhile let be), and paragraphs' styles set (a paragraph named by
 * the newline before it: `0:0` for the first; a newline this edit inserts, as `new:<insert>:<character>`, counted from
 * 0). Inserts are written in the order given, and one after another at one place stay in that order. @since 2.1
 */
export interface PageTextEdit {
  kind: 'text';
  page: string;
  inserts: { after: string | null; text: string }[];
  deletes: string[];
  styles: { paragraph: string; style: PageParagraph['style'] }[];
}

/**
 * A document's pages read as they are drawn (0252, step 2): each mark where it is, to show; and written (step 3).
 * @since 2.1
 */
export interface DevicePages {
  /** One document of the library, by its id. Throws, in words, where it is gone or cannot be read. */
  read(id: string): Promise<DrawnDocument>;
  /**
   * Edits made to a document's pages, written to the device as edits of their own (never a page replaced): to the
   * document as the device has it now, whatever changed there meanwhile, so a mark gone meanwhile is not deleted again.
   * Its new version, and the id each stroke or highlight added has there (in the order given). Throws, in words, where it cannot.
   * Absent where the device cannot be written; the core gives it only while the person allows it (0252).
   */
  edit?(id: string, edits: PageEdit[]): Promise<{ version: string; added: string[] }>;
}

/** A device opened with a credential: the abilities it has. */
export interface DeviceConnection {
  send?: DeviceSend;
  marks?: DeviceMarks;
  captures?: DeviceCaptures;
  library?: DeviceLibrary;
  /** @since 2.1 */
  pages?: DevicePages;
  /** Be told when the device may have changed something (a tablet finished syncing). Returns how to stop. */
  changes?(onChange: () => void): () => void;
  close(): void;
}

export interface Device {
  /** Its id, which the API names it by and its pairing's file: 'remarkable'. */
  id: string;
  /** What people call it: 'reMarkable'. */
  label: string;
  /** A sentence on what it is. */
  description?: string;
  /**
   * Its pairing (0298): what is entered to pair ('One-time code'), exchanged for what is kept, and what a pairing lets
   * Kuraa do there (`reach`), said before pairing.
   */
  credential: CredentialDeclaration<DeviceAccount>;
  /** Open it with a kept credential. */
  open(credential: string, ctx: DeviceContext): DeviceConnection;
}

/**
 * The core's `devices` service (0196 §5, step 10): the person's devices, reached with their own pairing, given to a
 * feature that `uses` it (`ctx.service<DevicesService>(DEVICES_SERVICE)`), only on a host that is its person's own
 * (null elsewhere: nobody uses another's pairing). Their pairings stay the core's (Settings), and so does rendering
 * the PDF a document is sent as; what is done with the devices (sending, the marks made on what was sent, their
 * libraries, notebooks brought in and linked) is the feature's, and what is drawn into a PDF sent, or read from one,
 * the device's (2.0, 0242). @since 1.4
 */
export const DEVICES_SERVICE = 'devices';

/** Where a PDF Kuraa made says it came from, in its document information (`KuraaOrigin`, 0181). @since 1.4 */
export interface PdfOrigin {
  /** The workspace, by its first commit: the same in every copy of it, shared or not. */
  workspace: string;
  /** What it is called, for people reading the PDF's properties. */
  name: string;
  /** The document, or the folder compiled (ending in `/`, the top level `/`: 0093). */
  path: string;
  /** The commit it was rendered at (null: none yet). */
  commit: string | null;
  /** When it was sent (ISO). */
  sent: string;
}

/** A comment, as the annotations feature gives one: drawn into a PDF sent (0181, step 4), or put into a render (0216: `RenderRequest.comments`, @since 1.7). @since 1.4 */
export interface SentComment {
  quote: { exact: string; prefix?: string; suffix?: string } | null;
  by: string;
  text: string;
  /** A highlight kept, with nothing written: only its passage highlighted, no box. */
  highlightOnly?: boolean;
  replies: { by: string; text: string }[];
}

/** A PDF's text where it lies (DeviceContext.pdfText; the kernel's ShownPage, as the PDF format reads it): each page's lines, each line's characters where they are, in points from its top left. @since 1.4 */
export interface PdfPage {
  width: number;
  height: number;
  lines: { y0: number; y1: number; chars: { ch: string; x0: number; x1: number }[] }[];
}

/** What text ink is about (DeviceInk.about): the words it lies over, the line beside it, or what it was near. @since 1.4 */
export type InkPlace = { how: 'over' | 'beside'; text: string } | { how: 'near'; text: string | null };

/** The core's `devices` service (DEVICES_SERVICE). @since 1.4 */
export interface DevicesService {
  /** The devices this host has, by id and name. */
  devices(): { id: string; label: string }[];
  /** The account a device's pairing reaches, and what it says of it (`limits`), where it is paired here; null where it is not. */
  paired(device: string): Promise<{ account: string; limits?: string } | null>;
  /**
   * Whether a device's pages may be written from Kuraa (0252): the person's switch, kept with the pairing (0298: the
   * Devices feature's settings), off until switched on; null where its pages cannot be written (not paired, or a
   * device that cannot). @since 3.0
   */
  writes(device: string): Promise<boolean | null>;
  /** That switch set; throws, in words, where it cannot be (not paired). @since 3.0 */
  setWrites(device: string, on: boolean): Promise<void>;
  /** A device opened with the person's pairing, once for every workspace; null where it is not paired. */
  connection(device: string): Promise<DeviceConnection | null>;
  /** Be told when a paired device says it changed (a tablet synced). Returns how to stop. */
  onChange(device: string, fn: () => void): () => void;
  /**
   * The PDF a document is sent as (0242): its latest render as a PDF (a folder compiled: its path ending in `/`), as
   * it was rendered; where it came from, for the device to write into it (`DeviceSendOptions.origin`, `sent` now);
   * its title, and the workspace's name, for its name and folder on the device. Throws, in words, where there is none
   * (not rendered as a PDF yet).
   */
  rendered(path: string): Promise<{ pdf: Uint8Array; title: string; workspace: string; origin: PdfOrigin }>;
  /** This workspace as a PDF's origin names it (its first commit); null before anything is committed. */
  workspace(): Promise<string | null>;
  /**
   * A file of the person's own, kept beside their pairings on this computer, never in a workspace (what keeps a linked
   * notebook in step): by a name of lowercase words, digits and dashes, for this workspace alone where `workspace` is
   * said.
   */
  kept(name: string, o?: { workspace?: boolean }): KeptFile;
}

// ---------------------------------------------------------------------------
// Voices (decision 0254): what reads a passage aloud, and when each of its words is said, so that the page marks the
// word being said as it plays. A voice source says one passage at a time (a sentence or a few); the reader in the
// page asks for the next while one plays.

/** One of a voice source's voices. @since 2.2 */
export interface VoiceInfo {
  /** Its id in its source: 'af_heart'. */
  id: string;
  /** What people call it: 'Heart'. */
  name: string;
  /** What it speaks, BCP 47: 'en-US'. */
  language: string;
  /** How good it sounds, beside the system's voices: 'premium' the best. */
  quality: 'default' | 'enhanced' | 'premium';
  /** The other languages it speaks as well (a multilingual voice's), BCP 47 or ISO 639-1. */
  languages?: string[];
}

/**
 * A passage said: its audio, 16-bit mono PCM, and when its words (and, where the voice says, its sentences) are said:
 * each mark a range of the passage as given (UTF-16 units), at seconds from the audio's start, in order. A word the
 * voice says that is not in the passage as written (a number or an address spelled out) is marked as the passage's
 * stretch it was said for. @since 2.2
 */
export interface SaidPassage {
  sampleRate: number;
  pcm: Int16Array;
  marks: { from: number; to: number; at: number; kind: 'word' | 'sentence' }[];
}

/**
 * Voices that say text (0254), in the host: on this computer (Kokoro, its model fetched when first wanted), or by a
 * service the text is sent to. @since 2.2
 */
export interface VoiceSource {
  /** Its id ('kokoro'), as RUN_ID. */
  id: string;
  /** What people call it: 'Kokoro'. */
  label: string;
  /** A sentence on what it is (the Components panel, the player). */
  description: string;
  /**
   * What it says with now, as a short id (its model and version), so that a passage kept from another is not reused:
   * the host keeps what was said, on this computer, by source, this, voice and text.
   */
  version: string;
  /**
   * Where the text goes to be said, named ('ElevenLabs'): absent, nowhere; it is said on this computer. One that
   * sends it is used for a workspace only once the person has said yes there (the host asks, keeps the answer).
   */
  sendsTo?: string;
  /** What the service says it does with what it is sent (kept, learned from), in a sentence or two: said as it asks. */
  privacy?: string;
  /**
   * What the person enters to use it (their own API key, 0298), checked to say whose account it is and what it allows,
   * in words ('Creator plan: 12,000 of 100,000 characters used'). Absent: it needs none.
   */
  credential?: CredentialDeclaration;
  /** What it fetches before it can speak (a model), kept once per computer: listed with the tools. */
  downloads?: RendererDownload[];
  /** Why it cannot speak on this computer at all (no runtime built for it), in words; null where it can, once fetched. */
  unusable?(): Promise<string | null>;
  /** Its voices, whether or not what they need is fetched yet; one with a credential lists those its account has. */
  voices(o?: { credential?: string | null }): VoiceInfo[] | Promise<VoiceInfo[]>;
  /**
   * Say a passage with one of its voices. Rejects, in words for people, where it cannot (not fetched, no key).
   * `around`: the text before and after it (a sentence or so each), for a voice that keeps its tone across passages.
   */
  say(voice: string, text: string, o?: { signal?: AbortSignal; credential?: string | null; around?: { before: string; after: string } }): Promise<SaidPassage>;
}

/**
 * The core's `voices` service (0254): the host's voices, for the reader (a feature that `uses` it), only on a host
 * that is its person's own (null elsewhere: a server says nothing aloud for those it serves). @since 2.2
 */
export const VOICES_SERVICE = 'voices';

/** A voice source as the reader shows it: whether it can speak, and what it would fetch first. @since 2.2 */
export interface VoiceSourceState {
  id: string;
  label: string;
  description: string;
  sendsTo?: string;
  /** The languages its voices speak (BCP 47), whether or not they can be said yet: what it would be offered for. */
  languages: string[];
  /** Whether its voices can be said now. */
  ready: boolean;
  /** Why it cannot be used here at all, in words: null where it can. */
  unusable: string | null;
  /** What it fetches before it can speak, as it stands; null where it fetches nothing. */
  download: { bytes: number; state: 'absent' | 'downloading' | 'ready' | 'removing'; progress?: string; error?: string } | null;
  /** What the service says it does with what it is sent. */
  privacy?: string;
  /** What is entered to use it, where it needs something; and whose it is, once entered (null: not yet). */
  credential?: { label: string; placeholder?: string; help?: string };
  account?: { name: string } | null;
  /** For one that sends the text away: whether the person has said yes to that for this workspace. */
  consented?: boolean;
}

/** @since 2.2 */
export interface VoicesService {
  /** The voice sources, as they stand. */
  sources(): Promise<VoiceSourceState[]>;
  /** The voices that can be said now, each with its source's id. */
  voices(): Promise<(VoiceInfo & { source: string })[]>;
  /**
   * Say a passage (each time: what was said is kept by whoever asks, 0298). Refused (403) with a voice that sends the
   * text away, until the person has said yes for this workspace.
   */
  say(source: string, voice: string, text: string, o?: { signal?: AbortSignal; around?: { before: string; after: string } }): Promise<SaidPassage>;
  /** A source's version (`VoiceSource.version`): what it says is said anew once it changes. 404 where there is none. */
  version(source: string): string;
  /** Fetch what a source needs before it can speak (joining a fetch under way); `sources()` says how far it has come. */
  fetch(source: string): void;
  /** Say yes (or no again) to a source's sending this workspace's text away. */
  consent(source: string, yes: boolean): Promise<void>;
}

// ---------------------------------------------------------------------------
// Format services (decision 0219)

/**
 * What the host does for a shown type (0198), beyond serving its file's bytes: routes of its own, under
 * `/api/formats/<type>/<path>`, for that type's view in the page to ask (0219: office documents, edited by
 * LibreOffice in the host), and what it fetches when first needed. @since 1.2
 */
export interface FormatService {
  /** The id of the shown type it serves ('office'): its routes' paths are under it. */
  type: string;
  /** What people call it: 'LibreOffice'. */
  label: string;
  /** What it fetches when first needed, listed with the tools whether or not code runs here (as a renderer's, 0135). */
  downloads?: RendererDownload[];
  /** Opened for a workspace the first time its routes are asked there, where the host has the type; closed when the host stops. */
  open(ctx: FormatServiceContext): FormatServiceSession;
}

/** What the host gives a format service for one workspace. @since 1.2 */
export interface FormatServiceContext {
  /** The workspace's folder, as an id for what the service keeps per workspace (never to read or write in: `read`, `write`). */
  readonly workspace: string;
  /** Whether a workspace path is a file of its type, there and on (by its name, as the file list says). */
  isOfType(path: string): boolean;
  /** A file's bytes: a plain file in the workspace, never through a link, nor in .git. Rejects, in words for people. */
  read(path: string): Promise<Uint8Array>;
  /** Whether this host's person may change a file (a member who may only read it may not). */
  canWrite(path: string): Promise<boolean>;
  /**
   * Write a file of its type whole, in place of what is there (or anew), and commit it, credited to `by`, in its
   * space. Rejects, in words for people, where it is not of its type, the person may not change it, or git is busy
   * outside the app.
   */
  write(path: string, bytes: Uint8Array, o: { message: string; by?: { name: string; email: string } | null }): Promise<void>;
  log(message: string): void;
}

/** A format service opened for one workspace. @since 1.2 */
export interface FormatServiceSession {
  routes: FormatRoute[];
  close?(): void | Promise<void>;
}

/** A request to one of a format service's routes: /api/formats/<type>/<path>. @since 1.2 */
export interface FormatRequest {
  method: FormatRoute['method'];
  /** What follows /api/formats/<type>/. */
  path: string;
  query: URLSearchParams;
  /** The JSON body, if any. */
  body: unknown;
  /** Who asked, as the page says (absent if it says nothing). */
  person: { name: string; email: string } | null;
  /** Aborted when the request is (the page went away): a long poll stops waiting. */
  signal: AbortSignal;
}

/** What a format service's route answers: JSON, or bytes of a type (a tile's PNG). @since 1.2 */
export interface FormatResponse {
  status?: number;
  json?: unknown;
  bytes?: Uint8Array;
  /** The bytes' media type: one of the image types (`image/png`, `image/jpeg`, `image/webp`), or else they are a download. */
  type?: string;
}

/** @since 1.2 */
export interface FormatRoute {
  method: 'GET' | 'POST';
  /** What follows /api/formats/<type>/: exact. */
  path: string;
  handle(req: FormatRequest): FormatResponse | Promise<FormatResponse>;
}

// ---------------------------------------------------------------------------
// Components

export interface RunComponent {
  /** The major version of the contract it was written for (RUN_API_VERSION); stamped by defineRunComponent. */
  apiVersion: number;
  /** The minor version of the contract it was written for (0196); stamped by defineRunComponent. Absent, 0. */
  apiMinor?: number;
  name: string;
  /** Languages. */
  engines?: Engine[];
  /** Places to run processes. */
  environments?: Environment[];
  /** Toolchains processes may use, downloaded on request (decision 0045). */
  tools?: Tool[];
  /** Places the workspace keeps a copy and syncs with: the online copy (decision 0059). */
  syncs?: Sync[];
  /** Renderers of documents that need no environment (decision 0107). */
  renderers?: Renderer[];
  /** Reference libraries people cite from, by their own credential (decision 0177). */
  references?: ReferenceSource[];
  /** Devices people send documents to, by their own pairing (decision 0181). */
  devices?: Device[];
  /** What the host does for shown types beyond serving their bytes (decision 0219: office documents). @since 1.2 */
  formats?: FormatService[];
  /** Voices that read aloud (decision 0254). @since 2.2 */
  voices?: VoiceSource[];
  /**
   * The open-source projects it rests on, for Settings › Acknowledgments (0267): a library it brings, or a program it
   * runs where it is installed (`group: 'programs'`). Shown while it is loaded. @since 3.0
   */
  acknowledges?: Acknowledgment[];
}

export function defineRunComponent(component: Omit<RunComponent, 'apiVersion' | 'apiMinor'>): RunComponent {
  return { apiVersion: RUN_API_VERSION, apiMinor: RUN_API_MINOR, ...component };
}

// ---------------------------------------------------------------------------
// Helpers for components

/**
 * A program on PATH or in one of `dirs` (apps started from the macOS Dock get a short PATH), found as `which`
 * finds one: a file that may be run (on Windows, with one of PATHEXT's extensions); a path is taken if it is one.
 * Only in the folders listed: on Windows `which` looks in the current folder first, as cmd.exe does, which is
 * not where a program was asked for.
 */
export function findExecutable(name: string, dirs: string[] = []): string | null {
  const listed = [...(process.env.PATH ?? '').split(delimiter), ...dirs, '/usr/local/bin', '/opt/homebrew/bin', '/usr/bin'].filter(Boolean);
  const found = which.sync(name, { path: listed.join(delimiter), all: true, nothrow: true }) ?? [];
  return found.find((f) => /[\\/]/.test(name) || listed.some((d) => join(d, basename(f)) === f)) ?? null;
}

/**
 * A PathView over fixed folders inside, mapping host folders (and mounts) onto
 * them. The longest folder that holds a path wins (scratch may lie inside the
 * workspace on the host), and a path that climbs out of every folder with `..`
 * is refused: a process names paths for the host to read. Host paths follow the
 * host's rules (`hostPaths`; on Windows C:\… with backslashes), paths inside
 * are POSIX.
 */
export function mappedView(host: { workspace: string; scratch: string; files: string }, inside: { workspace: string; scratch: string; files: string }, mounts: Mount[] = [], hostPaths: typeof posix = process.platform === 'win32' ? win32 : posix): PathView {
  const rules = [hostPaths, posix] as const;
  const pairs = [
    ...mounts.map((m) => [hostPaths.normalize(m.host), m.inside] as const),
    ...(['workspace', 'scratch', 'files'] as const).map((k) => [hostPaths.normalize(host[k]), inside[k]] as const),
  ];
  const swap = (p: string, from: 0 | 1) => {
    const { sep } = rules[from];
    const clean = rules[from].normalize(p);
    let best: readonly [string, string] | null = null;
    for (const pair of pairs) {
      const a = pair[from];
      const within = clean === a || clean.startsWith(a.endsWith(sep) ? a : `${a}${sep}`);
      if (within && (!best || a.length > best[from].length)) best = pair;
    }
    if (!best) throw new Error(`Not in a shared folder: ${p}`);
    // The rest of the path, with the other side's separators.
    return best[from === 0 ? 1 : 0] + clean.slice(best[from].length).split(sep).join(rules[from === 0 ? 1 : 0].sep);
  };
  return { ...inside, inside: (p) => swap(p, 0), outside: (p) => swap(p, 1) };
}

/** A size as policies give them ('2g', '512m', '100k', or bytes), in bytes; null if it is not one. */
export function parseSize(size: string): number | null {
  const m = /^\s*(\d+(?:\.\d+)?)\s*([kmgt]?)b?\s*$/i.exec(size);
  if (!m) return null;
  return Math.floor(Number(m[1]) * 1024 ** ' kmgt'.indexOf((m[2] || ' ').toLowerCase()));
}

/**
 * The core's `runs` service (0319): this device's runs of code, for the component that shares them with the
 * workspace's other devices (the code component, on its shelf of the device's data), given to a feature that `uses`
 * it (`ctx.service<RunsService>(RUNS_SERVICE)`). The core runs the code and keeps each chunk's latest run; what goes
 * to the other devices, and how, is the component's. @since 3.1
 */
export const RUNS_SERVICE = 'runs';

/** The core's `runs` service (RUNS_SERVICE). @since 3.1 */
export interface RunsService {
  /**
   * The latest run of each chunk this device keeps, by document: those of documents every device of the workspace
   * reads (0066: a space's documents' runs stay on the devices that read it).
   */
  cached(): Promise<{ path: string; runs: RunRecord[] }[]>;
  /** This device's runs of a document waiting or under way. */
  pending(path: string): RunRecord[];
  /** Forget runs of this device's (another device's person cleared them); returns those forgotten, by document. */
  forget(ids: ReadonlySet<string>): Promise<{ path: string; ids: string[] }[]>;
  /** Be told when what `cached` gives may have changed. Returns how to stop. */
  onCacheChanged(fn: () => void): () => void;
  /** Be told of each change of a run here: queued, running, finished, cancelled. Returns how to stop. */
  onRun(fn: (run: RunRecord) => void): () => void;
  /** Tell the people with a document open that other devices' runs of it came (or changed), or went. */
  changed(path: string, added: RunRecord[], removed: string[]): void;
  /**
   * Show other devices' runs with this device's own: a document's runs, those under way, and clearing them (one
   * component at a time; the last to share is asked). Returns how to stop.
   */
  share(shared: SharedRuns): () => void;
}

/** Other devices' runs, as the component sharing them has them (RunsService.share). @since 3.1 */
export interface SharedRuns {
  /** Their finished runs of a document, each saying the device it ran on (`device`), less those cleared. */
  runs(path: string): Promise<RunRecord[]>;
  /** Their runs of a document waiting or under way. */
  pending(path: string): Promise<RunRecord[]>;
  /** Every run cleared, here or on another device: neither this device's nor another's is shown. */
  hidden(): Promise<Set<string>>;
  /** Clear their runs of a chunk (of its code, or at its place), or all of a document's, on every device; returns those cleared. */
  hide(path: string, chunk?: ChunkRef): Promise<string[]>;
  /** This device's person cleared these runs of its own: the others stop showing them. */
  cleared(ids: string[]): void;
}
