// Who may change each pane's file (0066, App.vue's), its link to something outside the workspace (0191), and whether
// the workspace syncs with other devices: together, whether a pane's document is shown or edited (0136). Who may change
// each file and its link are asked of the host as queries (hostQueries.ts), one for each file shown.
import { computed, ref, watch, type Ref } from 'vue';
import type { ImportStanding } from './api.js';
import { useFileQueries } from './hostQueries.js';
import * as L from './layout.js';
import { useShellState } from './shellState.js';

/**
 * The window's shared state (0635) gives the rest: the host, whether the workspace is open, the panes, you, whether the
 * device saves its battery (0389: rules asked again less often), and the new documents with no file yet (0097), yours
 * to write in before the host has said.
 */
export interface PaneAccessContext {
  /** Goes up as the history moves: asked again. */
  historyKey: Readonly<Ref<number>>;
  /** How an import stands against the workspace it is from, and updating it (0415, step 2): where the page has a hub that may hold that workspace. */
  imports?: {
    standing(path: string): Promise<ImportStanding | null>;
    update(path: string): Promise<void>;
  };
  /** A document made in this page: this person's to write in before the host has said. */
  madeHere: (p: string) => boolean;
}

export function usePaneAccess(ctx: PaneAccessContext) {
  const state = useShellState();
  const { api, layout, ready } = state;
  const { pathOf } = state.panes;

  /**
   * The workspace syncs with other devices (so it has people, and who reads what:
   * 0066). Asked when a workspace opens, and after inviting people or closing Settings.
   */
  const sharedWithDevices = ref(false);
  /** Whether that has been answered for the open workspace (until then it may be shared, and have rules). */
  const sharedKnown = ref(false);
  /** Whether this person owns the open workspace (0110): their New private file is theirs alone, and says nothing (0687). */
  const youOwn = ref(false);
  /** Whether this person is an admin of the open workspace: a folder's readers are an admin's to say (0069), so New private folder theirs (1111). */
  const youAdmin = ref(false);
  /** Sealed (0073): each file read by its readers alone; `ownerReads`, the owner too, by the workspace's rule (step 5). */
  const sealed = ref<{ ownerReads: boolean } | null>(null);
  /** Private files sealed in a workspace not sealed (0938): kept from its servers, not from its owner. */
  const privateSealed = ref(false);
  async function checkShared() {
    const asked = api.value;
    try {
      const peers = await asked.peers();
      if (asked !== api.value) return;
      sharedWithDevices.value = peers.enabled;
      const people = peers.enabled ? peers.people : null;
      youOwn.value = !!people?.owner && people.owner === people.people.find((p) => p.you)?.id;
      youAdmin.value = !!people?.founded && people.admin;
      sealed.value = people?.sealed ?? null;
      privateSealed.value = !!people?.privateSealed?.on;
      sharedKnown.value = true;
    } catch {
      if (asked !== api.value) return;
      sharedWithDevices.value = false;
      youOwn.value = false;
      youAdmin.value = false;
      sealed.value = null;
      privateSealed.value = false;
      sharedKnown.value = true;
    }
  }

  /**
   * Who may change each pane's file, and its link outside the workspace: asked of the host for each file shown, as it is
   * shown, as the history moves, and every few seconds, as rules come from other devices too (hostQueries.ts). What is
   * known of one file is never another's (0136): the next document opened read-only, with the bar saying why, where the
   * one before it was, and one that may not be changed could be typed in until the answer came where the one before could.
   */
  const files = useFileQueries({
    api,
    paths: () => L.groupsShown(layout.value).map(pathOf).filter((p): p is string => !!p),
    savingBattery: state.savingBattery,
    ...(ctx.imports ? { standing: (p: string) => ctx.imports!.standing(p) } : {}),
  });
  watch(ctx.historyKey, () => files.load());
  /** Who may change the files shown, asked again (permissions saved). */
  const loadAllAccess = () => files.loadAccess();
  /** Each open document's link to something outside the workspace (0191): null where it has none. */
  const linkOf = (p: string | null | undefined) => (p ? files.linkOf(p) : null);
  /** Who may change a file shown (0066): undefined until the host has said (or failed to), null where it could not. */
  const accessOf = (p: string | null | undefined) => (p ? files.accessOf(p) : undefined);
  /** What the banner above a linked document asks: kept in step here instead, or unlinked; the link asked again after. */
  async function linkAct(p: string, what: 'take-over' | 'unlink' | 'update') {
    try {
      if (what === 'update') await ctx.imports?.update(p);
      else if (what === 'take-over') await api.value.takeOverOutside(p, state.person());
      else await api.value.unlinkOutside(p, state.person());
    } finally {
      await files.loadLink(p);
    }
  }
  /**
   * Whether a pane's document is shown, not edited (0066). Until the host has said who may change
   * it, it is not to be typed in (0136: edits that would not be kept), unless nothing could say
   * otherwise: a document just made here, or a workspace not shared, which has no rules.
   */
  function readOnlyIn(group: string): boolean {
    const p = pathOf(group);
    // Linked to what is kept in step from there only (0191: a notebook): the source's, not typed in here.
    if (p && linkOf(p)?.both === false) return true;
    const access = accessOf(p);
    if (access && p) return access.canWrite === false;
    if (!p || access !== undefined || state.drafts().has(p) || ctx.madeHere(p)) return false;
    return !(sharedKnown.value && !sharedWithDevices.value);
  }
  /** Whether the open document is shown, not edited. */
  const readOnly = computed(() => readOnlyIn(layout.value.active));

  // Whether it syncs with other devices: asked of each workspace as it opens.
  watch([api, ready], () => {
    sharedWithDevices.value = false;
    youOwn.value = false;
    youAdmin.value = false;
    sealed.value = null;
    privateSealed.value = false;
    sharedKnown.value = false;
    if (ready.value) void checkShared();
  }, { immediate: true });

  return { sharedWithDevices, sharedKnown, youOwn, youAdmin, sealed, privateSealed, checkShared, loadAllAccess, linkOf, accessOf, linkAct, readOnlyIn, readOnly };
}
