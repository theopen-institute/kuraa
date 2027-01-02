import * as _kuraa_writer_feature_kit from '../feature-kit/index.js';
import { ContributionPoint, Contributed } from '../feature-kit/index.js';
import { Writable, Readable } from 'node:stream';
import { Download } from '../host-kit/index.js';

/**
 * A comment sent out of Kuraa with the passage it is on (as an annotation names it; null: on the whole document), by
 * whom, its text and its replies: drawn into a PDF sent to a device (0181, step 4) or put into a render (0216).
 */
interface SentComment {
    quote: {
        exact: string;
        prefix?: string;
        suffix?: string;
    } | null;
    by: string;
    text: string;
    /** A highlight kept, with nothing written: only its passage highlighted, no box. */
    highlightOnly?: boolean;
    /** Its replies, in order; `date`, when each was made (`@since kuraa.run.renderers 1.4`). */
    replies: {
        by: string;
        text: string;
        date?: string;
    }[];
    /**
     * When it was made, ISO 8601.
     * @since kuraa.run.renderers 1.4
     */
    date?: string;
    /**
     * Its thread is resolved: sent to what can mark it so (Word), and not to what cannot.
     * @since kuraa.run.renderers 1.4
     */
    resolved?: boolean;
    /**
     * In a book joined from several documents (0093), the identifier where the comment's own document begins in it (its
     * anchor, 0182): its words are found only in that document's part, which runs to where the next document begins
     * (RenderRequest.parts). One
     * on the whole document is at the start of that part; one whose words are not found there is left out (0999).
     * @since kuraa.run.renderers 1.2
     */
    within?: string;
}
/**
 * How a converted file's Markdown marks where a comment is (0199): `start` before the words it is on, `end` after
 * them, both together where it is on no words.
 */
declare const commentMarks: (id: string) => {
    start: string;
    end: string;
};
/** What installing or removing packages came to (0014). */
interface PackageResult {
    ok: boolean;
    /** What to tell the person. */
    message: string;
    /** The installer's output, for when something went wrong. */
    log: string;
    /** A fresh session is needed to use what changed (e.g. system libraries were added). */
    restart: boolean;
}
/** A package as a workspace has it (0014), as the run contract's package managers list it and the page shows it. */
interface PackageInfo {
    name: string;
    version: string;
    /** In the workspace's own library, or part of the environment (its image). */
    source: 'workspace' | 'environment';
}
/**
 * A format a document is rendered to, by its id: one of Kuraa's own ('html', 'docx', 'pdf', 'epub'), or one a renderer
 * describes (0196, step 9), its id its publisher's (`acme.slides`).
 */
type RenderFormat = string;
/**
 * Links the host resolved for a render (0182: a document by its id, `doc:k7f3q2`), by their address as written: where
 * each goes (`#…`, a section of a book joined from several), or null for its words alone; and, for one whose text is its
 * address (an autolink), the text it reads as (null: as written). What a component resolving them gives (host-kit's
 * `RenderLinks.resolve`), and what a renderer is given (run-kit's `RenderRequest.links`).
 */
type ResolvedLinks = {
    [href: string]: {
        to: string | null;
        text: string | null;
    };
};
/** One piece of a chunk's output, in the order it was produced (the session keeps them, its model says so). */
type ChunkOutput = {
    type: 'text';
    text: string;
} | {
    type: 'message';
    text: string;
} | {
    type: 'warning';
    text: string;
} | {
    type: 'error';
    text: string;
} | {
    type: 'note';
    text: string;
} | {
    type: 'image';
    mime: string;
    data: string;
    width: number;
    height: number;
} | {
    type: 'table';
    columns: string[];
    types: string[];
    data: string[][];
    rownames: string[] | null;
    nrow: number;
    ncol: number;
};
/**
 * Which chunk a run belongs to. Chunks have no ids in the file, so a client
 * matches outputs to chunks by label, then by code, then by position.
 */
interface ChunkRef {
    /** The chunk's label, if it has one. */
    label: string | null;
    /** Position among the document's runnable chunks. */
    index: number;
    /** hashText of the chunk's code when it ran. */
    codeHash: string;
    /** Only part of the chunk ran (a line or a selection). */
    partial?: boolean;
    /**
     * The state a session reaches by running the document from the top down to this chunk, in order, from a fresh start
     * (0842): a hash of `from` and the chunk's code and the options that change what runs. Absent from older pages.
     * @since kuraa.run.engines 1.1
     */
    key?: string;
    /** The key of the chunk above it that the same engine runs; FRESH_STATE for the first (0842). @since kuraa.run.engines 1.1 */
    from?: string;
}
type RunState = 'queued' | 'running' | 'done' | 'failed' | 'interrupted' | 'cancelled';
/**
 * A chunk's run as a session remembers it. A session's steps, in the order they
 * ran, say what it holds: which version of which chunk it has run.
 */
interface RunStep {
    label: string | null;
    index: number;
    codeHash: string;
    /** The whole chunk ran, without an error. */
    complete: boolean;
}
/** What a run's outputs were computed from: what its session had run before it. */
interface RunBasis {
    /** The session it ran in. */
    session: string;
    steps: RunStep[];
    /**
     * The state its session held as it began (0842): FRESH_STATE, a chunk's key, or null where it held what no reading
     * of the document makes. Absent from older hosts. @since kuraa.run.engines 1.1
     */
    at?: string | null;
}
/**
 * What an output was made from (0081): the commit of each history its code could read, and the files it
 * could read that differed from them. Enough to put those files together again, as they were.
 */
interface MadeFrom {
    /** The workspace's own branch, at the commit it was on (null: none yet). */
    commit: string | null;
    /** Each space its code could read (0066), with the commit it was read at. */
    spaces: {
        id: string;
        commit: string;
    }[];
    /** Files its code could read that differed from those commits (edited, new or taken away): the first 50. */
    uncommitted: string[];
    /** How many more there were. */
    more?: number;
}
interface RunRecord {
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
    by: {
        name: string;
        color: string;
    };
    /** The device (its key) that asked for it, where the one it ran on ran it for another (1159): whose person it is shown as by. */
    askedFrom?: string;
    /** The device of the workspace it ran on, when that is another device than the one showing it (0058). */
    device?: string;
    /** Waiting on the device that asked for it until `device`, which would run it, is online (0368). */
    waiting?: boolean;
    queuedAt: string;
    finishedAt: string | null;
    ms: number | null;
}

/**
 * A shell command updating apt's package lists, trying up to three times while
 * any could not be fetched (a mirror not reached, a mirror in the middle of a
 * sync), with a pause between that grows. After the third it goes on with what
 * it has, as a single `apt-get update` would: what fails then says why.
 * POSIX sh, for a Containerfile's RUN (`&&` after it) and for scripts run with
 * `set -eu`. apt before 2.1.16 does not know the option and ignores it.
 */
declare const APT_UPDATE: string;

/** The state of a session where nothing has run (0842): the key above a document's first chunk. @since kuraa.run.engines 1.1 */
declare const FRESH_STATE = "fresh";
/** A state's key as pages make them (0842), or FRESH_STATE: anything else is no key. @since kuraa.run.engines 1.1 */
declare const STATE_KEY: RegExp;
/** The most files with changes not yet committed that a record names (MadeFrom.uncommitted). */
declare const MADE_FROM_NAMED = 50;
/** What an output was made from (0081), read back from a file or another device: its shape checked, or null. */
declare function checkMadeFrom(v: unknown): MadeFrom | null;

interface Policy {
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
     * Workspace paths it must not see at all, under any spelling of their names
     * (a disk that takes `PAY.CSV` for `pay.csv`, or another Unicode form, takes
     * both for one file). `.git` by default: code that could write a git hook there
     * would escape the sandbox the next time git runs. A folder holding a hidden
     * file may be shown read-only, whatever `workspace` says (0137): an environment
     * shows it as a folder of its own, of only what may be seen, so its code writes
     * nothing there.
     */
    hide: string[];
}
declare const DEFAULT_POLICY: Policy;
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
interface PathView {
    workspace: string;
    scratch: string;
    files: string;
    /** A host path inside one of the three folders, as the process sees it. */
    inside(hostPath: string): string;
    /** A path the process gave, as a host path (to read what it wrote to scratch). */
    outside(insidePath: string): string;
}
/** A further host folder the process sees, at a fixed path inside (a package library, say). */
interface Mount {
    host: string;
    inside: string;
    access: 'read-only' | 'read-write';
}
/**
 * How to provision a container with what an engine's command needs (R and its
 * packages, say). Environments that run containers build it; others ignore it
 * and must already have the program.
 */
interface ImageRecipe {
    /** A Containerfile. */
    containerfile: string;
    /** Files to put next to it (the build context), by name. */
    context?: Record<string, string>;
}
interface StartRequest {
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
    command(view: PathView): {
        argv: string[];
        cwd: string;
        env?: Record<string, string>;
    };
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
interface SandboxProcess {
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
     * For an environment that shows the process some of the workspace as it was when it started (a folder holding a
     * hidden file shown as a folder of its own, 0137): show it as it is now. Asked before each run of a long-lived
     * process. False where only a new process can (a folder added or taken away there): its session is started afresh.
     */
    refresh?(): Promise<boolean>;
    /**
     * Resolves once the process has ended and what it wrote to stdout and stderr
     * has been read. Never rejects. `reason` says, for people, why the environment
     * ended it, if it did (it went past a limit of the policy).
     */
    exited: Promise<{
        code: number | null;
        signal: string | null;
        reason?: string;
    }>;
}
interface EnvironmentStatus {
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
interface Environment {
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
    /**
     * How long, in ms, code in it may still look up a file it looked up before after the file was replaced on the
     * host's disk (saved by writing a new file and renaming it over the old), and not find it: a virtual machine's view
     * of the host's files keeping the names it looked up. The host waits this out before a run, after a file was saved
     * just after the last. None (0) where processes see the disk itself.
     */
    namesKeptMs?: number;
    /** Whether it can run processes now, and what to tell people (why not, or what it is). */
    check(options: unknown): Promise<EnvironmentStatus>;
    /** Start a process. `options` are its component's (1000 M1), as the device's owner set them. */
    start(req: StartRequest, options: unknown): Promise<SandboxProcess>;
}
/** What the host gives an engine for one workspace: its sessions and its package manager both get this. */
interface ComponentContext {
    /** Where its processes run: start every one through this. */
    environment: Environment;
    /** The environment's options (its component's, 1000 M1: as its manifest declares them and the device's owner set them), to pass to its start(). */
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
    /** This engine's options: its component's (1000 M1), as its manifest declares them and the device's owner set them, its defaults filled in. */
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
interface EngineContext extends ComponentContext {
    /** The session's scratch folder on the host (writable by its processes): see PathView. */
    scratch: string;
    /** Install packages for the workspace (the host checks it is allowed, and runs one install at a time). */
    install(refs: string[]): Promise<PackageResult>;
    /** Remove packages from the workspace's library. */
    remove(names: string[]): Promise<PackageResult>;
    /** Packages the session loaded from the environment itself (not the workspace's library), to record. */
    usedFromEnvironment(packages: {
        name: string;
        version: string;
    }[]): void;
}
interface RunRequest {
    id: string;
    code: string;
    /** The chunk header, e.g. `r label, fig.width = 6`. */
    header: string;
    /** The document's folder, on the host. */
    dir: string;
    /**
     * Start from this kept state (0842: one `kept` names, or FRESH_STATE) in place of the state the session holds, for an
     * engine that keeps them (EngineSession.keeps). @since kuraa.run.engines 1.1
     */
    restore?: string;
    /** Keep the state after this run under this key, if it runs in full and the engine judges it worth keeping (0842). @since kuraa.run.engines 1.1 */
    keep?: string;
}
interface RunResult {
    outputs: ChunkOutput[];
    interrupted: boolean;
    /** Whether it started from the state `restore` named (0842); absent where none was asked. @since kuraa.run.engines 1.1 */
    restored?: boolean;
    /** The states the session keeps now, by key (0842): those an engine that keeps them still holds. @since kuraa.run.engines 1.1 */
    kept?: string[];
}
/**
 * A running session. The host calls run() one request at a time, and may call
 * interrupt() or stop() at any moment, also while the session is still starting:
 * stop() then must keep its process from starting at all. A session that cannot
 * start rejects `ready` and resolves `ended`.
 */
interface EngineSession {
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
    /**
     * Whether it keeps states and goes back to them (0842: RunRequest.keep and restore), asked once `ready` has resolved.
     * Absent: it does not. @since kuraa.run.engines 1.1
     */
    keeps?(): boolean;
}
interface Engine {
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

/** A format as people see it and as its output is named and sent (0196, step 9). */
interface RenderFormatInfo {
    id: RenderFormat;
    /** What people call it: 'Word', 'Slides'. */
    label: string;
    /** Its output's file extension, with the dot: '.docx'. */
    extension: string;
    /** Its output's media type: 'application/pdf'. One that is HTML is shown, opened alone, with nothing it may run. */
    mediaType: string;
}
/** Kuraa's own formats: their names and their outputs'. */
declare const STANDARD_FORMATS: readonly RenderFormatInfo[];
interface RenderContext extends ComponentContext {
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
interface RenderTools {
    /**
     * Use a tool in this render: the mounts, PATH and environment variables its
     * processes need, or why it cannot be used. Adds the parts the workspace
     * records first, where the host allows it.
     */
    use(id: string): Promise<ToolUse>;
}
type ToolUse = {
    ok: true;
    /** Read-only. */
    mounts: Mount[];
    /** Folders inside, to put first on PATH. */
    path: string[];
    env: Record<string, string>;
} | {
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
 * Links the host resolved for a render (0182): host-kit's `ResolvedLinks` under the name run-kit gave them, which is
 * host-kit's contribution point's (`RenderLinks`, what resolves them).
 * @deprecated Since 0792 R7: `ResolvedLinks`. Kept until run-kit's next planned major (0434 §2).
 */
type RenderLinks = ResolvedLinks;
/**
 * A block's drawing, for a render (0196, step 12): the block's language (its first class, lowercase) and its text, as
 * renderDrawingText has it, and the drawing, an SVG file in the render's scratch (relative to it: `drawings/….svg`).
 */
interface RenderDrawing {
    language: string;
    text: string;
    file: string;
}
/** A block's text as drawings are matched by it: its lines' ends `\n`, without what is blank at its end (the kernel's `drawingText`, as format-kit gives it). */
declare const renderDrawingText: (text: string) => string;
interface RenderRequest {
    /**
     * The document, on the host: inside the workspace, or, joined from several
     * (0093), a file the host made, with the files it names beside it (a Word
     * template, a cover: 0106), which a renderer reads as they are.
     */
    input: string;
    /**
     * The document's text in place of its file's, where the host has put the documents it includes into it (1158): what
     * it refers to is still relative to `input`. A renderer that does not take it reads the file, the includes as written.
     * @since kuraa.run.renderers 1.5
     */
    text?: string;
    format: RenderFormat;
    /**
     * Folders on the host (inside the workspace) where what the document refers
     * to (images, a bibliography) is found, besides its own: a folder compiled
     * from documents in several (0093). Renderers that cannot use them leave them.
     */
    resources?: string[];
    /** Links resolved by the host (0182): a renderer that cannot change them leaves them as they are. */
    links?: ResolvedLinks;
    /**
     * Blocks drawn by block renderers (0196, step 12): each fenced block of the language whose text is the one given
     * (renderDrawingText: its lines' ends `\n`, nothing blank at its end) shown as the drawing in place of the block,
     * an image. A renderer that cannot leaves the blocks as text.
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
     * own (Word's comments): each on the words it quotes, found as a reader sees the text, its replies after it, in
     * its thread, and the thread marked resolved where it is, as the format can say so; one on the whole document, or whose words are not found, at the start of
     * the text, saying so; a highlight with nothing written left out. What a comment says is text: nothing in it is
     * markup of the document's format. Given only for a format the renderer names in `takesComments`. In a book joined
     * from several documents (0999), each names where its document begins (`within`): found only in that document's part
     * (to where the next of `parts` begins), at its start where it is on the whole document, and left out where its words
     * are not there.
     */
    comments?: SentComment[];
    /**
     * In a book joined from several documents (0999): the identifiers where each of its documents begins, in the book's
     * order (its anchors, 0182). A document's part runs from its own to the next. Given with comments that name them.
     * @since kuraa.run.renderers 1.2
     */
    parts?: string[];
    /**
     * The person the file is to name as its author (0458), in its own details (a PDF's document information, Word's
     * properties, a page's `<meta name="author">`, an EPUB's creator), printed nowhere on it: only where the document
     * names none itself (its header's `author:`). A name as people write it, on one line, for the renderer to escape.
     * Given only for a format the renderer names in `takesAuthor`.
     * @since kuraa.run.renderers 1.3
     */
    author?: string;
}
interface RenderResult {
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
    needs?: {
        tool: string;
    };
    /**
     * Where it was given `comments`: how many it put on their words, and how many at the start (on the whole document,
     * or their words not found). The host says so after its message.
     */
    comments?: {
        placed: number;
        atStart: number;
        /** In a book (0999): how many it left out, their words not in their document's part. @since kuraa.run.renderers 1.2 */
        leftOut?: number;
    };
}
/**
 * A renderer (decision 0107): renders documents without an environment, so
 * without Podman, running no code of theirs. It is given what it reads: the
 * document, and the files of the workspace it refers to only as the host lets
 * it have them (`RendererContext.read`). Where both a renderer and an engine
 * render a file type, the renderer does, unless it says the engine should
 * (`prefersEngine`: a PDF asking for LaTeX) and one is there.
 */
interface Renderer {
    /** Lower-case letters, digits and dashes. */
    id: string;
    label: string;
    /** File extensions it renders, lower case, with the dot: ['.md']. */
    extensions: string[];
    /**
     * What it reads besides files of its `extensions` (0428 §4): forms a document's type may give its text in, by the
     * names the type gives them (`DocumentType.interchange`: `'pandoc'`, Pandoc's Markdown), the one it would rather
     * first. A document of any type that gives one is rendered through it (the host gives the renderer the document in
     * that form, in a file of the renderer's first extension where its own text is another). Not a type whose documents
     * run code (a block its `semantics.code` says runs), which renders where code runs. Devices still offer
     * renders to each other by `extensions`.
     */
    reads?: string[];
    /** The formats it renders to: Kuraa's own, and those it describes. */
    formats: RenderFormat[];
    /** The formats it renders to that are not Kuraa's own, described (0196, step 9). */
    describes?: RenderFormatInfo[];
    /** Why it cannot render to a format here (a program it needs is not on this computer), or null. */
    unavailable(format: RenderFormat): Promise<string | null>;
    /** Why this render is better made where code runs (a PDF asking for LaTeX), or null. */
    prefersEngine?(req: RenderRequest): Promise<string | null>;
    /**
     * The formats it puts a document's comments into, as their own (`RenderRequest.comments`): ['docx']. To a renderer
     * without, the host gives none, and they are left out of what it makes: putting them in is the renderer's (0311:
     * render-pandoc's and engine-r's each do it for Word).
     */
    takesComments?: RenderFormat[];
    /**
     * The formats whose files it names an author in (`RenderRequest.author`): ['docx', 'pdf']. To a renderer without, the
     * host gives none, and what it makes is left as it made it.
     * @since kuraa.run.renderers 1.3
     */
    takesAuthor?: RenderFormat[];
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
    downloads?: Download[];
    /**
     * What a host's render page runs for it (0300, 0426 H7), where the host runs no WebAssembly itself (an iPhone's): the
     * programs it has for the page here, and the files the hub serves the page for them. The host imports no renderer:
     * it asks each renderer's `page`, in the order they were loaded.
     */
    page?: RendererPage;
}
/** A file to convert into Markdown (0116). */
interface ConvertRequest {
    /** The file, in the render's scratch folder. */
    input: string;
    /**
     * Whether to keep the comments it holds (a Word document's, 0199): each marked in the Markdown where it is
     * (`commentMarks`) and given in `ConvertResult.comments`. Without it, comments are left out.
     */
    comments?: boolean;
}
/** A comment a converted file held (0199): its text (Markdown), who wrote it and when, where the file says. */
interface ConvertedComment {
    /** As the Markdown's marks name it. */
    id: string;
    body: string;
    author: string | null;
    /** ISO 8601, where the file says. */
    date: string | null;
    /**
     * The comment it answers, by its id: the one its thread begins with. None: it begins one.
     * @since kuraa.run.renderers 1.4
     */
    replyTo?: string;
    /**
     * Its thread is resolved, said of the comment that begins it.
     * @since kuraa.run.renderers 1.4
     */
    resolved?: boolean;
}

interface ConvertResult {
    ok: boolean;
    /** The Markdown (pandoc's), its images named by the paths in `media`. */
    markdown?: string;
    /** Media it held: each one's path as the Markdown names it, and where it is, relative to scratch. */
    media?: {
        name: string;
        file: string;
    }[];
    /** The comments it held, where they were asked for (`ConvertRequest.comments`), marked in `markdown`. */
    comments?: ConvertedComment[];
    /** In plain words: what was made, or why not. */
    message: string;
    log: string;
}
/** What the host gives a renderer for one render. */
interface RendererContext {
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
     * the programs it carries on files handed to it (0300). Absent, a renderer runs its WebAssembly itself.
     */
    webAssembly?: WebAssemblyJobs;
    /**
     * The contributions of the workspace's components in use to one of a format's own contribution points (0906), its
     * component's manifest providing it in the token's major (format-pandoc's `format-pandoc.callouts`, the callout kinds
     * components add): a format runs no part of its own to gather them, so the host gathers them for what renders its
     * documents, which names the point in its manifest's `uses`. From those whose manifests name the point; what each is
     * is as given, for the renderer to check. None for a point no format here provides. Absent on a host before 1.1.
     * @since kuraa.run.renderers 1.1
     */
    contributions?<T>(point: ContributionPoint<T>): Contributed<T>[];
}
/** A program's files, by path ('work/a.md', 'out/document.typ'), as bytes (0300). */
type JobFiles = Record<string, Uint8Array>;
/**
 * One run of a program (0300), given these files and nothing else: its folders are those their paths begin with
 * (work/, out/), seen by it as /work and /out.
 */
interface ProgramJob {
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
/** What a job came to (0300). */
interface ProgramRun {
    /** Its exit status: 0, done. */
    code: number;
    /** What it wrote: each file it made or changed, by its path as in the job. */
    files: JobFiles;
    /** What it printed. */
    said: string;
    /** Why it failed, where it says so other than by printing (Typst's diagnostics). */
    error?: string;
}
/** Somewhere WebAssembly runs, for a host that runs none (0300): a sealed page of the app's, its programs carried. */
interface WebAssemblyJobs {
    /** The programs it has: 'pandoc', 'typst'. */
    programs: string[];
    /** A job, run; given up, its program stopped, when `signal` aborts. */
    run(job: ProgramJob, signal: AbortSignal): Promise<ProgramRun>;
}
/**
 * A file the hub serves a render page (0300, 0426 H7), under its render tools: one of this computer's to send as it is
 * (`file`, a path), or the bytes made for it (`text`), and its media type.
 */
interface RenderPageFile {
    file?: string;
    text?: string;
    type: string;
}
/**
 * What a renderer gives a host's render page (0426 H7): the programs the page runs for it (`ProgramJob.program`), and
 * the files the page loads them from. Names are one namespace for the hub's render tools: the first renderer to give
 * a name serves it.
 */
interface RendererPage {
    /** The programs it has for the page here ('pandoc', 'typst'): what the page will say it has, once it has connected. */
    programs(): string[];
    /** A file the page may have, by its name under the render tools ('tools.json', 'pandoc.wasm'); null for any other. */
    file(name: string): Promise<RenderPageFile | null>;
}
/** Renders documents of some file types to some formats, through the engine's environment. */
interface DocumentRenderer {
    /** File extensions it renders, lower case, with the dot: ['.rmd', '.md']. */
    extensions: string[];
    /** The formats it renders to: Kuraa's own, and those it describes. */
    formats: RenderFormat[];
    /** The formats it renders to that are not Kuraa's own, described (0196, step 9). */
    describes?: RenderFormatInfo[];
    /** The formats it puts a document's comments into, as their own (`RenderRequest.comments`), as a Renderer's. */
    takesComments?: RenderFormat[];
    /** The formats whose files it names an author in (`RenderRequest.author`), as a Renderer's. @since kuraa.run.renderers 1.3 */
    takesAuthor?: RenderFormat[];
    render(ctx: RenderContext, req: RenderRequest): Promise<RenderResult>;
}

interface PackageContext extends ComponentContext {
    /**
     * Commit files the manager changed in the workspace (its manifest), crediting whoever asked. Written beside the
     * host's queue (writeWorkspaceFile), then committed: where the host gives `write`, write with it instead.
     */
    commit(paths: string[], message: string): Promise<void>;
    /**
     * Write a workspace file (its manifest) whole and commit it, crediting whoever asked: in the host's turn, as every
     * other write of the workspace is (1000 R3), confined as the host confines a path (never in .git, never through a
     * link), and nothing where the file holds `text` already. Refused while no branch is checked out (an earlier version,
     * a rebase). Absent from older hosts: there, writeWorkspaceFile and `commit`. @since kuraa.run.engines 1.2
     */
    write?(path: string, text: string, message: string): Promise<void>;
}
/**
 * Packages for a workspace. Refs and names come from people the host does not
 * trust (the app, code in a chunk, a manifest in the workspace): a manager
 * checks them before they reach an installer or a path.
 */
interface PackageManager {
    list(ctx: PackageContext): Promise<PackageInfo[]>;
    install(ctx: PackageContext, refs: string[]): Promise<PackageResult>;
    remove(ctx: PackageContext, names: string[]): Promise<PackageResult>;
    /** Bring the workspace's library in line with its manifest (a fresh clone, another machine). Null if nothing to do. */
    restore(ctx: PackageContext): Promise<PackageResult | null>;
    /** Record packages a session used from the environment, so the workspace works where the environment lacks them. */
    recordUsed(ctx: PackageContext, packages: {
        name: string;
        version: string;
    }[]): Promise<void>;
}
/** What a tool's installer prints last on standard output, before its answer as JSON. */
declare const TOOL_REPLY_PREFIX = "\u001Fkuraa-tool\u001F";
/** A command for a tool's installer, run in its image. argv[0] is a program on its PATH. */
interface ToolCommand {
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
interface Tool {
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
        install(view: PathView, o: {
            arch: string | null;
        }): ToolCommand;
    };
    /** If it has parts of its own, added on demand (LaTeX packages). */
    parts?: ToolParts;
}
interface ToolParts {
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
    add(view: PathView, o: {
        arch: string;
        names: string[];
    }): ToolCommand;
}
/**
 * `kuraa.runs` 1.x, a service point: the core's `runs` service (0319): this device's runs of code, for the component that shares them with the
 * workspace's other devices (the code component, on its shelf of the device's data), given to a feature that `uses`
 * it (`ctx.service(RUNS_SERVICE)`). The core runs the code and keeps each chunk's latest run; what goes
 * to the other devices, and how, is the component's.
 */
declare const RUNS_SERVICE: _kuraa_writer_feature_kit.ServicePoint<RunsService>;
/** The core's `runs` service (RUNS_SERVICE). */
interface RunsService {
    /**
     * The latest run of each chunk this device keeps, by document: those of documents every device of the workspace
     * reads (0066: a space's documents' runs stay on the devices that read it).
     */
    cached(): Promise<{
        path: string;
        runs: RunRecord[];
    }[]>;
    /** This device's runs of a document waiting or under way. */
    pending(path: string): RunRecord[];
    /** Forget runs of this device's (another device's person cleared them); returns those forgotten, by document. */
    forget(ids: ReadonlySet<string>): Promise<{
        path: string;
        ids: string[];
    }[]>;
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
/** Other devices' runs, as the component sharing them has them (RunsService.share). */
interface SharedRuns {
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

export { APT_UPDATE as A, DEFAULT_POLICY as D, FRESH_STATE as F, MADE_FROM_NAMED as M, STANDARD_FORMATS as Y, STATE_KEY as Z, TOOL_REPLY_PREFIX as a2, checkMadeFrom as a7, commentMarks as a8, renderDrawingText as a9, RUNS_SERVICE as t };
export type { SentComment as $, RenderRequest as B, ChunkOutput as C, Engine as E, RenderResult as G, RenderTools as H, ImageRecipe as I, JobFiles as J, RendererContext as K, RendererPage as L, ResolvedLinks as N, RunBasis as O, PackageContext as P, RunRecord as Q, Renderer as R, RunRequest as S, Tool as T, RunResult as U, RunState as V, RunStep as W, RunsService as X, SandboxProcess as _, Environment as a, SharedRuns as a0, StartRequest as a1, ToolCommand as a3, ToolParts as a4, ToolUse as a5, WebAssemblyJobs as a6, ChunkRef as b, ComponentContext as c, ConvertRequest as d, ConvertResult as e, ConvertedComment as f, DocumentRenderer as g, EngineContext as h, EngineSession as i, EnvironmentStatus as j, MadeFrom as k, Mount as l, PackageInfo as m, PackageManager as n, PackageResult as o, PathView as p, Policy as q, ProgramJob as r, ProgramRun as s, RenderContext as u, RenderDrawing as v, RenderFormat as w, RenderFormatInfo as x, RenderLinks as y, RenderPageFile as z };
