// The page's cache of what is asked of a host, the core's side of it (0363, 0497, 0524): one QueryClient for the whole
// page, which the core installs in its app and every component's part reads through `useForHost` (./query.ts), however
// many Vue apps they mount; which host the page shows, as the core says, so that each answer is kept under the host it
// is from; and a number for each host's api, for the keys. And the page's own (?), which feature-ui's HelpTip draws
// (1157). `@kuraa-writer/feature-ui/queries`: shared on the page (one
// copy, as TanStack Query is), but not published: the core's, not a component's (shared-modules.json, `published:
// false`).
import type { Component } from 'vue';
import { QueryClient } from '@tanstack/vue-query';

/**
 * A cache of answers as the page keeps them: not asked again on its own (a window focused, the network back) nor tried
 * again on an error (a part that polls asks again on its next round), each kept a minute once nothing shows it.
 */
export function makeQueryClient(): QueryClient {
  // Asked whatever the browser says of its network (0985): TanStack holds a question back while the browser is
  // offline, and a host on the device itself (an iPhone's, a computer's) answers all the same. In airplane mode the
  // light, the devices and each part's own answers stopped, and what waited on one (a new document, where rules
  // decide who may make it) never came.
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false, gcTime: 60_000, networkMode: 'always' },
      mutations: { networkMode: 'always' },
    },
  });
}

let client: QueryClient | null = null;

/** The page's one cache: the core installs it in its app (VueQueryPlugin), and every part reads it. Made when first asked. */
export function pageQueryClient(): QueryClient {
  return (client ??= makeQueryClient());
}

let shown: (() => object | null) | null = null;

/**
 * Say which host the page shows (the core: its api, as a function read each time, reactively): a part's answers are
 * kept under it, so one asked of a host no longer shown never lands on another's. Returns how to stop saying it.
 */
export function showHost(host: () => object | null): () => void {
  shown = host;
  return () => {
    if (shown === host) shown = null;
  };
}

/** The host the page shows now (null: none); undefined where the core has said none (a test's page). */
export function shownHost(): object | null | undefined {
  return shown ? shown() : undefined;
}

/**
 * A number for each host's api (or the hub's, or what else is asked), for keys: another workspace shown is another
 * api, so other answers.
 */
const ids = new WeakMap<object, number>();
let lastId = 0;
export function hostKey(api: object): number {
  let id = ids.get(api);
  if (id === undefined) ids.set(api, (id = ++lastId));
  return id;
}

/** The key under which the core keeps `what` of a host. */
export const hostQueryKey = (api: object, what: string) => ['host', hostKey(api), what] as const;

let help: Component | null = null;

/** Say how the page draws a (?) (the core: its HelpTip), before anything is drawn. */
export function drawHelp(component: Component): void {
  help = component;
}

/** How the page draws a (?); null where the core has said nothing (a test's page). */
export const drawnHelp = (): Component | null => help;
