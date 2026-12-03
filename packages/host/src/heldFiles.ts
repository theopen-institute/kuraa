// Files another handle holds open, on Windows (0289): there a file open anywhere cannot be renamed or deleted, nor the
// folder holding it, where Linux and macOS take it away from under the handle. Two hold a repository's files a while
// after it is closed: the git program's long-lived processes (cat-file), stopped but not yet gone, and libgit2's
// repositories (es-git), which close their files only once collected, as es-git has no call that frees one. So on
// Windows, what is refused for a file held is tried again, a little later each time, garbage collected between.

const WINDOWS = process.platform === 'win32';
/** What Windows says of a file or folder another handle holds. */
const HELD = new Set(['EBUSY', 'EPERM', 'EACCES', 'ENOTEMPTY']);

let collect: Promise<(() => void) | null> | undefined;

/**
 * On Windows, garbage collected now, so libgit2's repositories no longer referred to close their files (their
 * finalizers run soon after). Elsewhere, nothing: a file held there can be renamed and deleted. (Node's v8 and vm,
 * loaded only here, on Windows: the host runs under Bare too, on phones.)
 */
export async function letGoOfFiles(): Promise<void> {
  if (!WINDOWS) return;
  collect ??= (async () => {
    try {
      const [{ setFlagsFromString }, { runInNewContext }] = await Promise.all([import('node:v8'), import('node:vm')]);
      setFlagsFromString('--expose-gc');
      return runInNewContext('gc') as () => void;
    } catch {
      return null;
    }
  })();
  (await collect)?.();
}

/** `fn` again where Windows refuses it for a file still held, up to `tries` times over a few seconds. */
export async function whenLetGo<T>(fn: () => Promise<T>, tries = 12): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (!WINDOWS || !code || !HELD.has(code) || i >= tries) throw e;
      await letGoOfFiles();
      await new Promise((r) => setTimeout(r, 40 * i));
    }
  }
}
