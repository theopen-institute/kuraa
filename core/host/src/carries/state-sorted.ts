// TRANSITION(1065, until 0.41): Kuraa's folder in a workspace's git folder, all in one heap before 0.39, sorted; and what the workspace is taken out of git's config.
//
// Run as a workspace is first opened (stateDir.ts), before anything reads it, and waited for: by its host as it has
// taken the folder (holdFolder), by the command line, by a look at a copied folder. Each thing is renamed into its
// folder (base/stateFolder.ts), so a stop on the way leaves each at one place or the other, and the next open goes on.
// What the workspace is (its id, its secret, …) is written whole into its file first, and only then taken out of git's
// config. What an older version left that nothing reads any more goes (LEFT_OVER); a name not known here stays.
//
// Never under a Kuraa from before that has the workspace open in another process: it would find its records gone.
// One started later on this computer opens nothing, and says to update (`state-sorted` in ~/.kuraa/format.json, 0644).
import { lstat, mkdir, readdir, rename, rm, rmdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { absent, readIfThere, TEMPORARY_NAME } from '../base/files.js';
import { inState, makeStateFolders, STATE_FOLDERS, stateDirIn, stateFolderOf } from '../base/stateFolder.js';
import { lockHolder } from '../processLock.js';
import type { Repository } from '../repository.js';
import { changeWorkspaceFile, type WorkspaceFile } from '../base/workspaceFile.js';
import { carry, type FolderContext } from './carry.js';

export type SortedRepository = Pick<Repository, 'gitDir' | 'ownSettings' | 'setSetting' | 'unsetSetting'>;

/** What versions before left there that nothing reads: the policy's base (0903) and its order, and files of November's. */
const LEFT_OVER = new Set(['base', 'base-order.json', 'legacy-last.json', 'words.json', 'accept.json', 'peer.json', 'held-back.json', 'joined-link.before-0761', 'bin', 'tmp']);
/** A pack being written as a Kuraa stopped (sealedPacks.ts, sealedRefs.ts). */
const PACK_LEFT = /^(pack|sealed-ref)-[0-9a-f]{12}\.pack$/;

/** What was in git's config, and what each is called in the workspace's file. */
const TEXTS = { 'kuraa.workspace': 'workspace', 'kuraa.secret': 'secret', 'kuraa.genesis': 'genesis', 'kuraa.forkedfrom': 'forkedFrom', 'kuraa.originsecret': 'originSecret', 'kuraa.devicename': 'deviceName' } as const;
const LISTS = { 'kuraa.revokedlinks': 'revokedLinks', 'kuraa.dismissedclashes': 'dismissedClashes' } as const;
/** Settings no version reads now: only taken away. */
const UNREAD = ['kuraa.secretbefore', 'kuraa.handover', 'kuraa.removed'];
const SETTINGS = [...Object.keys(TEXTS), ...Object.keys(LISTS), ...UNREAD];
const SIGNERS = 'gpg.ssh.allowedSignersFile';

/** Where a name at the top of the folder goes: null, taken away; undefined, left where it is. */
function placeOf(stateDir: string, name: string): string | null | undefined {
  if (LEFT_OVER.has(name) || PACK_LEFT.test(name) || TEMPORARY_NAME.test(name)) return null;
  const checking = /^fetch-checking-(.+)$/.exec(name);
  if (checking) return inState(stateDir, 'fetch-checking', checking[1]!);
  if (stateFolderOf(name)) return join(stateDir, stateFolderOf(name)!, name);
  // One set aside beside what it was (`records.json.damaged-…`): it goes with it.
  for (let at = name.lastIndexOf('.'); at > 0; at = name.lastIndexOf('.', at - 1)) {
    const folder = stateFolderOf(name.slice(0, at));
    if (folder) return join(stateDir, folder, name);
  }
  return undefined;
}

/** The names at the top of the folder, each with where it goes; those that stay left out. */
async function toMove(stateDir: string): Promise<{ from: string; to: string | null }[]> {
  const names = await readdir(stateDir).catch((e) => absent(e, [] as string[]));
  return names.flatMap((name) => {
    const to = placeOf(stateDir, name);
    return to === undefined || (STATE_FOLDERS as string[]).includes(name) ? [] : [{ from: join(stateDir, name), to }];
  });
}

/** What git's config says of the workspace. A config that cannot be read now is thrown, never taken for one saying nothing. */
async function inConfig(git: SortedRepository, gitDir: string): Promise<[string, string][]> {
  const text = await readIfThere(join(gitDir, 'config'));
  if (!text || !/^\s*\[kuraa\]/im.test(text)) return [];
  const all = await git.ownSettings();
  if (!all.length) throw new Error(`Could not read ${join(gitDir, 'config')}`);
  return all.filter(([k]) => SETTINGS.includes(k));
}

/** A file or folder given its place; two folders of a name made one; a file there already kept, this one beside it. */
async function moveTo(from: string, to: string): Promise<void> {
  const there = await lstat(to).catch((e) => absent(e, null));
  const own = await lstat(from).catch((e) => absent(e, null));
  if (!own) return;
  if (there?.isDirectory() && own.isDirectory()) {
    for (const name of await readdir(from)) await moveTo(join(from, name), join(to, name));
    await rmdir(from);
    return;
  }
  await mkdir(dirname(to), { recursive: true, mode: 0o700 });
  // (Gone meanwhile: another process sorting the same folder took it to the same place.)
  await rename(from, there ? `${to}.from-before-${Date.now()}` : to).catch((e) => absent(e, undefined));
}

/** How long a Kuraa in another process, opening the workspace now, is given to sort it itself. */
const OTHER_MS = 5000;

/** The process that has the workspace open in another Kuraa; 0 where none has. */
async function heldBy(stateDir: string): Promise<number> {
  return lockHolder((await readIfThere(join(stateDir, 'host.lock'))) ?? '');
}

const needed = async ({ git }: FolderContext): Promise<boolean> => {
  const gitDir = await git.gitDir();
  return (await toMove(stateDirIn(gitDir))).length > 0 || (await inConfig(git, gitDir)).length > 0;
};

export default carry({
  id: 'state-sorted',
  record: '1065',
  version: '0.39.0',
  until: '0.41',
  scope: 'folder',
  what: 'what Kuraa keeps beside the workspace’s history sorted into folders, by what each is for',
  needed,
  carry: async (ctx) => {
    const { git } = ctx;
    const gitDir = await git.gitDir();
    const stateDir = stateDirIn(gitDir);
    const until = Date.now() + OTHER_MS;
    for (let pid = await heldBy(stateDir); pid; pid = await heldBy(stateDir)) {
      if (!(await needed(ctx))) return;
      if (Date.now() > until) throw new Error(`This workspace is open in an older Kuraa on this computer (process ${pid}). Close it there, then open it here.`);
      await new Promise((r) => setTimeout(r, 100));
    }
    await makeStateFolders(stateDir);
    const said = await inConfig(git, gitDir);
    if (said.some(([k]) => !UNREAD.includes(k))) {
      await changeWorkspaceFile(stateDir, (v: WorkspaceFile) => {
        // What the file says already is the later word: one moved before, a stop having left it in the config too.
        const values = (key: string) => said.filter(([k]) => k === key).map(([, value]) => value);
        for (const [key, name] of Object.entries(TEXTS)) v[name] ??= values(key).at(-1);
        for (const [key, name] of Object.entries(LISTS)) if (values(key).length) v[name] = [...new Set([...(v[name] ?? []), ...values(key)])];
      });
    }
    for (const { from, to } of await toMove(stateDir)) {
      if (to) await moveTo(from, to);
      else await rm(from, { recursive: true, force: true });
    }
    // Where git finds whose signatures are whose: the file moved.
    if ((await git.ownSettings()).some(([k, v]) => k === SIGNERS.toLowerCase() && v === join(stateDir, 'allowed_signers'))) await git.setSetting(SIGNERS, inState(stateDir, 'allowed_signers'));
    for (const key of new Set(said.map(([k]) => k))) await git.unsetSetting(key, { all: true });
  },
});
