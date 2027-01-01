// Where the Components folder's components come from (0925): a git repository, a zip file or a folder, each put in a
// staging folder first and checked there (hub-components.ts) before it is moved in; the source of each kept by the
// host beside the folder (`.sources/<id>.json`), never read from the component, so that a component cannot point its
// own updates elsewhere; a newer commit on a repository's branch found, and an update put beside the running version
// (`.updates/<id>`) to take its place as the host next starts. Folders whose names begin with a dot are not loaded as
// components (componentsIn).
import { mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import compare from 'semver/functions/compare.js';
import valid from 'semver/functions/valid.js';
import type { ComponentSource } from '@kuraa-writer/core-routes';
import { hashing } from './base/crypto.js';
import { absent, isThereFollowing, writeAtomic } from './base/files.js';
import { serialQueue } from './base/serial.js';
import { branchToTake, repositoryAddress } from './fromRepository.js';
import { NON_INTERACTIVE } from './git.js';
import type { Login, Repository } from './repository.js';
import { repositoryAt } from './repositoryAt.js';
import { syncGitOf, type TokensAt } from './syncGit.js';

export type { ComponentSource };

/** The folders beside the components, in the Components folder: never loaded as components. */
export const SOURCES = '.sources';
export const UPDATES = '.updates';
export const STAGING = '.staging';

/** The most a zip file may unpack to, and the most files it may hold (0925 §3). */
export const ZIP_MOST_BYTES = 512 * 1024 * 1024;
export const ZIP_MOST_FILES = 20_000;

/** A path's parts that are never copied in: a component brings what it needs built into it (0196, step 8). */
const LEFT_OUT = new Set(['node_modules', '.git']);

/** A new staging folder in the Components folder, for one component on its way in. */
export async function stagingFolder(componentsDir: string): Promise<string> {
  const at = join(componentsDir, STAGING);
  await mkdir(at, { recursive: true });
  return mkdtemp(join(at, 'in-'));
}

/** A path from a zip file or a repository as parts, or null where it would leave the folder it is put in. */
function partsOf(path: string): string[] | null {
  const name = path.replace(/\\/g, '/');
  if (name.startsWith('/') || /^[a-z]:/i.test(name)) return null;
  const parts = name.split('/').filter((p) => p !== '' && p !== '.');
  if (parts.some((p) => p === '..' || p.includes('\0'))) return null;
  return parts;
}

/** A file written under `into`, its folders made. */
async function put(into: string, parts: string[], data: Uint8Array, executable = false): Promise<void> {
  const to = join(into, ...parts);
  await mkdir(join(into, ...parts.slice(0, -1)), { recursive: true });
  // eslint-disable-next-line kuraa/write-whole -- made afresh in a staging folder of its own, moved in only once whole
  await writeFile(to, data, executable ? { mode: 0o755 } : {});
}

/**
 * Where the component is in what was unpacked: at its top, or in its one top folder (as a code host's Download ZIP
 * gives it). Null where neither has a package.json.
 */
async function componentIn(dir: string): Promise<string | null> {
  if (isThereFollowing(join(dir, 'package.json'))) return dir;
  const names = (await readdir(dir)).filter((n) => !n.startsWith('.') && n !== '__MACOSX');
  if (names.length === 1 && isThereFollowing(join(dir, names[0]!, 'package.json'))) return join(dir, names[0]!);
  return null;
}

/**
 * A zip file unpacked into `into` (0925 §3): its paths read as names only, one that would leave the folder refusing the
 * whole file; at most ZIP_MOST_BYTES and ZIP_MOST_FILES; `node_modules` and `.git` left out. Where the component is in
 * it, or why it is none.
 */
export async function unpackZip(bytes: Uint8Array, into: string): Promise<string> {
  let total = 0;
  let count = 0;
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      filter: (f) => {
        if (f.name.endsWith('/')) return false;
        const parts = partsOf(f.name);
        if (!parts) throw new Error(`it holds a file outside its own folder (${f.name})`);
        if (parts.some((p) => LEFT_OUT.has(p))) return false;
        total += f.originalSize;
        if (++count > ZIP_MOST_FILES) throw new Error(`it holds more than ${ZIP_MOST_FILES.toLocaleString('en')} files`);
        if (total > ZIP_MOST_BYTES) throw new Error(`it unpacks to more than ${ZIP_MOST_BYTES / 1024 / 1024} MB`);
        return true;
      },
    });
  } catch (e) {
    throw new Error(`The file is not a zip file Kuraa can add: ${(e as Error).message}`, { cause: e });
  }
  for (const [name, data] of Object.entries(files)) await put(into, partsOf(name)!, data);
  const at = await componentIn(into);
  if (!at) throw new Error('The zip file has no component in it: no package.json at its top, nor in its one folder there');
  return at;
}

/** Where a repository is kept between fetches, by its address. */
const cacheOf = (componentsDir: string, url: string) => join(componentsDir, SOURCES, 'git', `${hashing('sha256').update(url).digest('hex').slice(0, 24)}.git`);

/** A repository as fetched: the branch followed, or the tag held to (1155), the commit there, and every tag it has. */
export interface Fetched {
  repo: Repository;
  url: string;
  branch: string;
  tag?: string;
  commit: string;
  /** The repository's tags, newest version first, those that are no version last. */
  versions: string[];
}

/** The most of a repository's tags offered to choose from. */
const VERSIONS_MOST = 100;

/**
 * A repository's branches and tags fetched into the copy the host keeps of it (beside the components, by its
 * address), with the sign-in Kuraa keeps for its site where it keeps one (0285). `at.branch`: the one followed, or a
 * tag's name to hold to that (1155); none, main, else master, else the first by name (fromRepository.ts). `at.tag`:
 * the tag held to, whatever branches there are.
 */
export function fetchRepository(componentsDir: string, rawUrl: unknown, at: { branch?: string; tag?: string }, login?: (url: string) => Promise<Login | null>, tokensAt?: TokensAt): Promise<Fetched> {
  const url = repositoryAddress(rawUrl);
  const dir = cacheOf(componentsDir, url);
  // One at a time into a copy: two at once (one asked for, one the host began by itself) both move its branches, and one fails.
  let turn = turns.get(dir);
  if (!turn) turns.set(dir, (turn = serialQueue()));
  return turn(() => fetchInto(dir, url, at, login, tokensAt));
}
const turns = new Map<string, ReturnType<typeof serialQueue>>();

async function fetchInto(dir: string, url: string, at: { branch?: string; tag?: string }, login?: (url: string) => Promise<Login | null>, tokensAt?: TokensAt): Promise<Fetched> {
  const repo = repositoryAt(dir);
  if (!isThereFollowing(dir)) {
    await mkdir(dir, { recursive: true });
    await repo.init(undefined, { bare: true });
    await repo.setSetting('core.symlinks', 'false');
    await repo.addRemote('origin', url);
  }
  const f = await syncGitOf(repo, login, false, tokensAt).fetch('origin', ['+refs/heads/*:refs/remotes/origin/*', '+refs/tags/*:refs/tags/*'], { timeoutMs: 10 * 60_000, env: NON_INTERACTIVE });
  if (!f.ok) throw new Error(`Could not fetch ${url}: ${f.said.trim().split('\n').slice(-2).join(' ') || 'it did not answer'}`);
  const branches = (await repo.refs('refs/remotes/origin/')).map((r) => r.name.slice('refs/remotes/origin/'.length)).filter((b) => b && b !== 'HEAD');
  const versions = newestFirst((await repo.refs('refs/tags/')).map((r) => r.name.slice('refs/tags/'.length)).filter(Boolean)).slice(0, VERSIONS_MOST);
  const named = at.branch?.trim();
  const tag = at.tag ?? (named && !branches.includes(named) && (await repo.resolve(`refs/tags/${named}^{commit}`)) ? named : undefined);
  if (tag !== undefined) {
    const commit = await repo.resolve(`refs/tags/${tag}^{commit}`);
    if (!commit) throw new Error(`${url} has no version ${tag} any more`);
    return { repo, url, branch: (named !== tag && named) || branchToTake(branches) || 'main', tag, commit, versions };
  }
  const chosen = named || branchToTake(branches);
  if (!chosen) throw new Error(`${url} has nothing in it yet: no branch to add`);
  const commit = await repo.resolve(`refs/remotes/origin/${chosen}`);
  if (!commit) throw new Error(`${url} has no branch ${chosen}${branches.length ? `: it has ${branches.slice(0, 8).join(', ')}` : ''}`);
  return { repo, url, branch: chosen, commit, versions };
}

/** Tags with the newest version first (semver, `v` before it or not), then those that are none, by name. */
export function newestFirst(tags: string[]): string[] {
  const versions = tags.filter((t) => valid(t)).sort((a, b) => compare(b, a));
  return [...versions, ...tags.filter((t) => !valid(t)).sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))];
}

/** The folder in a repository a component is in, as given: its parts, or why it is none. */
export function repositoryFolder(raw: unknown): string[] {
  if (raw === undefined || raw === null || raw === '') return [];
  const parts = typeof raw === 'string' ? partsOf(raw.trim()) : null;
  if (!parts) throw new Error('The folder in the repository is a path inside it, such as packages/my-component');
  return parts;
}

/**
 * The component at a commit written into `into` (0925 §2): the files under `folder` as they are there, a link neither
 * followed nor copied, a submodule left out, `node_modules` and `.git` too. Where the component is, or why it is none.
 */
export async function writeCommit(repo: Repository, commit: string, folder: string[], into: string): Promise<string> {
  const prefix = folder.length ? `${folder.join('/')}/` : '';
  let count = 0;
  let total = 0;
  for (const e of await repo.list(commit, { recursive: true, sizes: true })) {
    if (e.type !== 'blob' || !e.path.startsWith(prefix)) continue;
    // A link (120000) is not followed or copied; a file is one of git's two kinds of file.
    if (e.mode !== '100644' && e.mode !== '100755') continue;
    const parts = partsOf(e.path.slice(prefix.length));
    if (!parts || parts.some((p) => LEFT_OUT.has(p))) continue;
    total += e.size ?? 0;
    if (++count > ZIP_MOST_FILES || total > ZIP_MOST_BYTES) throw new Error(`The repository's component is larger than Kuraa adds (${ZIP_MOST_FILES.toLocaleString('en')} files, ${ZIP_MOST_BYTES / 1024 / 1024} MB)`);
    await put(into, parts, await repo.read(e.oid), e.mode === '100755');
  }
  if (!isThereFollowing(join(into, 'package.json'))) throw new Error(`The repository has no component ${folder.length ? `in ${folder.join('/')}` : 'at its top'}: no package.json there`);
  return into;
}

/** A component's `package.json` as staged: its id and version, where its manifest says them. */
export async function packageOf(dir: string): Promise<Record<string, unknown>> {
  try {
    return JSON.parse(await readFile(join(dir, 'package.json'), 'utf8')) as Record<string, unknown>;
  } catch (e) {
    throw new Error(`Its package.json could not be read: ${(e as Error).message}`, { cause: e });
  }
}

/** Whether `next` is not older than `now` (semver; a version that is none is taken as not older, said by its commit). */
export function notOlder(next: string | null, now: string | null): boolean {
  const a = next && valid(next);
  const b = now && valid(now);
  return !a || !b || compare(a, b) >= 0;
}

const sourceFile = (componentsDir: string, id: string) => join(componentsDir, SOURCES, `${encodeURIComponent(id)}.json`);
const pendingFile = (componentsDir: string, id: string) => join(componentsDir, UPDATES, `${encodeURIComponent(id)}.json`);
const updateDir = (componentsDir: string, id: string) => join(componentsDir, UPDATES, encodeURIComponent(id));

/** Where a component came from, as the host kept it; null where it kept nothing (one added before 0925: a folder's). */
export async function readSource(componentsDir: string, id: string): Promise<ComponentSource | null> {
  try {
    return JSON.parse(await readFile(sourceFile(componentsDir, id), 'utf8')) as ComponentSource;
    // eslint-disable-next-line kuraa/read-not-absent -- none kept
  } catch {
    return null;
  }
}

export async function writeSource(componentsDir: string, id: string, s: ComponentSource): Promise<void> {
  await mkdir(join(componentsDir, SOURCES), { recursive: true });
  await writeAtomic(sourceFile(componentsDir, id), `${JSON.stringify(s, null, 2)}\n`);
}

export const forgetSource = (componentsDir: string, id: string) => rm(sourceFile(componentsDir, id), { force: true });

/** An update put beside the running version (0925 §6), with its source, to take its place as the host next starts. */
export async function putUpdate(componentsDir: string, id: string, staged: string, s: ComponentSource): Promise<void> {
  const to = updateDir(componentsDir, id);
  await rm(to, { recursive: true, force: true });
  await mkdir(join(componentsDir, UPDATES), { recursive: true });
  await rename(staged, to);
  await writeAtomic(pendingFile(componentsDir, id), `${JSON.stringify(s, null, 2)}\n`);
}

/** An update waiting for a restart given up: what is in use stays. */
export async function dropUpdate(componentsDir: string, id: string): Promise<void> {
  await rm(pendingFile(componentsDir, id), { force: true });
  await rm(updateDir(componentsDir, id), { recursive: true, force: true });
}

/** The version of an update waiting for a restart, or null where none waits. */
export async function waitingUpdate(componentsDir: string, id: string): Promise<string | null> {
  if (!isThereFollowing(pendingFile(componentsDir, id))) return null;
  const pkg = await packageOf(updateDir(componentsDir, id)).catch(() => null);
  return typeof pkg?.version === 'string' ? pkg.version : '';
}

/** Each folder of the Components folder by the id its manifest says. */
async function foldersById(componentsDir: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const n of await readdir(componentsDir).catch((e) => absent(e, [] as string[]))) {
    if (n.startsWith('.')) continue;
    const pkg = await packageOf(join(componentsDir, n)).catch(() => null);
    const id = (pkg?.kuraa as { id?: unknown } | undefined)?.id;
    if (typeof id === 'string') out.set(id, join(componentsDir, n));
  }
  return out;
}

/**
 * The updates waiting, each put in its component's place (0925 §6), as the host starts and before it loads the folder:
 * the running version moved aside, the update moved in, its source kept, what was aside taken away. Staging left by a
 * host that stopped midway taken away too.
 */
export async function applyUpdates(componentsDir: string, log: (m: string) => void = () => undefined): Promise<void> {
  await rm(join(componentsDir, STAGING), { recursive: true, force: true }).catch(() => undefined);
  const updates = join(componentsDir, UPDATES);
  const names = (await readdir(updates).catch((e) => absent(e, [] as string[]))).filter((n) => n.endsWith('.json'));
  if (!names.length) return;
  const folders = await foldersById(componentsDir);
  for (const n of names) {
    const id = decodeURIComponent(n.slice(0, -'.json'.length));
    const from = updateDir(componentsDir, id);
    try {
      const source = JSON.parse(await readFile(join(updates, n), 'utf8')) as ComponentSource;
      if (!isThereFollowing(from)) throw new Error('its files are not there');
      const old = folders.get(id);
      const to = old ?? join(componentsDir, id);
      if (old) {
        await mkdir(join(componentsDir, STAGING), { recursive: true });
        await rename(old, join(componentsDir, STAGING, `old-${Date.now().toString(36)}`));
      }
      await rename(from, to);
      await writeSource(componentsDir, id, source);
      log(`updated the component ${id}${source.kind === 'git' ? ` to ${source.commit.slice(0, 7)} of ${source.url}` : ''}`);
    } catch (e) {
      log(`could not update the component ${id}: ${(e as Error).message}`);
      await rm(from, { recursive: true, force: true }).catch(() => undefined);
    }
    await rm(join(updates, n), { force: true });
  }
  await rm(join(componentsDir, STAGING), { recursive: true, force: true }).catch(() => undefined);
}

