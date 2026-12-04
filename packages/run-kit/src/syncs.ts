// Syncs (run.syncs, 0326): places a workspace keeps a copy of itself beyond its own devices (decision 0059).
// Its version is `RUN_KINDS.syncs`: what is added here is marked `@since run.syncs 1.n`.
import type { CredentialDeclaration } from './base.js';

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
