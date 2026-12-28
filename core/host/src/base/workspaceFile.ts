// What a workspace is on this device (docs/decisions/1065-the-state-folder-sorted.md): its id and secret, where its log
// begins, what it was forked from, this device's name in it; in `device/workspace.json` of its state, readable by this
// computer's user alone. In git's own config (`kuraa.*`) until 0.39, moved from there by carries/state-sorted.ts.
import { join } from 'node:path';
import { absent, inTurn, isThereAsync, readIfThere, writeAtomic } from './files.js';
import { inState, makeStateFolders, stateDirIn } from './stateFolder.js';

/** What is asked of a repository here (repository.ts). */
interface Settings {
  gitDir(): Promise<string>;
  setting(key: string): Promise<string | null>;
}

export interface WorkspaceFile {
  /** The workspace's id, hex: names it to people and peers; not a secret. */
  workspace?: string;
  /** Its secret, hex: devices find each other by it. */
  secret?: string;
  /** The genesis its log is pinned to. */
  genesis?: string;
  /** The workspace it was forked from (`<id>@<commit>`), and that one's secret. */
  forkedFrom?: string;
  originSecret?: string;
  /** What this device is called, where its person named it. */
  deviceName?: string;
  /** Links that no longer let anyone in. */
  revokedLinks?: string[];
  /** Changes that had no effect whose lines Health no longer shows here (0937). */
  dismissedClashes?: string[];
}

const TEXTS = ['workspace', 'secret', 'genesis', 'forkedFrom', 'originSecret', 'deviceName'] as const;
const LISTS = ['revokedLinks', 'dismissedClashes'] as const;

/** Its path. */
export const workspaceFileIn = (stateDir: string): string => inState(stateDir, 'workspace.json');

/** What it says; null where there is none. One that cannot be read, or is not what it should hold, is thrown (0832): taken for none, the workspace would be founded anew. */
export async function readWorkspaceFile(stateDir: string): Promise<WorkspaceFile | null> {
  const file = workspaceFileIn(stateDir);
  const text = await readIfThere(file);
  if (text === null) return null;
  let v: Record<string, unknown>;
  try {
    v = JSON.parse(text) as Record<string, unknown>;
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('not what it should hold');
    for (const k of TEXTS) if (v[k] !== undefined && typeof v[k] !== 'string') throw new Error(`its ${k} is not text`);
    for (const k of LISTS) if (v[k] !== undefined && !(Array.isArray(v[k]) && (v[k] as unknown[]).every((x) => typeof x === 'string'))) throw new Error(`its ${k} is not a list`);
  } catch (e) {
    throw new Error(`Could not read what this workspace is (${file}): ${(e as Error).message}`, { cause: e });
  }
  return v as WorkspaceFile;
}

/** Changed, in the file's turn, and written whole: `change` alters what it is given. What is undefined after is not kept. */
export async function changeWorkspaceFile(stateDir: string, change: (v: WorkspaceFile) => void): Promise<void> {
  const file = workspaceFileIn(stateDir);
  await inTurn(file, async () => {
    const v = (await readWorkspaceFile(stateDir)) ?? {};
    change(v);
    await makeStateFolders(stateDir);
    await writeAtomic(file, `${JSON.stringify(v, null, 2)}\n`, { mode: 0o600 });
  });
}

/** The id and secret a repository has, as a workspace shared between devices; null where it is none. Read without opening or sorting anything: also of a folder only looked at. */
export async function workspaceAt(git: Settings): Promise<{ id: string | null; secret: string | null }> {
  // No repository there (a folder about to be made one): no workspace, as its settings say below.
  const gitDir = await git.gitDir().catch(() => null);
  const v = gitDir && (await readWorkspaceFile(stateDirIn(gitDir)).catch((e) => absent(e, null)));
  if (v) return { id: v.workspace ?? null, secret: v.secret ?? null };
  // TRANSITION(1065, until 0.41): one not opened since is as it was, in git's config.
  return { id: await git.setting('kuraa.workspace'), secret: await git.setting('kuraa.secret') };
}

/** The id of the workspace a repository holds; null where it holds none, or cannot be read. */
export const workspaceIdAt = (git: Settings): Promise<string | null> => workspaceAt(git).then((w) => w.id, () => null);

/** Whether the workspace a repository holds was joined by an invite link, which only a device that joined by one keeps. */
export async function joinedByLink(git: Pick<Settings, 'gitDir'>): Promise<boolean> {
  const stateDir = stateDirIn(await git.gitDir());
  // TRANSITION(1065, until 0.41): or, not opened since, kept as it was, at the top of Kuraa's folder.
  return (await isThereAsync(inState(stateDir, 'joined-link'))) || isThereAsync(join(stateDir, 'joined-link'));
}
