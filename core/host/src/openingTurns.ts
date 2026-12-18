// The hub's workspaces opened one at a time as it starts (0916), the one shown last first (0741): opened together they
// share the process's one thread, and on a phone each then took as long as all of them (about 3.6 s, from about 1 s
// alone), so none was ready before the last. In turn, each is ready about a second after the one before it.

/** The turns of the workspaces opening as the hub starts: each waits for its own before it opens. */
export interface OpeningTurns {
  /** Workspace `id`'s turn, to wait for before it opens; undefined where it has none (it opens at once). */
  turn(id: string): Promise<void> | undefined;
  /** Workspace `id`'s turn given now, whatever its place (a page has asked to show it). */
  now(id: string): void;
  /** Every turn given now (the hub closing: each stops where it begins). */
  all(): void;
}

/**
 * Turns for `ids`, in their order, the first's at once: each once the one before it has opened (or could not), told by
 * `opened`, or `capMs` after the one before it began, whichever is sooner, so that one slow to open (a cloud service's
 * folder) holds the rest up by `capMs` at most. One given its turn early (now) leaves the others' order as it was.
 */
export function openingTurns(ids: readonly string[], opened: (id: string) => Promise<void>, capMs: number): OpeningTurns {
  const turns = new Map<string, { turn: Promise<void>; go: () => void }>();
  let before: Promise<void> | null = null;
  for (const id of ids) {
    let go!: () => void;
    const given = new Promise<void>((r) => (go = r));
    const turn: Promise<void> = before ? Promise.race([before, given]) : Promise.resolve();
    turns.set(id, { turn, go });
    // The next one's turn: once this one has opened, or capMs after its own turn came.
    before = turn.then(() => Promise.race([
      opened(id).catch(() => undefined),
      new Promise<void>((r) => (setTimeout(r, capMs) as { unref?: () => void }).unref?.()),
    ]));
  }
  return {
    turn: (id) => turns.get(id)?.turn,
    now: (id) => turns.get(id)?.go(),
    all: () => {
      for (const t of turns.values()) t.go();
    },
  };
}
