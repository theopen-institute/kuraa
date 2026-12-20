// The workspace as a whole (0831 R10e): what it is and runs, its name, a copy to send, its components, a document's
// room, files deleted outside the app or on other devices, its history as last checked, and syncing now. The host's
// http.ts answers them (its workspaceRoutes), the page's hostApi.ts asks them.
import { coreRoute, wire } from './route.js';
import type { Asker } from './files.js';

/**
 * How a workspace behaves (0878): parameters it sets, each with a default, by its kind (a notes workspace's preset,
 * 0601) or in its own file (`.kuraa/workspace.json`, `parameters`), the same on every device. The page branches on
 * these, never on a kind.
 */
export interface WorkspaceParameters {
  /**
   * How a document is known: `title`, by its header's title, its file a slug of it (0022); `file`, by its file's name,
   * which is its title as typed (0877): no title line in it, ＋ asking the title first, no blank page.
   */
  naming: 'title' | 'file';
  /** Where the workspace's search is: `view`, opened over the files by the magnifier (0276); `built-in`, its field above the files always (0877). */
  search: 'view' | 'built-in';
  /**
   * Files read by a given type whatever else claims them (0888): extension (lowercase, with its dot) → the type's id. A
   * notes workspace has `{ ".txt": "pandoc-markdown" }`. Taken as the workspace opens; one naming a type the host does
   * not have is passed over.
   */
  reads: Readonly<Record<string, string>>;
}

/** What each parameter is where nothing sets it: an ordinary workspace. */
export const DEFAULT_PARAMETERS: Readonly<WorkspaceParameters> = Object.freeze({ naming: 'title', search: 'view', reads: Object.freeze({}) });

/** The parameters as a kind or a workspace's file sets them: each may be left to its default. */
export type ParametersSet = Partial<WorkspaceParameters>;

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

export interface WorkspaceInfo {
  /** What the workspace is called: its own name, the same on every device (0061), else what this device calls it. */
  name: string;
  /** Whether the workspace has a name of its own yet (0061). */
  named?: boolean;
  branch: string;
  head: string | null;
  /** The formats on: document types, then shown types (0198). */
  types: { id: string; label: string; version: number }[];
  /** Whether this host runs code chunks: with which engines, in which environment. */
  run?: RunInfo;
  /** Whether the host opens a workspace file in this computer's own app for its kind (0301): a hub on this computer. */
  opensFiles?: boolean;
  /** How the workspace behaves (0878): its parameters, as its kind and its file set them. Absent from a host before it: the defaults. */
  parameters?: WorkspaceParameters;
}

/** What a host lets code do (0201). */
export interface HostAllows {
  runCode: boolean;
  environment: { label: string; sandboxed: boolean } | null;
  network: boolean;
  write: boolean;
  installs: boolean;
  /** The longest a run may take here, in ms (0137); null: no longest. */
  longestRun?: number | null;
}

/** Which components the host has, which are on, and what it allows them: set by its operator, shown read-only. */
export interface ComponentsInfo {
  /** The languages code runs in, each with the feature that gives it (0427 §6). */
  engines: { id: string; label: string; description: string; on: boolean; feature: string | null }[];
  /** Places code can run; the one in use is on. */
  environments: { id: string; label: string; description: string; sandboxed: boolean; on: boolean; available: boolean; message: string; feature: string | null }[];
  /** What renders documents, each with the feature that gives it. */
  renderers?: { id: string; label: string; feature: string | null }[];
  /** Every format the host has, each on (0201). */
  formats: { id: string; label: string; description: string; extensions: string[] }[];
  /** What the host lets code do (0201): its operator's, shown to everyone using it. */
  allows: HostAllows;
}

/** A document's room, as the page opens it. */
export interface RoomInfo {
  room: string;
  path: string;
  branch: string;
  type: string;
  generation: string;
  baseCommit: string | null;
  lastFlushAt: string | null;
  lastCommitAt: string | null;
  lastCommit: string | null;
  dirty: boolean;
  uncommitted: boolean;
}

/** Many files deleted on another device, put away on this one (0822). */
export interface DeletedElsewhere {
  id: string;
  at: string;
  count: number;
  paths: string[];
  by: string[];
  where: { trash: true } | { kept: string };
}

/** This device's history as last checked (0826): what could not be mended, if anything. */
export interface HistoryChecked {
  at: string;
  full: boolean;
  /** When it was last checked in full. */
  fullAt?: string;
  mended: number;
  problem: string | null;
}

/** Syncing now: how it went, and how many changes came in and conflicts their merges kept (409 where it did not go through). */
export interface Synced {
  ok: boolean;
  message: string;
  head?: string | null;
  brought?: number;
  conflicts?: number;
}

export const WORKSPACE = {
  /** What the workspace is: its name, branch, formats and what runs here. */
  info: coreRoute({ method: 'GET', path: '/api/workspace', reply: wire<WorkspaceInfo>() }),
  /** The workspace renamed for everyone (0061): committed, and synced to every device. */
  rename: coreRoute({ method: 'PATCH', path: '/api/workspace/name', body: wire<{ name: string; by: Asker }>(), reply: wire<{ name: string }>() }),
  /**
   * How the page's start went, for the host's log (0966): its steps in milliseconds from when it began to load
   * (`origin`, a time in milliseconds), told once a page, when its first document is ready or it has waited long enough.
   */
  started: coreRoute({ method: 'POST', path: '/api/workspace/started', body: wire<{ origin: number; marks: Record<string, number> }>(), reply: wire<{ ok: true }>() }),
  /** Which components the host has, which are on, and what it allows them. */
  components: coreRoute({ method: 'GET', path: '/api/components', reply: wire<ComponentsInfo>() }),
  /** A document's room; with `draft`, one with no file yet may open, empty (0097). */
  room: coreRoute({ method: 'GET', path: '/api/rooms', query: wire<{ path: string; draft?: '1' }>(), reply: wire<RoomInfo>() }),
  /** Files deleted outside the app, many at once, held until the person says whether they go for everyone (0821). */
  held: coreRoute({ method: 'GET', path: '/api/outside/held', reply: wire<{ held: string[] }>() }),
  /** Your answer to them: they go for everyone, or are put back as last saved. */
  answerHeld: coreRoute({ method: 'POST', path: '/api/outside/held', body: wire<{ answer: 'delete' | 'restore' }>(), reply: wire<{ done: string[] }>() }),
  /** Many files deleted on other devices, put away here (0822), not yet seen. */
  deletedElsewhere: coreRoute({ method: 'GET', path: '/api/deleted-elsewhere', reply: wire<{ notices: DeletedElsewhere[] }>() }),
  /** Them put back for everyone: those this person may change (0824). */
  putBack: coreRoute({ method: 'POST', path: '/api/deleted-elsewhere/put-back', body: wire<{ id: string }>(), reply: wire<{ back: string[] }>() }),
  /** A notice of them seen. */
  seen: coreRoute({ method: 'POST', path: '/api/deleted-elsewhere/seen', body: wire<{ id: string }>(), reply: wire<{ ok: boolean }>() }),
  /** This device's history as last checked (0826). */
  historyCheck: coreRoute({ method: 'GET', path: '/api/history-check', reply: wire<{ checked: HistoryChecked | null }>() }),
  /** Synced now. */
  sync: coreRoute({ method: 'POST', path: '/api/sync', reply: wire<Synced>() }),
} as const;
