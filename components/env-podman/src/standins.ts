// Folders holding a hidden file, shown to a container as folders of their own (0137).
//
// A file hidden from a document's readers was hidden by an empty file put over its name. On a disk that takes two
// spellings for one file (a Mac's: `PAY.CSV` for `pay.csv`, or another Unicode form; Windows' too) the other spelling
// reached the file itself: Linux keeps an entry for each spelling of a file, and the cover was on one. A folder has one
// entry under every spelling, so a mount over a folder holds. So each folder holding a hidden file is shown as a folder
// of its own, a stand-in, made here and mounted read-only over it: links to the files that may be seen, the folders
// beside them mounted from the workspace as they are, and nothing of what is hidden, under any spelling.
//
//   - Files are hard links to the workspace's (no copy, and what is written into a file in place is seen at once);
//     where the stand-in is on another disk than the workspace, copies (a clone where the disk can make one).
//   - Made afresh before each run (`refresh`): a save writes a new file and renames it over the old, and a link is to
//     the old one; a file added is linked, one taken away unlinked. A folder added or taken away beside a hidden file
//     can only be shown by a new container (its mount is made as it starts): `refresh` says so, and the session is
//     started afresh.
//   - Read-only, whatever the policy lets code write: what it wrote into a stand-in would never reach the workspace.
//   - A hidden file is known by its name and by which file on disk it is (device and inode): by its name as a save
//     replaces it; by the file under another spelling, and as hard links elsewhere in the folder.
//   - The workspace's `.git`, a file pointing to its history elsewhere (0700), keeps an empty file over it: it holds
//     only where that history is, and a stand-in at the top of every workspace would make all of it read-only.
//   - A hidden folder keeps an empty one over it, as before (or, in a stand-in, is left out of it).
import { randomBytes } from 'node:crypto';
import { constants, type Stats } from 'node:fs';
import { copyFile, link, lstat, mkdir, mkdtemp, readdir, readlink, realpath, rename, rm, symlink, unlink } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

/** The mounts a container needs to show the workspace with nothing hidden in sight. */
export interface ShownMounts {
  /** Stand-ins: each folder holding a hidden file ('' for the workspace's top), shown read-only from `host`. */
  standIns: { rel: string; host: string }[];
  /** Folders inside stand-ins, mounted from the workspace as they are (with the workspace's access). */
  folders: string[];
  /** Hidden paths still covered by an empty file or folder: folders outside stand-ins, and the `.git` pointer. */
  covered: string[];
}

export interface Shown extends ShownMounts {
  /** Make each stand-in what its folder now holds. False where a folder was added or taken away beside a hidden file. */
  refresh(): Promise<boolean>;
  /** Take the stand-ins away (the container has ended). */
  remove(): Promise<void>;
}

/** Where `dir` (a host folder) keeps a process's stand-ins: a folder of its own beside it, named for this process. */
const PREFIX = 'shown-';

interface Folder {
  rel: string;
  host: string;
  /** The hidden files in it: their names as the policy gives them, and as each was found on disk. */
  hidden: string[];
  /** Its folders shown, as the stand-in was made: another set means a new container. */
  folders: string[];
  /** What each name in the stand-in was made from (a link: device and inode; a copy: those, size and time). */
  made: Map<string, string>;
}

const id = (st: Stats) => `${st.dev}:${st.ino}`;

/**
 * Plan and make the stand-ins for a workspace and the paths hidden in it (relative, as `Policy.hide`), in a new folder
 * under `dir`. Paths not on disk are left out (nothing to hide), as hiddenOnDisk leaves them out.
 */
export async function showHidden(workspace: string, hide: string[], dir: string): Promise<Shown> {
  const top = await realpath(workspace);
  const files: { rel: string; parent: string }[] = [];
  const folders: { rel: string; id: string }[] = [];
  const covered: string[] = [];
  for (const raw of hide) {
    const rel = raw.replace(/^\/+|\/+$/g, '');
    if (!rel) continue;
    const st = await lstat(join(top, rel)).catch(() => null);
    if (!st) continue;
    if (st.isDirectory()) folders.push({ rel, id: id(st) });
    else if (rel === '.git') covered.push(rel);
    else files.push({ rel, parent: dirname(rel) === '.' ? '' : dirname(rel) });
  }
  // A file in a folder hidden whole is hidden with it: no stand-in for it.
  const inHidden = (rel: string) => folders.some((f) => rel === f.rel || rel.startsWith(`${f.rel}/`));
  // Each folder holding a hidden file, by its name on disk (where the policy spells it otherwise, the disk's is the one
  // a container mounts over). One outside the workspace (through a link) is not the workspace's to show.
  const byRel = new Map<string, Folder>();
  for (const f of files) {
    if (inHidden(f.rel)) continue;
    const real = await realpath(join(top, f.parent)).catch(() => null);
    if (real === null || (real !== top && !real.startsWith(`${top}/`))) continue;
    const rel = real === top ? '' : real.slice(top.length + 1);
    let folder = byRel.get(rel);
    if (!folder) byRel.set(rel, (folder = { rel, host: '', hidden: [], folders: [], made: new Map() }));
    folder.hidden.push(f.rel);
  }
  // A stand-in of the top leaves the history's pointer out, as a hidden file of it.
  if (covered.includes('.git')) byRel.get('')?.hidden.push('.git');
  await mkdir(dir, { recursive: true });
  await leftBehind(dir);
  const root = byRel.size ? await mkdtemp(join(dir, `${PREFIX}${process.pid}-`)) : null;
  const standIns = [...byRel.values()];
  // A hidden folder inside a stand-in is left out of it; one elsewhere keeps its cover. The `.git` pointer too.
  const standing = new Set(standIns.map((s) => s.rel));
  const inStandIn = (rel: string) => standing.has(dirname(rel) === '.' ? '' : dirname(rel));
  for (const f of folders) if (!inStandIn(f.rel)) covered.push(f.rel);
  const shownCovered = covered.filter((rel) => rel !== '.git' || !standing.has(''));
  const hiddenFolders = new Set(folders.map((f) => f.id));
  const shownFolders: string[] = [];
  let n = 0;
  for (const s of standIns) {
    s.host = join(root!, String(n++));
    await mkdir(s.host);
    s.folders = await make(top, s, hiddenFolders);
    for (const name of s.folders) {
      const rel = s.rel ? `${s.rel}/${name}` : name;
      if (!standing.has(rel)) shownFolders.push(rel);
    }
  }
  return {
    standIns: standIns.map((s) => ({ rel: s.rel, host: s.host })),
    folders: shownFolders,
    covered: shownCovered,
    async refresh() {
      let same = true;
      for (const s of standIns) {
        const now = await make(top, s, hiddenFolders);
        if (now.length !== s.folders.length || now.some((f, i) => f !== s.folders[i])) same = false;
      }
      return same;
    },
    async remove() {
      if (root) await rm(root, { recursive: true, force: true }).catch(() => undefined);
    },
  };
}

/**
 * Make (or make again) one stand-in from its folder: returns the folders in it shown (sorted), each an empty folder in
 * the stand-in for a mount to go over. Folders already there are never touched: a container's mount is on them.
 */
async function make(top: string, s: Folder, hiddenFolders: Set<string>): Promise<string[]> {
  const real = s.rel ? join(top, s.rel) : top;
  // The hidden files as they are now: a save since gave one a new inode.
  const hiddenIds = new Set<string>();
  const hiddenNames = new Set<string>();
  for (const rel of s.hidden) {
    hiddenNames.add(basename(rel));
    const st = await lstat(join(top, rel)).catch(() => null);
    if (st) hiddenIds.add(id(st));
  }
  const entries = await readdir(real).catch(() => [] as string[]);
  const want = new Map<string, Stats>();
  for (const name of entries) {
    if (hiddenNames.has(name)) continue;
    const st = await lstat(join(real, name)).catch(() => null);
    if (!st || hiddenIds.has(id(st))) continue;
    if (st.isDirectory() && hiddenFolders.has(id(st))) continue;
    if (st.isDirectory() || st.isFile() || st.isSymbolicLink()) want.set(name, st);
  }
  // What is there and no longer wanted, or wanted as something else, goes (a folder only if it was never mounted on).
  for (const name of await readdir(s.host)) {
    const there = await lstat(join(s.host, name)).catch(() => null);
    const w = want.get(name);
    if (!there) continue;
    if (there.isDirectory()) continue; // a mount point: a folder gone is said by the folders' list, below
    if (!w || w.isDirectory() || (w.isSymbolicLink() !== there.isSymbolicLink())) {
      await unlink(join(s.host, name)).catch(() => undefined);
      s.made.delete(name);
    }
  }
  const shown: string[] = [];
  for (const [name, st] of want) {
    const from = join(real, name);
    const to = join(s.host, name);
    if (st.isDirectory()) {
      shown.push(name);
      await mkdir(to).catch(() => undefined);
      continue;
    }
    if (st.isSymbolicLink()) {
      const target = await readlink(from).catch(() => null);
      if (target === null) continue;
      const stamp = `link:${target}`;
      if (s.made.get(name) === stamp) continue;
      await replace(to, (tmp) => symlink(target, tmp));
      s.made.set(name, stamp);
      continue;
    }
    const linked = id(st);
    const copied = `${linked}:${st.size}:${st.mtimeMs}`;
    const before = s.made.get(name);
    if (before === linked || before === copied) continue;
    // A hard link where the stand-in is on the workspace's disk; else a copy (a clone, where the disk makes one).
    let stamp = linked;
    await replace(to, async (tmp) => {
      try {
        await link(from, tmp);
      } catch {
        await copyFile(from, tmp, constants.COPYFILE_FICLONE);
        stamp = copied;
      }
    });
    s.made.set(name, stamp);
  }
  return shown.sort();
}

/** Put something at `to` by making it under another name and renaming it there: never a moment with nothing. */
async function replace(to: string, makeAt: (tmp: string) => Promise<void>): Promise<void> {
  const tmp = join(dirname(to), `.kuraa-${randomBytes(6).toString('hex')}`);
  await makeAt(tmp);
  await rename(tmp, to).catch(async (e: Error) => {
    await rm(tmp, { force: true }).catch(() => undefined);
    throw e;
  });
}

/** Stand-ins a process that has ended left behind (a host that crashed): those of this process's id alive are kept. */
async function leftBehind(dir: string): Promise<void> {
  for (const name of await readdir(dir).catch(() => [] as string[])) {
    const m = new RegExp(`^${PREFIX}(\\d+)-`).exec(name);
    if (!m) continue;
    const pid = Number(m[1]);
    if (pid === process.pid || alive(pid)) continue;
    await rm(join(dir, name), { recursive: true, force: true }).catch(() => undefined);
  }
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
}
