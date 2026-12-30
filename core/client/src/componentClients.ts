// Components' page parts the host serves (0196 step 6; 0403, 0434 §2, §4, 0475), out of featureHost.ts: each listed by
// the open workspace's host loaded once for this page, as a page part, a format or a block renderer, where this page
// serves the points its manifest requires; one that did not load asked for again, a little later each time (0189). With
// the shell's own, they are the page parts featureHost runs.
// Browser specs: component-client.spec.ts, block-renderers.spec.ts, component-format.spec.ts
import { shallowRef, watch, type Ref } from 'vue';
import { isBlockRenderer, isFormat, type Format } from '@kuraa-writer/format-kit';
import { isPage, type Page } from '@kuraa-writer/page-kit';
import { servicesByName } from '@kuraa-writer/feature-kit';
import { addBlockRenderer } from './blockDrawings.js';
import { markReplacing } from './formats.js';
import { FEATURES } from '@kuraa-writer/core-routes';
import type { HostApi } from './api.js';
import { onOtherwise } from './lastAnswers.js';
import { pageFeatures, type RunningFeature } from './features.js';
import { PAGE_SERVED, pageAsServed, unservedOnPage } from './pointsServed.js';

/** Where the page parts come from, and where the formats they bring go. */
export interface ComponentClientsOptions {
  /** The page parts the shell passed (definePage), by their features' ids. */
  clients: () => Record<string, Page>;
  /** Formats from components' client modules (0196, step 7), added as they are loaded. */
  formats?: Ref<Format[]>;
  /** The open workspace's host, and whether it is ready to be asked. */
  api: Readonly<Ref<HostApi>>;
  ready: Readonly<Ref<boolean>>;
}

export function useComponentClients(o: ComponentClientsOptions) {
  const { api, ready } = o;
  /**
   * Components' page parts the host serves (0196, step 6), loaded once each for this page: a module of this page's
   * origin (the only scripts its policy lets run), its default export a page part (definePage) or a list of them, which
   * import what the page shares (its import map). The app's own, built into the page, come first where both have an id.
   */
  const loaded = shallowRef<Record<string, Page>>({});
  /**
   * Those of a newer version of one of the app's own components (0944 §4: a component of Kuraa's own id, which the host
   * lists only where it runs a version from the catalogue in place of the one carried): in place of the app's.
   */
  const loadedOwn = shallowRef<Record<string, Page>>({});
  /** The page modules loaded, or being loaded now: one that failed to load is taken off, to be tried again. */
  const tried = new Set<string>();
  /** Asking again for the page parts after the host did not list them or one did not load: as `load`'s (0189). */
  let clientsRetryMs = 0;
  let clientsRetry: ReturnType<typeof setTimeout> | undefined;
  // Each page part run as a record of 5.0's shape (0417 §3: its contributions, services and styles while it runs).
  const asFeature = pageFeatures();
  const clients = (): Record<string, RunningFeature> => Object.fromEntries(Object.entries({ ...loaded.value, ...o.clients(), ...loadedOwn.value }).map(([id, page]) => [id, asFeature(page)]));
  async function loadClients(at: HostApi): Promise<void> {
    clearTimeout(clientsRetry);
    let list: { id: string; url: string; requires?: { [point: string]: string }; uses?: { [point: string]: string }; features?: string[] }[];
    /** A part not loaded this time that may load another: asked again a little later each time, as `load` is. */
    let failed = false;
    try {
      list = await at.componentClients();
    } catch {
      failed = true;
      list = [];
    }
    const add: Record<string, Page> = {};
    const addOwn: Record<string, Page> = {};
    const formats: Format[] = [];
    for (const { id, url, requires, uses, features } of list) {
      const href = new URL(url, at.baseUrl).href;
      if (tried.has(href)) continue;
      tried.add(href);
      // The core's points its manifest requires that this page does not serve, newest or an older major (0403: a page
      // may be another version than its host, the app's showing a server's; 0434 §2): its module not used, saying which.
      const unserved = unservedOnPage(requires);
      if (unserved.length) {
        console.warn(`[kuraa] the component ${id}'s page part was written for ${unserved.map(([p, v]) => `${p} ${v}`).join(', ')}; this page offers ${unserved.map(([p]) => `${p} ${PAGE_SERVED.offered[p] ?? `${PAGE_SERVED.served[p]?.join(', ')} alone`}`).join(', ')}: not used`);
        continue;
      }
      if (new URL(href).origin !== location.origin) {
        console.warn(`[kuraa] the component ${id}'s page part is not loaded: it is from another host than this page`);
        continue;
      }
      try {
        const mod = (await import(/* @vite-ignore */ href)) as { default?: unknown };
        const given = mod.default ?? mod;
        // Kuraa's own id (no dot; one from elsewhere has its publisher's): a newer version, from the catalogue, of one built in.
        const own = !id.includes('.');
        // The features its manifest brings (1000 K3), as the host holds a host module to them: a host that does not say,
        // its manifest's id alone.
        const brought = features ?? [id];
        for (const f of Array.isArray(given) ? given : [given]) {
          if (isPage(f) && requires && !requires['kuraa.page']) {
            // Its manifest says its page part brings block renderers alone (0475): a page part it gives is not used.
            console.warn(`[kuraa] the component ${id}'s page module gives a page part (definePage), but its manifest does not require "kuraa.page": not used`);
          } else if (isPage(f) && !brought.includes(f.id)) {
            // A page part under another id than its manifest brings: not run as that feature, with its `may` and settings.
            console.error(`[kuraa] the component ${id}'s page module gives a page part for ${f.id}, which its manifest does not bring (${brought.join(', ') || 'no features'}): not used`);
          } else if (isPage(f)) {
            // A feature's page part (0417 §3: definePage).
            // In the majors its manifest names (0434 §4): through the translations where one is older than the newest.
            (own ? addOwn : add)[f.id] = pageAsServed(f, { requires, uses });
          } else if (isBlockRenderer(f)) {
            // A block renderer (0196, step 12): drawn in the editor from now on, where its version is one this page serves.
            addBlockRenderer(f, id, { replaces: own });
          } else if (isFormat(f) && own) {
            // The app's own format, newer: in place of the one built in, its services as the app's own are.
            markReplacing(f);
            formats.push(f);
          } else if (isFormat(f)) {
            // A format's page half (its type, and its editor or view); the services it offers other formats only those
            // under its component's id (0426 step 6), as a feature's.
            const services = f.services ? Object.fromEntries(Object.entries(servicesByName(f.services) ?? {}).filter(([name]) => name.startsWith(`${id}.`))) : undefined;
            formats.push(services ? { ...f, services } : f);
          } else console.warn(`[kuraa] the component ${id}'s page module gives something that is neither a page part (definePage), a format (defineFormat) nor a block renderer (defineBlockRenderer)`);
        }
      } catch (e) {
        // Not loaded (the host restarting, the network gone a moment): not taken as tried, so asked for again.
        tried.delete(href);
        failed = true;
        console.warn(`[kuraa] the component ${id}'s page module could not be loaded`, e);
      }
    }
    if (Object.keys(add).length) loaded.value = { ...loaded.value, ...add };
    if (Object.keys(addOwn).length) loadedOwn.value = { ...loadedOwn.value, ...addOwn };
    if (formats.length && o.formats) o.formats.value = [...o.formats.value, ...formats];
    if (at !== api.value || !ready.value) return;
    if (!failed) {
      clientsRetryMs = 0;
      return;
    }
    clientsRetryMs = Math.min(clientsRetryMs ? clientsRetryMs * 2 : 1000, 30_000);
    clearTimeout(clientsRetry);
    clientsRetry = setTimeout(() => {
      if (at === api.value && ready.value) void loadClients(at);
    }, clientsRetryMs);
  }
  watch([api, ready], () => {
    clearTimeout(clientsRetry);
    clientsRetryMs = 0;
    if (ready.value) void loadClients(api.value);
  }, { immediate: true });
  // Begun from the list as the page last had it (1100), and the host's is another, or did not come: asked again.
  const stopOtherwise = onOtherwise((at) => {
    if (at === `${api.value.baseUrl}${FEATURES.clients.path}` && ready.value) void loadClients(api.value);
  });
  /** No more asking again (the page closed). */
  function stop() {
    stopOtherwise();
    clearTimeout(clientsRetry);
  }
  return { clients, stop };
}
