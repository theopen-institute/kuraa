// A workspace part's lifecycle hooks (features.ts: `ctx.on`, `ctx.onSettings`): its only users are the host's features,
// so it is the host's, out of the kernel (0249, 0630). Told after the fact alone: a feature's handlers cannot refuse or
// hold up what happened (host-kit's `on`), so no handler is asked before (its veto half, which nothing asked, gone: 1000 S7).

export type HookEvent =
  | 'open' | 'change' | 'save' | 'commit' | 'pull' | 'merge' | 'rename' | 'delete' | 'settings' | 'disk';

export interface HookHandler<P> {
  order?: number;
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

  async after<P>(event: HookEvent, payload: P): Promise<void> {
    for (const h of this.handlers.get(event) ?? []) await h.after?.(payload);
  }
}
