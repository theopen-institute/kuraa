// "One at a time for each device, again if asked meanwhile" (1000 R9), written once: a device's sync, its data, a space
// from its sealed packs, its sealed refs, a carrier's spaces let go of, a room's sessions met. Each was its own map and
// flag, and they differed just where bugs were (which link a later round used, whether a failure ended what was asked
// meanwhile: 1000 A16).

/**
 * Work kept to one run at a time for each key (a device, or what a device sent). Asked while one runs, it runs once
 * more after it, with the work last asked (the newest link, what was said last), however many times it was asked
 * meanwhile; whoever asked waits for that run too. A run that fails is said (`failed`), and what was asked meanwhile
 * still runs after it. Nothing runs once `stopped`.
 */
export class PerDevice<K = string> {
  private readonly runs = new Map<K, { again: (() => Promise<void>) | null; done: Promise<void> }>();

  constructor(private readonly o: { failed: (key: K, e: Error) => void; stopped?: () => boolean }) {}

  run(key: K, work: () => Promise<void>): Promise<void> {
    const now = this.runs.get(key);
    if (now) {
      now.again = work;
      return now.done;
    }
    const entry: { again: (() => Promise<void>) | null; done: Promise<void> } = { again: work, done: Promise.resolve() };
    // Kept before the first run starts: asked again from within it (before it first waits), it is asked meanwhile.
    this.runs.set(key, entry);
    entry.done = (async () => {
      await Promise.resolve();
      try {
        for (let next = entry.again; next && !this.o.stopped?.(); next = entry.again) {
          entry.again = null;
          try {
            await next();
          } catch (e) {
            this.o.failed(key, e instanceof Error ? e : new Error(String(e)));
          }
        }
      } finally {
        this.runs.delete(key);
      }
    })();
    return entry.done;
  }

  /** Whether a run for the key is under way. */
  running(key: K): boolean {
    return this.runs.has(key);
  }

  /** Whether it was asked again while its run is under way: run once more after it. */
  asked(key: K): boolean {
    return !!this.runs.get(key)?.again;
  }

  /** Every run under way, each to its end (with what was asked meanwhile): for a close to wait for. */
  all(): Promise<void>[] {
    return [...this.runs.values()].map((r) => r.done);
  }
}
