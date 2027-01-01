// Folder-level git work a shell needs before it starts a host: is this a
// repository, whose name goes on commits, and make it one. Shells call these
// instead of running git themselves, so the host stays the only part of the
// system that touches the working tree.
import { readdir, realpath } from 'node:fs/promises';
import { resolve } from 'node:path';
import { confinedTo } from '@kuraa-writer/kernel/workspace-paths';
import { absent } from './base/files.js';
import { DEFAULT_PARAMETERS, type ParametersSet, type WorkspaceParameters } from '@kuraa-writer/core-routes';
import { repositoryAt } from './repositoryAt.js';
import { coreWritten, FORMAT_FILE, formatText } from './workspaceFormat.js';

/**
 * Where a workspace keeps its name, the same on every device (decision 0061): a
 * file in the repository, so a rename is a commit that syncs like any other, and
 * history says who named it what. One line of JSON, so that two renames at once
 * conflict on that one line.
 */
export const NAME_FILE = '.kuraa/workspace.json';

/** The longest name a workspace may have. */
export const MAX_NAME = 100;

/** A name as it is kept: spaces at the ends gone, runs of space made one. Throws if it is empty or too long. */
export function cleanName(raw: unknown): string {
  const name = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
  if (!name) throw new Error('A workspace needs a name');
  if (name.length > MAX_NAME) throw new Error(`A workspace's name is at most ${MAX_NAME} characters`);
  return name;
}

/** The name file's text for a name, and the workspace's parameters where it sets any (0878). */
export const nameText = (name: string, parameters: ParametersSet = {}): string => `${JSON.stringify(Object.keys(parameters).length ? { name, parameters } : { name })}\n`;

/**
 * The parameters a name file's line sets (0878): each key of WorkspaceParameters whose value is one the parameter can
 * take; anything else in it is passed over, as a Kuraa from before this passes the whole over.
 */
export function parametersIn(v: unknown): ParametersSet {
  const out: ParametersSet = {};
  const set = v && typeof v === 'object' && 'parameters' in v && v.parameters && typeof v.parameters === 'object' ? (v.parameters as Record<string, unknown>) : null;
  if (!set) return out;
  if (set.naming === 'title' || set.naming === 'file') out.naming = set.naming;
  if (set.search === 'view' || set.search === 'built-in') out.search = set.search;
  if (set.order === 'title' || set.order === 'newest') out.order = set.order;
  if (set.reads && typeof set.reads === 'object' && !Array.isArray(set.reads)) {
    const reads = Object.entries(set.reads as Record<string, unknown>)
      .filter((e): e is [string, string] => READ_EXTENSION.test(e[0]) && typeof e[1] === 'string' && TYPE_ID.test(e[1]))
      .slice(0, 64)
      .map(([ext, id]) => [ext.toLowerCase(), id]);
    out.reads = Object.fromEntries(reads);
  }
  return out;
}

/** An extension `reads` may name (0888): its dot and a name, `.txt`, `.tar.gz` not (the last part alone is read). */
const READ_EXTENSION = /^\.[A-Za-z0-9][A-Za-z0-9_-]{0,15}$/;
/** A type's id, as components name them: `pandoc-markdown`, `acme.cards:deck`. */
const TYPE_ID = /^[a-z][a-z0-9.:-]{0,63}$/;

/** The parameters a workspace has: its kind's preset under the defaults, and what its file sets over both. */
export const parametersOf = (kind: ParametersSet | undefined, file: ParametersSet): WorkspaceParameters => ({ ...DEFAULT_PARAMETERS, ...kind, ...file });

/** A file's parameters with a change made to them (1153): `reads` extension by extension, over those it has now (`reads`). */
export function parametersChanged(file: ParametersSet, reads: WorkspaceParameters['reads'], change: unknown): ParametersSet {
  const given = change && typeof change === 'object' && 'reads' in change && change.reads && typeof change.reads === 'object' ? (change.reads as Record<string, unknown>) : null;
  const out = { ...file, ...parametersIn({ parameters: { ...change as object, reads: undefined } }) };
  if (given) out.reads = parametersIn({ parameters: { reads: { ...reads, ...given } } }).reads ?? {};
  return out;
}

/** Conflict markers git leaves in a line merge: <<<<<<<, |||||||, =======, >>>>>>>. */
const MARKER = /^(<{7}|\|{7}|={7}|>{7})( |$)/;

/**
 * The name in a name file's text, or null if there is none. Two renames at once
 * leave both in the file, between conflict markers: the first is taken. The
 * merge is the same commit on every device (merging.ts), so every device takes
 * the same one, until someone renames it again.
 */
export function parseName(text: string): string | null {
  return parseWorkspaceFile(text).name;
}

/** The name and the parameters (0878) in a name file's text: the first line that names the workspace, as parseName takes it. */
export function parseWorkspaceFile(text: string): { name: string | null; parameters: ParametersSet } {
  for (const line of text.split('\n')) {
    if (!line.trim() || MARKER.test(line)) continue;
    try {
      const v = JSON.parse(line) as { name?: unknown };
      if (v && typeof v.name === 'string' && v.name.trim()) return { name: v.name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME), parameters: parametersIn(v) };
    } catch {
      // Not a line of the file as the app writes it: the next may be.
    }
  }
  return { name: null, parameters: {} };
}

/** A workspace's name, from its working tree; null where none is set (a workspace made before 0061, or a folder opened), or it is a link (0037). */
export async function readWorkspaceName(dir: string): Promise<string | null> {
  try {
    return parseName((await confinedTo(dir).readBytes(NAME_FILE)).toString('utf8'));
  } catch {
    return null;
  }
}

/** The name and the parameters a workspace's file holds (0878), from its working tree; none where it has no file, or it is a link (0037). */
export async function readWorkspaceInfo(dir: string): Promise<{ name: string | null; parameters: ParametersSet }> {
  try {
    return parseWorkspaceFile((await confinedTo(dir).readBytes(NAME_FILE)).toString('utf8'));
  } catch {
    return { name: null, parameters: {} };
  }
}

/**
 * Write a workspace's name file (not committed), whole (a stop mid-write leaves the old one); refused if it, or .kuraa,
 * is a link (0037), confined as every workspace path (1000 R3). The parameters it sets (0878) are kept as they are,
 * unless given.
 */
export async function writeWorkspaceName(dir: string, name: string, parameters?: ParametersSet): Promise<void> {
  await confinedTo(dir).write(NAME_FILE, nameText(name, parameters ?? (await readWorkspaceInfo(dir)).parameters));
}

export interface FolderInfo {
  /** The folder, resolved. */
  dir: string;
  /** Top of the git working tree containing the folder, or null if there is none. */
  repoRoot: string | null;
  /** Entries in the folder, not counting hidden ones. */
  entries: number;
}

export async function inspectFolder(dir: string): Promise<FolderInfo> {
  dir = resolve(dir);
  const entries = (await readdir(dir)).filter((f) => !f.startsWith('.')).length;
  const top = await repositoryAt(dir).topLevel();
  // Resolved: git gives C:/Users/… on Windows, which compares unequal to C:\Users\….
  const root = top ? resolve(top) : null;
  // The folder chosen, named as it was chosen, where it is the repository's: git spells it as the disk does (on a Mac,
  // /private/var/… for /var/…), which the list and the answers would then show for a folder no one named so.
  const same = root !== null && root !== dir && (await realpath(root).catch(() => root)) === (await realpath(dir).catch(() => dir));
  return { dir, repoRoot: same ? dir : root, entries };
}

/** The git identity configured for a folder (repository, global or system); empty when unset. */
export async function gitIdentity(dir: string): Promise<{ name: string; email: string }> {
  const git = repositoryAt(resolve(dir));
  const get = async (key: string) => (await git.setting(key)) ?? '';
  return { name: await get('user.name'), email: await get('user.email') };
}

/**
 * Make a folder a git repository and commit what is already in it, with its name (`workspaceName`: the workspace is
 * named by whoever makes it, 0061) and what a Kuraa must know to change it (0208): with `kind`, that it is a workspace
 * of that kind (a notes workspace, 0601: NOTES); with `parameters`, how it behaves (0878), set in its file.
 */
export async function initWorkspace(dir: string, workspaceName?: string, o: { kind?: string; parameters?: ParametersSet } = {}): Promise<void> {
  dir = resolve(dir);
  if (workspaceName) await writeWorkspaceName(dir, cleanName(workspaceName), o.parameters);
  // What a Kuraa must know to change it (0208), in its first commit, where the folder says nothing of it already.
  // Not there, that is: one that could not be read is not written over (0832).
  const paths = confinedTo(dir);
  if ((await paths.readBytes(FORMAT_FILE).catch((e) => absent(e, null))) === null) await paths.write(FORMAT_FILE, formatText(coreWritten(o.kind ?? null)));
  const who = await gitIdentity(dir);
  const name = who.name || 'Kuraa host';
  const email = who.email || 'host@kuraa.invalid';
  const git = repositoryAt(dir);
  git.setAuthor({ name, email });
  // The branch git is set to start with, else main (not git's own old default).
  const branch = (await git.setting('init.defaultBranch')) || 'main';
  await git.init(branch);
  // Not a repository inside it (0136, Git.stage).
  await git.commitAll('Initialise workspace');
}
