// Sites the broker of sites (0871), in its part for the person: it reads the kinds of site its providers contribute
// (`sites.kinds`: Ghost, from site-ghost's person part, opened with that provider's own credential), and offers them as
// its service (`sites.connections`) to its own workspace part. What it holds, once for the person and every workspace:
// each kind's site opened once, let go as its credential changes (the provider's `onAccount`) and as the part closes;
// and who listens for a kind's credential changing.
import type { PersonContext } from '@kuraa-writer/host-kit';
import { SITE_KINDS, type SiteConnection, type SiteConnections, type SiteKind } from './contract.js';

/** The broker, for one person part: its service, and how to let every site go. */
export function siteBroker(ctx: PersonContext): SiteConnections & { close(): void } {
  const kinds = () => ctx.contributions(SITE_KINDS);
  const kindOf = (id: string): { from: string; value: SiteKind } | null => kinds().find((k) => k.value.id === id) ?? null;
  const open = new Map<string, Promise<SiteConnection | null>>();
  const accounts = new Map<string, () => void>();
  const listeners = new Map<string, Set<() => void>>();
  let closed = false;

  const forget = (id: string) => {
    const c = open.get(id);
    open.delete(id);
    void c?.then((x) => x?.close?.()).catch(() => undefined);
  };
  const tell = (id: string) => {
    for (const fn of [...(listeners.get(id) ?? [])]) {
      try {
        fn();
      } catch (e) {
        ctx.log(`${id}: what listened for its credential failed: ${(e as Error).message}`);
      }
    }
  };
  /** Each kind's credential listened to, as kinds come: a credential changed lets its site go, and says so. */
  const follow = () => {
    if (closed) return;
    const here = new Set(kinds().map((k) => k.value.id));
    for (const [id, stop] of [...accounts]) {
      if (here.has(id)) continue;
      stop();
      accounts.delete(id);
      forget(id);
    }
    for (const k of kinds()) {
      const id = k.value.id;
      if (accounts.has(id)) continue;
      const stop = k.value.onAccount(() => {
        forget(id);
        tell(id);
      });
      accounts.set(id, typeof stop === 'function' ? stop : () => undefined);
    }
  };
  const stopFollowing = ctx.onContributions(follow);
  follow();

  return {
    kinds: () => kinds().map((k) => ({ id: k.value.id, label: k.value.label, feature: k.from, collections: k.value.collections, siteFolder: k.value.siteFolder })),
    account: async (id) => (await kindOf(id)?.value.account()) ?? null,
    connection(id) {
      const have = open.get(id);
      if (have) return have;
      const kind = kindOf(id);
      if (!kind || closed) return Promise.resolve(null);
      const made = kind.value.open().then((c) => c ?? null, () => null);
      open.set(id, made);
      // None now (no credential): asked again next time.
      void made.then((c) => {
        if (!c && open.get(id) === made) open.delete(id);
      });
      return made;
    },
    onAccount(id, fn) {
      let set = listeners.get(id);
      if (!set) listeners.set(id, (set = new Set()));
      set.add(fn);
      return () => void set.delete(fn);
    },
    close() {
      closed = true;
      stopFollowing();
      for (const stop of accounts.values()) stop();
      accounts.clear();
      for (const id of [...open.keys()]) forget(id);
      listeners.clear();
    },
  };
}
