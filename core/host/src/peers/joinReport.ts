// A join report (0921, 0996): each way a joining device tried to reach a device of the workspace, when, and how each
// ended, with what the devices it reached said, written in the log as one block when the join fails or gets in only by
// a way it fell back on, and kept for a report of what went wrong (0936). A failure in the field then says which
// scenario of the network sim it is, or which to add.

/** The ways a join tries: through the DHT (directly, or by a relay it has at hand), the local network, a server's TCP address. */
export type JoinWay = 'DHT' | 'local network' | 'TCP';

interface Entry {
  at: number;
  said: string;
  /** A try (not a thing seen). */
  isTry: boolean;
  /** A try's end: connected, or why not. None: still trying as the join ended. */
  end?: { at: number; ok: boolean; said: string };
}

/** Entries kept at the most: a join that fails dials for two minutes. Past them, how many more is said. */
const MOST = 80;

export class JoinReport {
  private readonly started: number;
  private readonly entries: Entry[] = [];
  private more = 0;
  /** The way the device that let this one in was connected (its link's), once one has. */
  private letInWay: string | null = null;

  constructor(private readonly now: () => number = Date.now) {
    this.started = now();
  }

  /** A try begun, by `way`, to reach `to`: what ends it, connected (`ok`) or why not, said once. */
  tried(way: JoinWay, to: string): (ok: boolean, said: string) => void {
    const e: Entry = { at: this.now(), said: `${way} to ${to}`, isTry: true };
    this.push(e);
    return (ok, said) => {
      e.end ??= { at: this.now(), ok, said };
    };
  }

  /** What happened besides: a device connected, turned this one away, or let it in. */
  saw(said: string): void {
    this.push({ at: this.now(), said, isTry: false });
  }

  /** Let in by a device connected so (its link's way: `11.0.0.20:5872, TCP`). */
  letIn(by: string, way: string): void {
    this.letInWay = way;
    this.saw(`let in by ${by}${way ? ` (${way})` : ''}`);
  }

  /**
   * Whether the join fell back on another way before it got in: a try failed first, or it got in over TCP (a server's
   * address, for a network where the DHT is not reached). A join in by the first way it tried says nothing.
   */
  fellBack(): boolean {
    return this.entries.some((e) => e.end && !e.end.ok) || /\bTCP$/.test(this.letInWay ?? '');
  }

  /**
   * The report: a first line saying how the join ended and after how long, then each try (when it began, by what way, to
   * what, and how it ended, or that it was still trying) and each thing seen, in order; then `after` (how this computer
   * stands on the network).
   */
  lines(outcome: string, after: readonly string[] = []): string[] {
    const s = (t: number) => `${((t - this.started) / 1000).toFixed(1)} s`;
    const end = this.now();
    return [
      `join report: ${outcome}, after ${s(end)}`,
      ...this.entries.map((e) => `  ${s(e.at).padStart(7)}  ${e.said}${!e.isTry ? '' : e.end ? `: ${e.end.ok ? 'connected' : 'failed'} at ${s(e.end.at)}${e.end.said ? `, ${e.end.said}` : ''}` : ': still trying'}`),
      ...(this.more ? [`  and ${this.more} more`] : []),
      ...after.map((l) => `  ${l}`),
    ];
  }

  private push(e: Entry): void {
    if (this.entries.length < MOST) this.entries.push(e);
    else this.more++;
  }
}

/** Failed joins' reports kept, for a report of what went wrong (0936): the last few, in this process. */
const failed: string[] = [];
const FAILED_KEPT = 5;

/** A failed join's report, kept for the next report of what went wrong. */
export function keepFailedJoin(report: string): void {
  failed.push(report);
  if (failed.length > FAILED_KEPT) failed.splice(0, failed.length - FAILED_KEPT);
}

/** The failed joins' reports kept, oldest first. */
export function failedJoins(): string[] {
  return [...failed];
}
