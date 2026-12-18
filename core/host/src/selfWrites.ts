// What Kuraa writes by itself, held to the same rules wherever it is written (0745). Each loop of the 0.29 releases
// (0731 to 0737: a policy base begun every few seconds; a thousand commits a minute in your settings) was a write made
// because of what a device worked out, which did not take away its own reason, so the next reading made it again: each
// mended where it was, each found only by chance. A write here is refused once more of its kind were made in the last
// hour than anything but such a loop makes, said once, and counted for Settings to show.
//
// Two places keep the counts: a workspace's records count themselves (their own `at`, so a restart counts them too:
// Identity.decide), and your settings' commits made by themselves are counted as they are made (youStore.ts).

/** How long a write is counted for (ms). */
export const WITHIN_MS = 60 * 60_000;

/**
 * At most so many of one kind in an hour, by one device, in one workspace. The busiest hours on the owner's devices
 * (2026-12-14) came to 15 policy changes, 8 links revoked and 5 made, and 4 or fewer of anything else; 0731's loop to
 * 900 bases, before the base went (0903). A checkpoint of the policy's order (0903) is written once for each batch of
 * changes that reach the owner's device: more than one a minute for an hour is a loop.
 */
export const MOST: Readonly<Record<string, number>> = { checkpoint: 60 };
export const MOST_OTHERWISE = 200;

export const mostOf = (kind: string): number => MOST[kind] ?? MOST_OTHERWISE;

/** A write refused as one of too many of its kind lately. */
export class HeldBack extends Error {
  constructor(readonly kind: string, readonly made: number) {
    super(`Kuraa made ${made} changes of this kind (${kind}) here in the last hour, more than it ever should, so it holds off in case something is wrong; try again later`);
    this.name = 'HeldBack';
  }
}

/** A kind held back lately: how many were made in the hour before, and when it was first held back. */
export interface Held {
  kind: string;
  made: number;
  since: number;
}

/**
 * The writes held back, by kind, and saying so once a kind is held back: forgotten an hour after the last one held.
 * One for each place writes are counted (an Identity, a settings store).
 */
export class HeldWrites {
  private readonly held = new Map<string, Held & { last: number }>();

  constructor(private readonly log: (message: string) => void, private readonly now: () => number = Date.now) {}

  /**
   * Refuse a write of `kind` where `made` of it were made in the last hour (counted by the caller), at the most or past
   * it: noted, said once, and thrown.
   */
  check(kind: string, made: number, where: string): void {
    const most = mostOf(kind);
    if (made < most) return;
    const now = this.now();
    const was = this.held.get(kind);
    if (!was || now - was.last > WITHIN_MS) {
      this.held.set(kind, { kind, made, since: now, last: now });
      this.log(`${where}: ${made} ${kind} written by this device in the last hour, ${most} the most: not written again by itself until fewer (0745)`);
    } else Object.assign(was, { made, last: now });
    throw new HeldBack(kind, made);
  }

  /** The kinds held back in the last hour. */
  list(): Held[] {
    const now = this.now();
    return [...this.held.values()].filter((h) => now - h.last <= WITHIN_MS).map(({ kind, made, since }) => ({ kind, made, since }));
  }
}

/** Writes counted as they are made, where nothing on record counts them (your settings' commits). */
export class WriteCounter {
  private readonly times = new Map<string, number[]>();

  constructor(private readonly held: HeldWrites, private readonly where: string, private readonly now: () => number = Date.now) {}

  /** Count a write of `kind` about to be made; refused (HeldBack) where too many were made lately. */
  count(kind: string): void {
    const now = this.now();
    const list = (this.times.get(kind) ?? []).filter((t) => now - t <= WITHIN_MS);
    this.times.set(kind, list);
    this.held.check(kind, list.length, this.where);
    list.push(now);
  }
}
