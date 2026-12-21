// A page's first screen, answered before the start's other work (0986): the other workspaces opening and starting to
// sync, and each workspace's look for what changed outside the app while it was not running. On a phone the host has
// one thread, and that work, all at once beside the first screen, took 1–2.4 s from each of its requests, up to 7 s.

/** Whether a page's first screen is answered, and the work held back until it is. */
export interface FirstScreen {
  /** A page has asked for its workspace (its file list): one is on its way to a first screen. */
  pageSeen(): void;
  /** A page has said its start went (0981): its first screen drawn and all it asked answered. */
  answered(): void;
  /**
   * Done once a page's first screen is answered: or, from the first time this is asked, `capMs` on where a page has
   * been seen, `graceMs` where none has (a phone's app woken by the system, a hub with no page). A page seen in the
   * grace has its `capMs` from then.
   */
  waited(): Promise<void>;
  /** `work` once the first screen is answered (waited), one at a time with the others given here, in their order. */
  after(work: () => Promise<void>): void;
  /** Everything held back let go now (the hub closing). */
  release(): void;
}

export function firstScreen(o: { graceMs: number; capMs: number }): FirstScreen {
  let released = false;
  let release!: () => void;
  const over = new Promise<void>((r) => (release = () => {
    released = true;
    if (timer) clearTimeout(timer);
    timer = null;
    r();
  }));
  let seen = false;
  let waiting = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const until = (ms: number) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(release, ms);
    (timer as { unref?: () => void }).unref?.();
  };
  // One at a time: each workspace's queue held by its own alone, not all of them by all at once.
  let lane: Promise<void> = over;
  const waited = (): Promise<void> => {
    if (!waiting && !released) {
      waiting = true;
      until(seen ? o.capMs : o.graceMs);
    }
    return over;
  };
  return {
    pageSeen: () => {
      if (seen) return;
      seen = true;
      if (waiting && !released) until(o.capMs);
    },
    answered: () => release(),
    waited,
    after: (work) => {
      void waited();
      lane = lane.then(() => work().catch(() => undefined));
    },
    release: () => release(),
  };
}
