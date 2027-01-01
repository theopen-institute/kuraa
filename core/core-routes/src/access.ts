// Who may do what in the workspace (0831 R10e): a file's access, a folder's say on what is made in it, permissions,
// audiences, the owner's reading of a sealed workspace, pages published, its health, and its rules and groups. The
// host's http.ts answers them (its peerRoutes), the page's hostApi.ts asks them.
import type { Publications } from '@kuraa-writer/page-kit';
import { coreRoute, wire } from './route.js';

/** Who may change a file (0066): whether you may, and the rule that says so. */
export interface FileAccess {
  canWrite: boolean;
  rule: { path: string; by: string[]; who: string[] } | null;
  /** Whether you may make rules (an admin of the workspace). */
  admin?: boolean;
  you: string | null;
  /** Your changes to it that were not kept (0072: you could not change it), newest first. */
  notKept?: { commit: string; date: string }[];
  /**
   * Who reads it: null for everyone in the workspace; else its audience, and that in words (0066). `proposed`, in a
   * sealed workspace: people its audience names whom no reader has agreed to yet (0073, step 2b).
   */
  readers?: { audience: string[]; words: string; proposed?: string[]; asked?: true } | null;
  /** Where you only read the workspace (0508: not among those chosen to change it): the admins' names, to ask. */
  onlyReading?: string[];
  /** Not yours to read (0960): in a space whose audience leaves you out, held here or not; absent where nothing says so. */
  notYours?: true;
}

/** A file with changes of yours that were not kept lately (1084). */
export interface NotKeptFile {
  path: string;
  /** Those changes' commits, the latest first; and the file they changed, where it is your own beside `path`. */
  commits: string[];
  file: string;
  /** When the latest was made. */
  date: string;
  /** Whether the file is here, to be opened. */
  here: boolean;
}

/** A file's or folder's permissions (0069), for its Permissions… dialog. */
export interface PermissionsInfo {
  path: string;
  folder: boolean;
  own: { write: string[] | null; read: string[] | null } | null;
  fromAbove: { write: { path: string; by: string[] } | null; read: { path: string; audience: string[] } | null };
  readers: string[] | null;
  admin: boolean;
  canWrite: boolean;
  /** Its readers are a space's that someone else chose, which only they or the owner change (0110). */
  readersLocked?: boolean;
  /** In a space sealed for its readers (0938, 0073): kept from the workspace's servers. A folder's: what is made in it. */
  sealed?: true;
}

/** The workspace's write rules and groups (0066). */
export interface RulesInfo {
  admin: boolean;
  rules: { path: string; by: string[] }[];
  groups: { name: string; entries: { who: string; role: 'admin' | 'member'; name: string | null }[] }[];
  /** Every file's and folder's permission (0069): its path (null: private, not one you know). */
  permissions?: { path: string | null; private: boolean; write: string[] | null; read: string[] | null }[];
  /** The owner's alone (0687): files they hold that their file list leaves out, their readers not including them; who reads each in words. */
  notListed?: { path: string; readers: string }[];
  /** Changes that did not count, the latest first: refused where they fell in the one order (0504), or of two made at the same time the one giving more (0078); in words, with why, and whether you may make it again (not where that would change nothing), and what that does where it is not the same change (0923). */
  clashes?: { lost: string; words: string; yours?: true; redo: boolean; redoWords?: string; place?: number; cause?: { id: string; place?: number }; where?: string }[];
  /**
   * Sealed (0073, step 5): spaces you read whose audience proposes someone you have not agreed to (the owner, by the
   * workspace's rule), each by one of its files, with how many it holds, who reads it now and who is proposed, in words.
   */
  asked?: { path: string; files: number; readers: string; proposed: string }[];
}

/**
 * What a workspace is made of, counted (0744), for its owner and admins: its records by kind, its history's versions,
 * its folder's files. Facts alone, as the host's health.ts reads them; what is wrong among them, the page says.
 */
export interface WorkspaceHealthInfo {
  records: {
    held: number;
    lastDay: number;
    weekBefore: number;
    kinds: { kind: string; held: number; inOrder: number; lastDay: number; lastWeek: number }[];
    order: { records: number; settled: number } | null;
    checkpoints: { first: number | null; count: number; lastDay: number };
  } | null;
  history: { versions: number; since: number | null; lastWeek: number; by: { name: string; versions: number }[] } | null;
  files: { counts: Record<'documents' | 'pictures' | 'pdfs' | 'data' | 'other', number>; bytes: number; largest: { path: string; bytes: number }[] } | null;
  /** What carried it to how this version has it (0754) since Kuraa started there, and what could not be (`why`). None from a host before. */
  carries?: { id: string; record: string; what: string; at: number; carried: boolean; why?: string }[];
  /**
   * Its past versions of large files (0756): this device's mode, what it let go of, how the devices that keep the whole
   * history last answered for it (when, how many asked, wrongly, not at all), and what could not be fetched back. None
   * from a host before.
   */
  pastVersions?: {
    fetched: boolean;
    letGo: { versions: number; bytes: number };
    checked: { at: number; asked: number; wrong: number; unanswered: number } | null;
    lacking: { at: number; versions: number } | null;
  } | null;
  /**
   * The whole copies of it the host knows of (0756), the owner's to keep: itself where it keeps the full history, the
   * servers, and the devices that said they keep it; with how many devices the workspace has. None from a host before.
   */
  wholeCopies?: { devices: number; relying: number; known: { name: string; here: boolean; server: boolean; said: number | null }[] } | null;
  /**
   * Changes to the workspace itself in the last 30 days signed by a person's server device (0870: a server they made
   * their device, or keep their identity on): by whom, from which server, which change (`grant`, `owner`…), when. None
   * from a host before.
   */
  fromServers?: { by: string; server: string; what: string; at: number }[];
  /**
   * Whole sealed packs refused as not holding the whole history (0868, step 6): whose (the member's name; `here`: this
   * device's own, not written), why, when. None from a host before, or where the workspace has no sealed refs.
   */
  sealedRefused?: { name: string; here: boolean; why: string; at: number }[];
  /**
   * Damaged sealed copies on this device that no other has mended for a while (0868): whose (the member's name), since
   * when. None from a host before.
   */
  sealedDamaged?: { name: string; at: number }[];
  /**
   * Older sealed copies (pack logs) this device keeps still, a week after it first looked to let them go, as none is known
   * to be in a newer one (0868, step 7): whose (the member's name), why. None from a host before.
   */
  logsKept?: { name: string; why: string }[];
  /**
   * The same changes last read differently on this device, by an update (0.34.2): people in now who were not, out who
   * were in, in another role, by name; how many changes count now that did not, and no longer; from which release to
   * which (null: not a release). Said for two weeks. None from a host before, or where nothing was read differently.
   */
  reread?: { at: number; from: string | null; to: string | null; joined: string[]; left: string[]; roles: string[]; counts: number; countsNoMore: number } | null;
  /**
   * Devices not in step with the host's (0846, 0962): each began a history of its own, with no commit in common with the
   * workspace's, and has not carried its work onto it yet; `older`: it runs an older Kuraa than the host's, which
   * updating mends; `yours`: a device of the host's person's own (0995 step 7), absent from a host before. None from a
   * host before, or where all are in step.
   */
  apart?: { name: string; person: string | null; server: boolean; older: boolean; yours?: boolean }[];
  /**
   * What went to each device and came from it, in bytes, since the host opened the workspace (`since`; 1158), by the
   * device's key. None from a host before, or where it does not sync.
   */
  traffic?: { since: number; devices: { [key: string]: { sent: number; taken: number } } };
}

/** Whom a permission, a rule or an audience names: people's IDs, `group:<name>`, `admins`. */
type Whom = string[];

export const ACCESS = {
  /** Who may change a file (0066), and who reads it. */
  file: coreRoute({ method: 'GET', path: '/api/access', query: wire<{ path: string }>(), reply: wire<FileAccess>() }),
  /** Your changes that were not kept lately (1084), in every file, the latest first. */
  notKept: coreRoute({ method: 'GET', path: '/api/not-kept', reply: wire<{ files: NotKeptFile[] }>() }),
  /** Whether you may make a file in a folder ('' the top), by the rules there (0508). */
  mayMake: coreRoute({ method: 'GET', path: '/api/access/make', query: wire<{ folder: string }>(), reply: wire<{ may?: boolean }>() }),
  /** A file's or folder's permissions (0069). */
  permissions: coreRoute({ method: 'GET', path: '/api/permissions', query: wire<{ path: string }>(), reply: wire<PermissionsInfo>() }),
  /** A file's or folder's permissions said: who may change it, who reads it (null: as its folder says; left out: as it is). */
  setPermissions: coreRoute({ method: 'POST', path: '/api/permissions', body: wire<{ path: string; write?: Whom | null; read?: Whom | null }>(), reply: wire<PermissionsInfo>() }),
  /** Who reads a file: everyone in the workspace (null), or an audience (0066); it moves to that audience's space. */
  audience: coreRoute({ method: 'POST', path: '/api/audience', body: wire<{ path: string; audience: Whom | null }>(), reply: wire<FileAccess>() }),
  /** Yes, as a reader of a file in a sealed workspace, to whom its audience proposes (0073, step 2b). */
  agree: coreRoute({ method: 'POST', path: '/api/audience/agree', body: wire<{ path: string }>(), reply: wire<FileAccess>() }),
  /** No, as a reader of a file in a sealed workspace, to whom its audience proposes (0073, step 5). */
  decline: coreRoute({ method: 'POST', path: '/api/audience/decline', body: wire<{ path: string }>(), reply: wire<FileAccess>() }),
  /** Whether the owner reads everything, as a sealed workspace's rule (0073, step 5): the owner's. */
  ownerReads: coreRoute({ method: 'POST', path: '/api/workspace/owner-reads', body: wire<{ on: boolean }>(), reply: wire<{ ownerReads: boolean }>() }),
  /** An unsealed workspace (0914) sealed, by its owner: for good. */
  seal: coreRoute({ method: 'POST', path: '/api/workspace/seal', reply: wire<{ sealed: true }>() }),
  /** Whether private files are sealed, in a workspace not sealed (0938): the owner's. Off, those sealed stay so. */
  privateSealed: coreRoute({ method: 'POST', path: '/api/workspace/private-sealed', body: wire<{ on: boolean }>(), reply: wire<{ privateSealed: boolean }>() }),
  /** A file's pages published (0268). */
  publications: coreRoute({ method: 'GET', path: '/api/publications', query: wire<{ path: string }>(), reply: wire<Publications>() }),
  /** A file published as it is now; `update`, a page of it shown as the file is now instead, at the same link. */
  publish: coreRoute({ method: 'POST', path: '/api/publications', body: wire<{ path: string; update?: string }>(), reply: wire<Publications>() }),
  /** A page taken away, for good. */
  unpublish: coreRoute({ method: 'DELETE', path: '/api/publications', query: wire<{ path: string; id: string }>(), reply: wire<Publications>() }),
  /** What the workspace is made of, counted (0744): its owner's and admins'. */
  health: coreRoute({ method: 'GET', path: '/api/health', reply: wire<WorkspaceHealthInfo>() }),
  /**
   * The files whose versions take the most room in its history (1147), the most first: its owner's and admins'. Apart
   * from `health`, as it walks the whole history.
   */
  historyFiles: coreRoute({ method: 'GET', path: '/api/health/history-files', reply: wire<{ files: { path: string; versions: number; bytes: number; deleted: boolean }[] }>() }),
  /** The workspace's rules and groups (0066). */
  rules: coreRoute({ method: 'GET', path: '/api/rules', reply: wire<RulesInfo>() }),
  /** A clash's losing change made again, on purpose, after both (0078). */
  redo: coreRoute({ method: 'POST', path: '/api/clashes/:op/redo', params: { op: '[0-9a-f]{64}' }, reply: wire<RulesInfo>() }),
  /** A change that had no effect no longer said in Health, on this device (0937). */
  dismissClash: coreRoute({ method: 'POST', path: '/api/clashes/:op/dismiss', params: { op: '[0-9a-f]{64}' }, reply: wire<RulesInfo>() }),
  /** Who may change a path (people's IDs, `group:<name>`, `admins`); none takes the rule away. */
  setRule: coreRoute({ method: 'POST', path: '/api/rules', body: wire<{ path: string; by: Whom }>(), reply: wire<RulesInfo>() }),
  /** Someone put in a group as admin or member, or taken out (null). */
  group: coreRoute({ method: 'POST', path: '/api/groups/:group', params: { group: '[a-z0-9][a-z0-9-]{0,39}' }, body: wire<{ who: string; role: 'admin' | 'member' | null }>(), reply: wire<RulesInfo>() }),
} as const;
