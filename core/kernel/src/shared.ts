// Shapes more than one contract gives (0326, step 3): the run contract, the feature contract and the format contract
// each export them under their own names, and each had its own copy, kept the same by hand. They are defined here once,
// and each contract gives this one.

/**
 * A comment sent out of Kuraa with the passage it is on (as an annotation names it; null: on the whole document), by
 * whom, its text and its replies: drawn into a PDF sent to a device (0181, step 4) or put into a render (0216).
 */
export interface SentComment {
  quote: { exact: string; prefix?: string; suffix?: string } | null;
  by: string;
  text: string;
  /** A highlight kept, with nothing written: only its passage highlighted, no box. */
  highlightOnly?: boolean;
  /** Its replies, in order; `date`, when each was made (`@since kuraa.run.renderers 1.4`). */
  replies: { by: string; text: string; date?: string }[];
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
export const commentMarks = (id: string): { start: string; end: string } => ({ start: `⟦c:${id}⟧`, end: `⟦/c:${id}⟧` });

/**
 * A block's text as drawings are kept and matched by it: its lines' ends as `\n`, without the blank lines and spaces
 * it ends with. The editor, the host and a render's pandoc each have a block's text slightly otherwise; this is what
 * they agree on.
 */
export function drawingText(text: string): string {
  return text.replace(/\r\n?/g, '\n').replace(/\s+$/, '');
}

/** What installing or removing packages came to (0014). */
export interface PackageResult {
  ok: boolean;
  /** What to tell the person. */
  message: string;
  /** The installer's output, for when something went wrong. */
  log: string;
  /** A fresh session is needed to use what changed (e.g. system libraries were added). */
  restart: boolean;
}

/** A package as a workspace has it (0014), as the run contract's package managers list it and the page shows it. */
export interface PackageInfo {
  name: string;
  version: string;
  /** In the workspace's own library, or part of the environment (its image). */
  source: 'workspace' | 'environment';
}

/**
 * A format a document is rendered to, by its id: one of Kuraa's own ('html', 'docx', 'pdf', 'epub'), or one a renderer
 * describes (0196, step 9), its id its publisher's (`acme.slides`).
 */
export type RenderFormat = string;

/**
 * Links the host resolved for a render (0182: a document by its id, `doc:k7f3q2`), by their address as written: where
 * each goes (`#…`, a section of a book joined from several), or null for its words alone; and, for one whose text is its
 * address (an autolink), the text it reads as (null: as written). What a component resolving them gives (host-kit's
 * `RenderLinks.resolve`), and what a renderer is given (run-kit's `RenderRequest.links`).
 */
export type ResolvedLinks = { [href: string]: { to: string | null; text: string | null } };

// A run of a code chunk as the host keeps it and says it (run-kit's, 0427 §6), and as the page is given it (page-kit's
// `kuraa.running`, 1000 M2): defined here once, each kit giving this one.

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
  /**
   * The state a session reaches by running the document from the top down to this chunk, in order, from a fresh start
   * (0842): a hash of `from` and the chunk's code and the options that change what runs. Absent from older pages.
   * @since kuraa.run.engines 1.1
   */
  key?: string;
  /** The key of the chunk above it that the same engine runs; FRESH_STATE for the first (0842). @since kuraa.run.engines 1.1 */
  from?: string;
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

export type RunSessionState = 'none' | 'starting' | 'ready' | 'busy' | 'stopped' | 'failed';

/** A document's session with an engine (R, say), in an environment (a container, say): the host's run-messages.ts's. */
export interface RunSessionInfo {
  path: string;
  engine: string | null;
  environment: string | null;
  state: RunSessionState;
  /** Progress while starting, why it failed or stopped, or a description once ready (the R version). */
  message: string | null;
  /** The live session, if there is one. */
  id: string | null;
  /** What the live session has run, in order: none without one. */
  steps: RunStep[];
  /**
   * The state it holds (0842): `fresh`, a chunk's key, or null where it holds what no reading of the document makes (or
   * there is none). Absent from older hosts.
   */
  at?: string | null;
  /** The states its engine keeps, by key (0842), and whether it keeps any at all (`keeps`). Absent from older hosts. */
  kept?: string[];
  keeps?: boolean;
}

/** A chunk to run: its document, its engine and code, its header's language, where it is, and who asks. */
export interface RunRequest {
  path: string;
  engine: string;
  code: string;
  header: string;
  chunk: ChunkRef;
  by: { name: string; email: string; color: string };
}

/** A document's runs as the page loads them. */
export interface DocumentRuns {
  runs: RunRecord[];
  /** Runs waiting their turn. */
  pending: RunRecord[];
  session: RunSessionInfo;
  /** The runs this host asked other devices for (0368): the page's to stop, though it was loaded since. */
  asked?: string[];
}

/** What this host runs, for the page. */
export interface RunInfo {
  enabled: boolean;
  engines: { id: string; label: string; handles: string[]; packages: boolean }[];
  /** Whether people may install packages here. */
  allowInstalls: boolean;
  /** Where this workspace's code runs, and whether that is available. */
  environment: { id: string; label: string; sandboxed: boolean; available: boolean; message: string } | null;
  /** Where code cannot run here: which other device of the workspace could (0368), in words. */
  elsewhere?: string;
  /**
   * The devices that would run code for this one (0368), the first to be asked first: what they run, and whether they
   * are online. A chunk none here runs is sent to them.
   */
  runsFor?: { device: string; online: boolean; engines: { id: string; label: string; handles: string[] }[] }[];
}
