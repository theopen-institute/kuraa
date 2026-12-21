// A workspace added from a git repository by its address (0788): its files and history copied into a new folder, with
// the sign-in Kuraa keeps for the address's site where it keeps one (a private repository), and then added as any
// folder that keeps versions is. One of your own workspaces' personal backups is not copied so: the hub copies that
// workspace itself (0445), which this module does not decide.
import { mkdir, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { repositoryAt } from './repositoryAt.js';
import type { Login } from './repository.js';
import { addressOrigin, oddAddress } from './sites.js';
import { syncGitOf, type TokensAt } from './syncGit.js';

/** An address git can copy from, as a person pastes it: https, ssh (`ssh://` or `git@host:path`), or git's own. */
const ADDRESS = /^(?:file:\/\/\/\S+|https?:\/\/[^\s/]+\/\S+|ssh:\/\/\S+|git:\/\/\S+|[\w.-]+@[\w.-]+:\S+)$/i;

/** The address as given, trimmed, or why it is not one. */
export function repositoryAddress(raw: unknown): string {
  const url = typeof raw === 'string' ? raw.trim() : '';
  if (!url) throw new Error('Paste the address of a git repository: https://github.com/you/notes, for one');
  // Nor one that could be read two ways (0968): `https://evil.example?@github.com/x` is evil.example to git.
  if (!ADDRESS.test(url) || oddAddress(url) || (/^https?:/i.test(url) && !addressOrigin(url))) throw new Error(`${url} is not a git repository’s address. Paste one like https://github.com/you/notes`);
  return url;
}

/** What a repository is called, from its address: its last part, without `.git`. */
export function repositoryName(url: string): string {
  const last = url.replace(/[?#].*$/, '').replace(/\/+$/, '').split(/[/:]/).pop() ?? '';
  return decodeURIComponent(last.replace(/\.git$/i, '')).trim() || 'Repository';
}

/** The branch a copy takes: main, else master, else the only one, else the first by name. Null where it has none. */
export function branchToTake(branches: readonly string[]): string | null {
  for (const b of ['main', 'master']) if (branches.includes(b)) return b;
  return [...branches].sort()[0] ?? null;
}

export interface RepositoryCopyOptions {
  /** Where it goes: a folder that is empty or does not exist. */
  dir: string;
  url: string;
  /** The sign-in for an address's site (the token kept for it: 0285, 0440), else git's own on this computer. */
  login?: (url: string) => Promise<Login | null>;
  /** Where a token for a site is added, said where the site asks for one (syncGit.ts). */
  tokensAt?: TokensAt;
  /** Environment for git talking to the site: never a prompt (git.ts, NON_INTERACTIVE). */
  env?: Record<string, string>;
  /** How long its fetch may take. Default 30 minutes: a first copy may be large. */
  timeoutMs?: number;
  /** Its git folder kept beside the folder (0700): called once the repository is made, before anything is in it. */
  apart?: (dir: string) => Promise<void>;
  signal?: AbortSignal;
  log?: (m: string) => void;
}

/**
 * A repository copied into `dir`: every branch fetched, one checked out (branchToTake), the address kept as its remote
 * `origin`, which Kuraa neither pushes to nor fetches from by itself (a personal backup does that, 0422, set apart).
 */
export async function copyRepository(o: RepositoryCopyOptions): Promise<{ dir: string; branch: string }> {
  const dir = resolve(o.dir);
  await mkdir(dir, { recursive: true });
  if ((await readdir(dir)).length) throw new Error(`${dir} is not empty: copy into a new folder`);
  let git = repositoryAt(dir);
  await git.init();
  await git.setSetting('core.symlinks', 'false');
  if (o.apart) {
    await o.apart(dir);
    git = repositoryAt(dir);
  }
  o.signal?.throwIfAborted();
  await git.addRemote('origin', o.url);
  const f = await syncGitOf(git, o.login, false, o.tokensAt).fetch('origin', ['+refs/heads/*:refs/remotes/origin/*'], { timeoutMs: o.timeoutMs ?? 30 * 60_000, ...(o.env ? { env: o.env } : {}) });
  o.signal?.throwIfAborted();
  if (!f.ok) throw new Error(`Could not copy ${o.url}: ${f.said.trim().split('\n').slice(-2).join(' ') || 'it did not answer'}`);
  const branches = (await git.refs('refs/remotes/origin/')).map((r) => r.name.slice('refs/remotes/origin/'.length)).filter((b) => b && b !== 'HEAD');
  const branch = branchToTake(branches);
  if (!branch) throw new Error(`${o.url} has nothing in it yet: no branch to copy`);
  await git.checkoutBranch(branch, `refs/remotes/origin/${branch}`);
  o.log?.(`copied ${o.url} into ${dir}, on ${branch}`);
  return { dir, branch };
}
