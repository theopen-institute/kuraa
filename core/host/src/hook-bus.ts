// A workspace part's lifecycle hooks (features.ts: `ctx.on`, `ctx.onSettings`): its only users are the host's features,
// so it is the host's, out of the kernel (0249, 0630).

export type HookEvent =
  | 'open' | 'change' | 'save' | 'commit' | 'pull' | 'merge' | 'rename' | 'delete' | 'settings' | 'disk';

export interface HookHandler<P> {
  order?: number;
  /** Before-hooks may return a modified payload, or `false` to veto. */
  before?: (payload: P) => P | false | void | Promise<P | false | void>;
  after?: (payload: P) => void | Promise<void>;
}

export class HookBus {
  private readonly handlers = new Map<HookEvent, HookHandler<unknown>[]>();

  on<P>(event: HookEvent, handler: HookHandler<P>): () => void {
    const list = this.handlers.get(event) ?? [];
    list.push(handler as HookHandler<unknown>);
    list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    this.handlers.set(event, list);
    return () => {
      const l = this.handlers.get(event);
      if (l) this.handlers.set(event, l.filter((h) => h !== handler));
    };
  }

  /** Runs before-hooks in order. Returns the final payload, or null if vetoed. */
  async before<P>(event: HookEvent, payload: P): Promise<P | null> {
    let current = payload;
    for (const h of this.handlers.get(event) ?? []) {
      if (!h.before) continue;
      const result = await h.before(current);
      if (result === false) return null;
      if (result !== undefined) current = result as P;
    }
    return current;
  }

  async after<P>(event: HookEvent, payload: P): Promise<void> {
    for (const h of this.handlers.get(event) ?? []) await h.after?.(payload);
  }
}
