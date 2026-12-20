// Objects taken in before they are kept (packs.ts, 0227), as git keeps what a push brings until it is checked
// (its quarantine, tmp_objdir): a repository of their own, next to the workspace's objects, that sees those
// objects too (objects/info/alternates). What a pack brings goes there and is checked there; only once it is sound
// are its objects kept among the workspace's, and otherwise the folder is taken away with all of it: nothing of a
// refused pack is kept (0136).
//
// Kept as git's fetch keeps what it brings (fetch.unpackLimit): a pack of fewer than 100 objects as objects of
// their own (loose), a larger one as the pack. Else every small fetch would leave a pack of its own, and git's
// housekeeping, started in the background by the next git that runs, would gather them again and again.
import { mkdir, mkdtemp, readdir, readFile, rename, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { letGoOfFiles, whenLetGo } from './heldFiles.js';
import { durable } from './housekeeping.js';
import { packIndexIds } from './pack-index.js';
import type { Quarantine, Repository } from './repository.js';

/** Fewer objects than this in a pack: kept loose (git's fetch.unpackLimit, by default). */
export const UNPACK_BELOW = 100;

/** A quarantine for `main`'s objects, its repository made by `make` (the same git as main's). */
export async function quarantineOf(main: Repository, make: (gitDir: string) => Repository, o: { alone?: boolean } = {}): Promise<Quarantine> {
  const objects = join(await main.gitDir(), 'objects');
  await sweep(objects);
  // Beside the objects, as git's incoming folders are: the same file system, so keeping a pack is a rename.
  const dir = await mkdtemp(join(objects, 'incoming-'));
  await mkdir(join(dir, 'objects', 'pack'), { recursive: true });
  await mkdir(join(dir, 'objects', 'info'), { recursive: true });
  await mkdir(join(dir, 'refs'), { recursive: true });
  // A repository made afresh in a folder of its own, let go of if anything fails.
  /* eslint-disable kuraa/write-whole */
  await writeFile(join(dir, 'HEAD'), 'ref: refs/heads/main\n');
  await writeFile(join(dir, 'config'), '[core]\n\trepositoryformatversion = 0\n\tbare = true\n');
  // Alone (0860): seeing none of the workspace's objects, so that what is read from it is what the pack brought.
  if (!o.alone) await writeFile(join(dir, 'objects', 'info', 'alternates'), `${objects}\n`);
  /* eslint-enable kuraa/write-whole */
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
    async ids() {
      const pack = join(dir, 'objects', 'pack');
      const out: string[] = [];
      for (const p of (await readdir(pack)).filter((f) => f.endsWith('.idx'))) out.push(...packIndexIds(await readFile(join(pack, p)), p));
      return out;
    },
    async keep() {
      if (done) throw new Error('This quarantine is done with');
      const pack = join(dir, 'objects', 'pack');
      const files = await readdir(pack);
      const large: string[] = [];
      for (const p of files.filter((f) => f.endsWith('.pack'))) {
        const base = p.slice(0, -'.pack'.length);
        const ids = packIndexIds(await readFile(join(pack, `${base}.idx`)), p);
        if (ids.length < UNPACK_BELOW) {
          await main.unpack(ids, repo);
          continue;
        }
        // Mostly what is here already (another device's whole sealed pack, the history entire, 0868 item 7): only what is
        // new kept, as its own objects, where that is few (0955). Kept whole, each was the history once again.
        const fresh = await main.missing(ids);
        if (fresh.length < UNPACK_BELOW) {
          if (fresh.length) await main.unpack(fresh, repo);
          continue;
        }
        large.push(base);
      }
      // Its repository closed before its packs are moved: on Windows a pack it still holds open cannot be.
      if (large.length) close();
      for (const base of large) {
        // The pack before its index (a reader finds a pack by its index: never an index without its pack), and
        // what else git wrote for it (its reverse index) between; each on the disk itself first, as git's fetch has
        // its packs (core.fsync), so the refs set to what it holds never name a pack a power cut left short.
        const own = files.filter((f) => f.startsWith(`${base}.`));
        const order = (f: string) => (f.endsWith('.pack') ? 0 : f.endsWith('.idx') ? 2 : 1);
        // Each dated now, as it comes here: housekeeping takes a pack whose index has not come for an hour for one a stop
        // left (leftWithoutIndex), and a pack written over an hour ago, checked since, would be taken so between the
        // two renames (0809).
        const now = new Date();
        for (const f of own) await utimes(join(pack, f), now, now);
        for (const f of own) durable(join(pack, f));
        for (const f of own.sort((a, b) => order(a) - order(b))) await whenLetGo(() => rename(join(pack, f), join(objects, 'pack', f)));
        durable(join(objects, 'pack'));
      }
      await drop();
    },
    drop,
  };
}

/** How long an incoming folder is left untouched before it is taken for one nothing will finish. */
const LEFT_MS = 3600_000;

/**
 * Incoming folders left an hour or more (a drop that could not take one away, a stop part way): taken away now. Left
 * means nothing written in it for that long: the folder's own time is its making's (a pack is written in a folder
 * under it), so the newest of it and its pack folder's files is when it was last written; a fetch still coming,
 * however long, writes its pack as it comes (its idle limit is minutes), and is never taken for one left.
 */
async function sweep(objects: string): Promise<void> {
  // eslint-disable-next-line kuraa/read-not-absent -- nothing swept
  const names = await readdir(objects).catch(() => [] as string[]);
  // eslint-disable-next-line kuraa/read-not-absent -- an incoming fetch at worst, fetched again
  const mtime = (p: string) => stat(p).then((s) => s.mtimeMs, () => 0);
  for (const name of names.filter((n) => n.startsWith('incoming-'))) {
    const at = join(objects, name);
    const pack = join(at, 'objects', 'pack');
    const times = [await mtime(at), await mtime(pack)];
    // eslint-disable-next-line kuraa/read-not-absent -- an incoming fetch at worst, fetched again
    for (const f of await readdir(pack).catch(() => [] as string[])) times.push(await mtime(join(pack, f)));
    if (Date.now() - Math.max(...times) > LEFT_MS) await rm(at, { recursive: true, force: true }).catch(() => undefined);
  }
}
