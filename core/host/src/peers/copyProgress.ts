// How far a first copy has come (0927): while a copy waits for its history (0846), the bytes of what its fetches bring
// of what there is, counted as they come, and when the last came. The sealed chains' fetch (sealedRefs.ts) says each
// blob it needs by its id and size, those already here as come, so a fetch broken off and taken up again goes on from
// where it was; the plain fetch of branches (transfer.ts) says its pack as it comes, by the pack's size. Each counted
// once by its id, however many devices it is fetched from at once.

/** What a copy has of what there is, in bytes, and for how long nothing has come (ms). */
export interface CopyCount {
  came: number;
  of: number;
  quiet: number;
}

export class CopyProgress {
  private readonly items = new Map<string, { size: number; got: number }>();
  private came = 0;
  private of = 0;
  /** When the last bytes came, or counting began (ms since 1970). */
  private last: number;

  constructor(private readonly now: () => number = Date.now) {
    this.last = now();
  }

  /**
   * Something to fetch, of `size` bytes, `got` of them here already. Said again, it keeps what has come of it unless
   * `anew` (a plain fetch's pack, asked again whole after one broke off: what came of the last is not kept).
   */
  expect(id: string, size: number, got = 0, anew = false): void {
    const was = this.items.get(id);
    if (was && !anew) {
      if (got > was.got) this.got(id, got);
      return;
    }
    if (was) {
      this.came -= was.got;
      this.of -= was.size;
    }
    // Quiet counted from when there was first something to fetch, not from before.
    if (!this.of) this.last = this.now();
    const kept = Math.max(0, Math.min(size, got));
    this.items.set(id, { size, got: kept });
    this.came += kept;
    this.of += size;
  }

  /** So many bytes of it here now (never fewer than before): counted, and the time noted. */
  got(id: string, bytes: number): void {
    const item = this.items.get(id);
    if (!item) return;
    const now = Math.min(item.size, Math.max(item.got, bytes));
    if (now === item.got) return;
    this.came += now - item.got;
    item.got = now;
    this.last = this.now();
  }

  /** All of it here. */
  done(id: string): void {
    const item = this.items.get(id);
    if (item) this.got(id, item.size);
  }

  /** Not to be fetched after all (a fetch that failed, whose pack was not kept): neither what there is nor what came. */
  drop(id: string): void {
    const item = this.items.get(id);
    if (!item) return;
    this.items.delete(id);
    this.came -= item.got;
    this.of -= item.size;
  }

  /** How far it is; null where nothing has been said to be fetched. */
  count(): CopyCount | null {
    if (!this.of) return null;
    return { came: this.came, of: this.of, quiet: Math.max(0, this.now() - this.last) };
  }

  /** Its history come: nothing more to count. */
  clear(): void {
    this.items.clear();
    this.came = 0;
    this.of = 0;
    this.last = this.now();
  }
}
