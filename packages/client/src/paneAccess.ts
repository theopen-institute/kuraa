// Who may change each pane's file (0066, App.vue's), its link to something outside the workspace (0191), and whether
// the workspace syncs with other devices: together, whether a pane's document is shown or edited (0136).
import { computed, onBeforeUnmount, ref, shallowRef, watch, type Ref } from 'vue';
import type { FileAccess, HostApi, ImportStanding, OutsideLinkView } from './api.js';
import * as L from './layout.js';

/** A pane's own, as far as who may change its file goes. */
export interface AccessPane {
  /** Who may change the file shown (0066), and which file that was said of; null until known. */
  access: FileAccess | null;
  accessKnown: boolean;
  accessOf: string | null;
  accessAsked: number;
}

export interface PaneAccessContext {
  api: Readonly<Ref<HostApi>>;
  /** The device saves its battery (0389): rules asked again less often. */
  savingBattery: () => boolean;
  /** Whether the workspace is open. */
  ready: Readonly<Ref<boolean>>;
  layout: Readonly<Ref<L.Layout>>;
  paneOf: (group: string) => AccessPane;
  /** What `paneOf` gives for a group that has no pane (any more): nothing is asked for it. */
  noPane: AccessPane;
  pathOf: (group: string) => string | null;
  /** Goes up as the history moves: asked again. */
  historyKey: Readonly<Ref<number>>;
  person: () => { name: string; email: string };
  /** How an import stands against the workspace it is from, and updating it (0415, step 2): where the page has a hub that may hold that workspace. */
  imports?: {
    standing(path: string): Promise<ImportStanding | null>;
    update(path: string): Promise<void>;
  };
  /** A new document with no file yet (0097), and one made in this page: this person's to write in before the host has said. */
  isDraft: (p: string) => boolean;
  madeHere: (p: string) => boolean;
}

export function usePaneAccess(ctx: PaneAccessContext) {
  const { api, layout, pathOf } = ctx;

  /**
   * The workspace syncs with other devices (so it has people, and who reads what:
   * 0066). Asked when a workspace opens, and after inviting people or closing Settings.
   */
  const sharedWithDevices = ref(false);
  /** Whether that has been answered for the open workspace (until then it may be shared, and have rules). */
  const sharedKnown = ref(false);
  /** Whether this person owns the open workspace (0110): their New private file is theirs alone, and says nothing (0687). */
  const youOwn = ref(false);
  /** Sealed (0073): each file read by its readers alone; `ownerReads`, the owner too, by the workspace's rule (step 5). */
  const sealed = ref<{ ownerReads: boolean } | null>(null);
  async function checkShared() {
    const asked = api.value;
    try {
      const peers = await asked.peers();
      if (asked !== api.value) return;
      sharedWithDevices.value = peers.enabled;
      const people = peers.enabled ? peers.people : null;
      youOwn.value = !!people?.owner && people.owner === people.people.find((p) => p.you)?.id;
      sealed.value = people?.sealed ?? null;
      sharedKnown.value = true;
    } catch {
      if (asked !== api.value) return;
      sharedWithDevices.value = false;
      youOwn.value = false;
      sealed.value = null;
      sharedKnown.value = true;
    }
  }

  /**
   * Ask again who may change a pane's file. The last asked wins, for the file still shown there. What was
   * known of another file is let go of at once (0136): the next document opened read-only, with
   * the bar saying why, where the one before it was, and one that may not be changed could be
   * typed in until the answer came where the one before could.
   */
  async function loadAccess(group: string) {
    const pane = ctx.paneOf(group);
    if (pane === ctx.noPane) return;
    const n = ++pane.accessAsked;
    const p = pathOf(group);
    const asked = api.value;
    const of = p ? `${asked.baseUrl}|${p}` : null;
    if (pane.accessOf !== of) {
      pane.accessOf = of;
      pane.access = null;
      pane.accessKnown = false;
    }
    if (!p) return;
    const still = () => n === pane.accessAsked && pathOf(group) === p && asked === api.value;
    try {
      const a = await asked.access(p);
      if (!still()) return;
      pane.access = a;
      pane.accessKnown = true;
    } catch {
      // Not answered (offline, say): what was known of this file stands, and one nothing is known of
      // may be typed in. The host keeps only what this person may change, whatever is offered here.
      if (still()) pane.accessKnown = true;
    }
  }
  const loadAllAccess = () => Object.keys(layout.value.groups).forEach((g) => void loadAccess(g));
  /** Each open document's link to something outside the workspace (0191), by host and path: null where it has none; replaced whole as one changes. */
  const outsideLinks = shallowRef(new Map<string, OutsideLinkView | null>());
  const linkKey = (p: string) => `${api.value.baseUrl}|${p}`;
  async function loadOutsideLink(p: string) {
    const asked = api.value;
    try {
      let l = await asked.outsideLink(p);
      // An import (0415, step 2): how it stands against its source, where the hub holds that.
      if (l?.state === 'pinned' && ctx.imports) l = { ...l, standing: await ctx.imports.standing(p).catch(() => null) };
      if (asked !== api.value) return;
      const was = outsideLinks.value.get(linkKey(p));
      if (JSON.stringify(was ?? null) !== JSON.stringify(l)) outsideLinks.value = new Map(outsideLinks.value).set(linkKey(p), l);
    } catch {
      // Not answered (offline, or a host from before 0191): what was known stands.
    }
  }
  const loadAllLinks = () => {
    for (const g of Object.keys(layout.value.groups)) {
      const p = pathOf(g);
      if (p) void loadOutsideLink(p);
    }
  };
  const linkOf = (p: string | null | undefined) => (p ? outsideLinks.value.get(linkKey(p)) ?? null : null);
  /** What the banner above a linked document asks: kept in step here instead, or unlinked; the link asked again after. */
  async function linkAct(p: string, what: 'take-over' | 'unlink' | 'update') {
    try {
      if (what === 'update') await ctx.imports?.update(p);
      else if (what === 'take-over') await api.value.takeOverOutside(p, ctx.person());
      else await api.value.unlinkOutside(p, ctx.person());
    } finally {
      await loadOutsideLink(p);
    }
  }
  /**
   * Whether a pane's document is shown, not edited (0066). Until the host has said who may change
   * it, it is not to be typed in (0136: edits that would not be kept), unless nothing could say
   * otherwise: a document just made here, or a workspace not shared, which has no rules.
   */
  function readOnlyIn(group: string): boolean {
    const pane = ctx.paneOf(group);
    const p = pathOf(group);
    // Linked to what is kept in step from there only (0191: a notebook): the source's, not typed in here.
    if (p && linkOf(p)?.both === false) return true;
    if (pane.access && p && pane.accessOf === `${api.value.baseUrl}|${p}`) return pane.access.canWrite === false;
    if (!p || pane.accessKnown || ctx.isDraft(p) || ctx.madeHere(p)) return false;
    return !(sharedKnown.value && !sharedWithDevices.value);
  }
  /** Whether the open document is shown, not edited. */
  const readOnly = computed(() => readOnlyIn(layout.value.active));
  // Asked as each pane's file changes, and as the history moves.
  watch(() => L.groupsShown(layout.value).map((g) => `${g}:${pathOf(g) ?? ''}`).join('\n'), (now, was) => {
    const before = new Set((was ?? '').split('\n'));
    for (const line of now.split('\n')) {
      if (before.has(line)) continue;
      void loadAccess(line.slice(0, line.indexOf(':')));
      const p = line.slice(line.indexOf(':') + 1);
      if (p) void loadOutsideLink(p);
    }
  }, { immediate: true });
  watch([ctx.historyKey, api], () => {
    loadAllAccess();
    loadAllLinks();
  });
  // Rules come from other devices too: asked again now and then, a minute apart while the device saves its battery (0389).
  let accessTimer: ReturnType<typeof setTimeout> | undefined;
  const askAgain = () => {
    accessTimer = setTimeout(() => {
      loadAllAccess();
      loadAllLinks();
      askAgain();
    }, ctx.savingBattery() ? 60_000 : 10_000);
  };
  askAgain();
  onBeforeUnmount(() => clearTimeout(accessTimer));

  // Whether it syncs with other devices: asked of each workspace as it opens.
  watch([api, ctx.ready], () => {
    sharedWithDevices.value = false;
    youOwn.value = false;
    sealed.value = null;
    sharedKnown.value = false;
    if (ctx.ready.value) void checkShared();
  }, { immediate: true });

  return { sharedWithDevices, sharedKnown, youOwn, sealed, checkShared, loadAllAccess, linkOf, linkAct, readOnlyIn, readOnly };
}
