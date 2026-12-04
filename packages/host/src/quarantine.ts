// Objects taken in before they are kept (packs.ts, 0227), as git keeps what a push brings until it is checked
// (its quarantine, tmp_objdir): a repository of their own, next to the workspace's objects, that sees those
// objects too (objects/info/alternates). What a pack brings goes there and is checked there; only once it is sound
// are its objects kept among the workspace's, and otherwise the folder is taken away with all of it: nothing of a
// refused pack is kept (0136).
//
// Kept as git's fetch keeps what it brings (fetch.unpackLimit): a pack of fewer than 100 objects as objects of
// their own (loose), a larger one as the pack. Else every small fetch would leave a pack of its own, and git's
// housekeeping, started in the background by the next git that runs, would gather them again and again.
import { mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { letGoOfFiles, whenLetGo } from './heldFiles.js';
import type { Quarantine, Repository } from './repository.js';

/** Fewer objects than this in a pack: kept loose (git's fetch.unpackLimit, by default). */
export const UNPACK_BELOW = 100;

/** A pack index's object ids (version 2, as git and libgit2 write, or 1); `what` names it where it is of another version. */
export function packIndex(idx: Buffer, idBytes = 20, what = 'a pack'): string[] {
  const v2 = idx.length >= 8 && idx.readUInt32BE(0) === 0xff744f63;
  if (v2 && idx.readUInt32BE(4) !== 2) throw new Error(`${what}: a pack index of version ${idx.readUInt32BE(4)}`);
  const fanout = v2 ? 8 : 0;
  const count = idx.readUInt32BE(fanout + 255 * 4);
  const ids: string[] = [];
  const start = fanout + 256 * 4;
  // Version 2: the ids one after another; version 1: each after its offset (four bytes).
  for (let i = 0; i < count; i++) {
    const at = v2 ? start + i * idBytes : start + i * (4 + idBytes) + 4;
    ids.push(idx.toString('hex', at, at + idBytes));
  }
  return ids;
}

/** A quarantine for `main`'s objects, its repository made by `make` (the same git as main's). */
export async function quarantineOf(main: Repository, make: (gitDir: string) => Repository): Promise<Quarantine> {
  const objects = join(await main.gitDir(), 'objects');
  await sweep(objects);
  // Beside the objects, as git's incoming folders are: the same file system, so keeping a pack is a rename.
  const dir = await mkdtemp(join(objects, 'incoming-'));
  await mkdir(join(dir, 'objects', 'pack'), { recursive: true });
  await mkdir(join(dir, 'objects', 'info'), { recursive: true });
  await mkdir(join(dir, 'refs'), { recursive: true });
  await writeFile(join(dir, 'HEAD'), 'ref: refs/heads/main\n');
  await writeFile(join(dir, 'config'), '[core]\n\trepositoryformatversion = 0\n\tbare = true\n');
  await writeFile(join(dir, 'objects', 'info', 'alternates'), `${objects}\n`);
  const repo = make(dir);
  let done = false;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    repo.close();
    void letGoOfFiles();
  };
  const drop = async () => {
    if (done) return;
    done = true;
    close();
    // Not taken away (Windows, a file in it held a while longer: heldFiles.ts): left, to go at a later sweep.
    await whenLetGo(() => rm(dir, { recursive: true, force: true })).catch(() => undefined);
  };
  return {
    repo,
    async keep() {
      if (done) throw new Error('This quarantine is done with');
      const pack = join(dir, 'objects', 'pack');
      const files = await readdir(pack);
      const large: string[] = [];
      for (const p of files.filter((f) => f.endsWith('.pack'))) {
        const base = p.slice(0, -'.pack'.length);
        const ids = packIndex(await readFile(join(pack, `${base}.idx`)));
        if (ids.length < UNPACK_BELOW) await main.unpack(join(pack, p), ids, repo);
        else large.push(base);
      }
      // Its repository closed before its packs are moved: on Windows a pack it still holds open cannot be.
      if (large.length) close();
      for (const base of large) {
        // The pack before its index (a reader finds a pack by its index: never an index without its pack), and
        // what else git wrote for it (its reverse index) between.
        const own = files.filter((f) => f.startsWith(`${base}.`));
        const order = (f: string) => (f.endsWith('.pack') ? 0 : f.endsWith('.idx') ? 2 : 1);
        for (const f of own.sort((a, b) => order(a) - order(b))) await whenLetGo(() => rename(join(pack, f), join(objects, 'pack', f)));
      }
      await drop();
    },
    drop,
  };
}

/** Incoming folders left an hour or more (a drop that could not take one away, a stop part way): taken away now. */
async function sweep(objects: string): Promise<void> {
  const names = await readdir(objects).catch(() => [] as string[]);
  for (const name of names.filter((n) => n.startsWith('incoming-'))) {
    const at = join(objects, name);
    const old = await stat(at).then((s) => Date.now() - s.mtimeMs > 3600_000, () => false);
    if (old) await rm(at, { recursive: true, force: true }).catch(() => undefined);
  }
}
