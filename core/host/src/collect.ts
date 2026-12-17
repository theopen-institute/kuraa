// Garbage collected on purpose (0864). es-git's repositories, and every wrapper made from one (a walk, an index, a
// tree…), free what libgit2 keeps for them (each walk's commits, the repository's object cache, its open files) only
// when collected, and es-git has no call that frees one. V8 sees only their small wrappers, not the native memory
// behind them, so a thread whose heap stays small (the git workers) seldom collects in full: repositories let go of
// piled up uncollected, some 50 MB an hour in the desktop host, and a full collection gave back 58 MB of 159.

let made: Promise<(() => void) | null> | undefined;

/**
 * This thread's `gc()`, where V8 lets one be made (Node: v8's flag, then the function from a fresh context); null
 * where not (Bare, on phones: node:v8 and node:vm are not there), and nothing is collected on purpose.
 */
export function collector(): Promise<(() => void) | null> {
  made ??= (async () => {
    try {
      const [{ setFlagsFromString }, { runInNewContext }] = await Promise.all([import('node:v8'), import('node:vm')]);
      setFlagsFromString('--expose-gc');
      return runInNewContext('gc') as () => void;
    } catch {
      return null;
    }
  })();
  return made;
}

/** How long after a repository is let go of it is collected, and how far apart two collections are, at least. */
export const COLLECT_AFTER_MS = 2_000;
export const COLLECT_APART_MS = 30_000;

let soon: ReturnType<typeof setTimeout> | null = null;
let last = 0;

/**
 * Garbage collected in this thread a little later (COLLECT_AFTER_MS), once for all that is let go of meanwhile, and no
 * sooner than COLLECT_APART_MS after the last: a full collection takes some tens of milliseconds of the host's main
 * thread. Called when a repository is let go of, so what libgit2 keeps for it goes too.
 */
export function collectSoon(): void {
  if (soon) return;
  soon = setTimeout(
    () => {
      soon = null;
      last = Date.now();
      void collector().then((gc) => gc?.());
    },
    Math.max(COLLECT_AFTER_MS, last + COLLECT_APART_MS - Date.now()),
  );
  (soon as { unref?: () => void }).unref?.();
}
