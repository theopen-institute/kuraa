// A folder's listing under Bare, quicker (0370 step 3). bare-fs's readdir reads a folder through opendir 32 names a
// request, and for each entry joins a path and makes it relative again, though a listing that is not recursive needs
// neither: 2.6–3.4× Node's (0358). These read it 1,024 names a request and take each entry's name as it comes; a
// recursive listing, or one of a path given as a URL or bytes, is Bare's own. Put in for Node's names by the build
// (build.mjs's REPLACED): `readdir` (with a callback, or promised without), `readdirSync`, and `fs.promises.readdir`.
//
// The names are as Node gives them: text in `encoding` (utf8 if not said), or bytes where it is `'buffer'`; entries
// with `withFileTypes`. Its errors are opendir's, as Bare's own readdir's are.

/** An entry as bare-fs's Dir gives it (Node's Dirent's shape). */
interface Entry {
  name: string | Buffer;
}
interface Dir {
  read(): Promise<Entry | null>;
  close(): Promise<void>;
}
interface DirSync {
  readSync(): Entry | null;
  closeSync(): void;
}
type Options = string | { encoding?: string | null; withFileTypes?: boolean; recursive?: boolean } | null | undefined;
type OpenDir = (path: string, o: { bufferSize: number; encoding: string }) => Promise<Dir>;
type OpenDirSync = (path: string, o: { bufferSize: number; encoding: string }) => DirSync;
type Listing = (path: unknown, o?: Options) => Promise<unknown[]>;

/** Names read a request: a folder of up to this many in one. */
const BATCH = 1024;

const read = (o: Options) => {
  const { encoding, withFileTypes = false, recursive = false } = typeof o === 'string' ? { encoding: o } : (o ?? {});
  return { encoding: encoding ?? 'utf8', withFileTypes, recursive };
};

/** fs.promises.readdir, as Node's: a folder's names (or entries), from `opendir`; `own` (Bare's) where it is not ours. */
export function listing(opendir: OpenDir, own: Listing): Listing {
  return async (path, o) => {
    const { encoding, withFileTypes, recursive } = read(o);
    if (recursive || typeof path !== 'string') return own(path, o);
    const dir = await opendir(path, { bufferSize: BATCH, encoding });
    const out: unknown[] = [];
    try {
      for (let e = await dir.read(); e; e = await dir.read()) out.push(withFileTypes ? e : e.name);
    } finally {
      await dir.close();
    }
    return out;
  };
}

/** fs.readdirSync, as Node's, from `opendirSync`; `own` (Bare's) where it is not ours. */
export function listingSync(opendirSync: OpenDirSync, own: (path: unknown, o?: Options) => unknown[]): (path: unknown, o?: Options) => unknown[] {
  return (path, o) => {
    const { encoding, withFileTypes, recursive } = read(o);
    if (recursive || typeof path !== 'string') return own(path, o);
    const dir = opendirSync(path, { bufferSize: BATCH, encoding });
    const out: unknown[] = [];
    try {
      for (let e = dir.readSync(); e; e = dir.readSync()) out.push(withFileTypes ? e : e.name);
    } finally {
      dir.closeSync();
    }
    return out;
  };
}

/** fs.readdir, as Node's: told to a callback (err, names); promised where none is given (as Bare's is). */
export function listingWithCallback(list: Listing) {
  return (path: unknown, o?: Options | ((err: Error | null, names?: unknown[]) => void), cb?: (err: Error | null, names?: unknown[]) => void): Promise<unknown[]> | undefined => {
    if (typeof o === 'function') {
      cb = o;
      o = undefined;
    }
    const listed = list(path, o);
    if (!cb) return listed;
    const told = cb;
    listed.then((names) => told(null, names), (err: Error) => told(err));
    return undefined;
  };
}
