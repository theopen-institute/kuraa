// When your settings' list is looked at (1088): soon after something it says of a workspace here may have changed (its
// secret, its name, its servers, whether you are in it, this device's name), once for what comes together, as a device
// that connects says it in every workspace it shares with this one; and later where it could not be written, or not all
// of it told.

/** What comes within this is looked at once. */
export const TOGETHER_MS = 1000;
/** The soonest something changed has a list that could not be written tried again: it fails as it did, most likely. */
export const AFTER_FAILURE_MS = 60_000;

export class NotedSoon {
  private next: { timer: ReturnType<typeof setTimeout>; at: number } | undefined;
  private notBefore = 0;
  private closed = false;

  constructor(private readonly note: () => unknown) {}

  /** Something the list says may have changed. */
  changed(): void {
    this.within(Math.max(TOGETHER_MS, this.notBefore - Date.now()));
  }

  /** The list could not be written: tried again after `ms`, or sooner where something changes, a minute at the soonest. */
  failed(ms: number): void {
    this.notBefore = Date.now() + Math.min(ms, AFTER_FAILURE_MS);
    this.within(ms);
  }

  /** Looked at after `ms` at the latest. */
  within(ms: number): void {
    const at = Date.now() + ms;
    if (this.closed || (this.next && this.next.at <= at)) return;
    clearTimeout(this.next?.timer);
    const timer = setTimeout(() => {
      this.next = undefined;
      void this.note();
    }, ms);
    timer.unref?.();
    this.next = { timer, at };
  }

  /** The hub closes: never looked at again. */
  close(): void {
    this.closed = true;
    clearTimeout(this.next?.timer);
  }
}
