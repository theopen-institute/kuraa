// The hub's workspaces as it starts (0741, 0917): the one shown last first, the others together once it has opened and
// a page's first screen is answered (0986), and one a page asks to show at once, whatever it waited for. Opened one at a time, the others were each ready later, not
// sooner (0917's measure: the host's one thread is as busy in the first seconds whatever their order).

/** The turns of the workspaces opening as the hub starts: each waits for its own before it opens. */
export interface OpeningTurns {
  /** Workspace `id`'s turn, to wait for before it opens; undefined where it has none (it opens at once). */
  turn(id: string): Promise<void> | undefined;
  /** Workspace `id`'s turn given now (a page has asked to show it). */
  now(id: string): void;
  /** Every turn given now (the hub closing: each stops where it begins). */
  all(): void;
}

/**
 * Turns for `ids`, the first's at once, the others' together once the first has opened (or could not), told by
 * `opened`, or `capMs` after it began, whichever is sooner, so that one slow to open (a cloud service's folder) holds
 * the others up by `capMs` at most; and then once `then` is done, where given (a page's first screen answered, 0986).
 * Each sooner where it is given its turn (now).
 */
export function openingTurns(ids: readonly string[], opened: (id: string) => Promise<void>, capMs: number, then?: () => Promise<void>): OpeningTurns {
  const [first, ...rest] = ids;
  // Asked once its opening has begun: after the turns are made, as the hub begins each.
  const firstOpen = first === undefined ? Promise.resolve() : Promise.race([
    Promise.resolve().then(() => opened(first)).catch(() => undefined),
    new Promise<void>((r) => (setTimeout(r, capMs) as { unref?: () => void }).unref?.()),
  ]);
  const othersGo = then ? firstOpen.then(() => then().catch(() => undefined)) : firstOpen;
  const turns = new Map<string, { turn: Promise<void>; go: () => void }>();
  for (const id of rest) {
    let go!: () => void;
    const given = new Promise<void>((r) => (go = r));
    turns.set(id, { turn: Promise.race([othersGo, given]), go });
  }
  return {
    turn: (id) => turns.get(id)?.turn,
    now: (id) => turns.get(id)?.go(),
    all: () => {
      for (const t of turns.values()) t.go();
    },
  };
}
