// A hub's workspaces opened in turn as it starts (0726), not all at once: they share the host's thread and libgit2's,
// so five opening together each took as long as all five (an iPhone's: 1.7 s each, all ending together), and the one
// on screen waited for the others. Now each starts once the one before it has opened, or a while after that one began,
// whichever is sooner, so one slow to open (its devices out of reach, its folder kept by a cloud service: 0103) holds
// the others up no longer than that; and one asked for (the page opening it) starts at once, whatever its place.

/** How long a workspace's turn waits for the one before it to open, at most. */
export const OPEN_GAP_MS = 500;

export interface Turns {
  /** Its turn now, where it is still waiting for it: something asked for it. */
  now(id: string): void;
  /** Every turn now: the hub is closing, and lets each finish opening. */
  all(): void;
}

/**
 * Open each of `items` in turn with `open`, called at once for each with the turn it waits for before it begins: the
 * first's at once, each next once the one before has opened (or could not), or `gapMs` after its turn came.
 */
export function openInTurn<T extends { id: string }>(items: readonly T[], open: (item: T, turn: Promise<void>) => Promise<unknown>, gapMs = OPEN_GAP_MS): Turns {
  const waiting = new Map<string, () => void>();
  let before: Promise<unknown> = Promise.resolve();
  for (const item of items) {
    let go!: () => void;
    const turn = new Promise<void>((r) => (go = r));
    waiting.set(item.id, () => {
      waiting.delete(item.id);
      go();
    });
    void before.then(() => waiting.get(item.id)?.());
    const opened = open(item, turn).catch(() => undefined);
    before = Promise.race([opened, turn.then(() => new Promise<void>((r) => setTimeout(r, gapMs)))]);
  }
  return {
    now: (id) => waiting.get(id)?.(),
    all: () => {
      for (const go of [...waiting.values()]) go();
    },
  };
}
