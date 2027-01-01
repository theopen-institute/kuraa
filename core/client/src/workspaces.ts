// Which host the client talks to and which of its workspaces is open.
//
// Every host is a hub (see the host's hub.ts): its workspaces at <hub>/w/<id>,
// with a list of them, and whether people may add more. A host that answers
// as a host of its own (one started by itself) is shown the
// same way, as a list of one that nothing is added to, so the app looks the same
// whatever it talks to.
//
// The APIs are made again only when the address, the token or the open
// workspace changes. Everything downstream (the tree, the open file's room, the
// history) reloads when they do, so changing your name or colour, or the hub's
// list being read again, must not make new ones.
import { keptAs } from './keptAs.js';
import { computed, markRaw, onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue';
import { isLast, onOtherwise } from './lastAnswers.js';
import { HostApi, HubApi, type HubWorkspace } from './api.js';
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import type { Settings } from './settings.js';
import { S } from './strings.js';
import { workspaceScopes } from './workspaceScope.js';

/** The id of the one workspace of an address that is a single workspace’s host, not a hub. */
const DIRECT = '';
/** How often the list is read again while a workspace is still opening, or one is being copied here. */
const OPENING_POLL_MS = 1000;
/** How often while a copy waits for its history (0846): to say why it waits, and that it has come, without a reload. */
const AWAITING_POLL_MS = 3000;
/** How often the list is read again while a join cut short is being gone on with (1040). */
const JOINING_POLL_MS = 15_000;
/** How long after a workspace is answered gone the list is read again: once for the burst of answers saying so. */
const GONE_WAIT_MS = 300;

export function useWorkspaces(options: {
  settings: Ref<Settings>;
  /** Whether to ask the address now (not while the settings are being edited). */
  active: () => boolean;
  /** The workspace the shell would open first, if it says. */
  preferred: () => string | undefined;
  /** Whether the workspace chosen is kept as the one to open next time: not by a window of its own (1016). */
  remember?: boolean;
  /** A problem reaching the address; null once it answers. */
  onError: (message: string | null) => void;
  /** A note for the person (the app's toast). */
  say?: (text: string) => void;
}) {
  const { settings, active, preferred, onError } = options;
  const hostUrl = computed(() => settings.value.hostUrl);
  const token = computed(() => settings.value.token);
  const hubApi = computed(() => markRaw(new HubApi(hostUrl.value, token.value)));
  /** The host's workspaces; null before the address has answered. */
  const workspaces = shallowRef<HubWorkspace[] | null>(null);
  /** People may add workspaces (and take them off the list). */
  const canAdd = ref(false);
  /** People may invite others to its workspaces. */
  const canInvite = ref(false);
  /** Any folder on the host's computer may be opened (its owner, decision 0047). */
  const canOpenFolder = ref(false);
  /** Preferences may be changed here. */
  const canChangeSettings = ref(false);
  /** Why the owner's features are not available here, if they are not. */
  const ownerOff = ref<string | null>(null);
  /** The address is a single workspace’s host, not a hub. */
  const direct = ref(false);
  /** The address has answered. */
  const known = ref(false);
  const chosen = ref<string | null>(null);
  const chosenKey = () => `kuraa:workspace:${keptAs(hostUrl.value)}`;
  /** Where new workspaces go on the host (and one is moved to out of a cloud service's folder), where it says. */
  const folder = ref<string | null>(null);
  /** A newer Kuraa wrote this device's data, or a workspace's (0644): said in place of the list, this one to be updated. */
  const newer = ref(false);
  /** The host's device has a Trash for what it puts away (0545); else (a phone) it keeps it 30 days. */
  const hasTrash = ref(true);
  /** Joins by a link cut short and gone on with (1040): shown in the workspaces' menu until joined or given up. */
  const joining = ref<{ from?: string; waits: string }[]>([]);
  /** A join given up is said once: which have been, kept with the page's. */
  const SAID_KEY = 'kuraa:joins-given-up-said';
  function sayGivenUp(gaveUp: { id: string; from?: string; why: string; added?: true }[]) {
    if (!gaveUp.length) return;
    const store = browserStorage().local;
    const said = new Set((store.get(SAID_KEY) ?? '').split(' ').filter(Boolean));
    const fresh = gaveUp.filter((g) => !said.has(g.id));
    if (!fresh.length) return;
    for (const g of fresh) options.say?.(g.added ? S.workspaceSwitcher.notAdded(g.why) : S.workspaceSwitcher.gaveUpJoining(g.from, g.why));
    store.set(SAID_KEY, [...said, ...fresh.map((g) => g.id)].slice(-20).join(' '));
  }
  let againTimer: ReturnType<typeof setTimeout> | undefined;
  /** Read the list again in a moment, while the address is the same. */
  function again(asked: HubApi, ms = OPENING_POLL_MS) {
    clearTimeout(againTimer);
    againTimer = setTimeout(() => {
      if (asked === hubApi.value && active()) void load();
    }, ms);
  }

  /**
   * Work under way that adds a workspace (one of yours copied here from your other devices, 0376): the host lists it as
   * opening from as its copy begins, so the list is read every second until the work is done, and it shows at once,
   * not only once it has been copied (or the page loaded again).
   */
  let underWay = 0;
  async function whileUnderWay<T>(work: Promise<T>): Promise<T> {
    underWay++;
    again(hubApi.value);
    try {
      return await work;
    } finally {
      underWay--;
    }
  }

  async function load(prefer?: string | null) {
    const asked = hubApi.value;
    try {
      const answer = await asked.workspaces();
      if (asked !== hubApi.value) return; // the address changed meanwhile
      const stored = browserStorage().local.get(chosenKey());
      const ok = (id: string | null | undefined) => !!id && !!answer?.workspaces.some((w) => w.id === id && !w.error);
      // From the list as the page last had it (1100), only where that has the workspace to be opened: one added since (a
      // folder just opened from the launcher) is not in it, and another would be opened in its place, and kept to.
      if (answer && isLast(answer) && !ok(prefer || chosen.value || preferred() || stored)) return await load(prefer);
      direct.value = !answer;
      if (!answer) {
        // A single workspace’s host: its one workspace, named once it says (the tree's header shows the host's name for it).
        workspaces.value = [{ id: DIRECT, name: '', path: '', peers: false }];
        canAdd.value = false;
        canInvite.value = false; // the menu asks the workspace itself
        canOpenFolder.value = false;
        canChangeSettings.value = false;
        ownerOff.value = null;
        folder.value = null;
        newer.value = false;
        hasTrash.value = true;
        joining.value = [];
        chosen.value = DIRECT;
      } else {
        const list = answer.workspaces;
        workspaces.value = list;
        canAdd.value = answer.canAdd;
        canInvite.value = answer.canInvite;
        canOpenFolder.value = !!answer.canOpenFolder;
        canChangeSettings.value = !!answer.canChangeSettings;
        ownerOff.value = answer.ownerOff ?? null;
        folder.value = answer.folder ?? null;
        newer.value = !!answer.newer || list.some((w) => w.newer);
        hasTrash.value = answer.trash ?? true;
        joining.value = answer.joining ?? [];
        sayGivenUp(answer.gaveUp ?? []);
        // Some still opening (0103), or one being copied here: asked again shortly, to learn how each stands once it
        // has opened (and to list the one being copied, from as its copy begins).
        if (underWay || list.some((w) => w.opening)) again(asked);
        // A copy waiting for its history (0846): asked again now and then, so the list says why, and when it has come.
        // Not one a server carries sealed (0961): nothing comes to it.
        else if (list.some((w) => w.awaiting && w.waits?.why !== 'sealed')) again(asked, AWAITING_POLL_MS);
        // A join being gone on with: asked now and then, for when it is joined, or given up.
        else if (joining.value.length) again(asked, JOINING_POLL_MS);
        chosen.value = [prefer, chosen.value, preferred(), stored, list.find((w) => !w.error)?.id].find(ok) ?? null;
      }
      onError(null);
    } catch (e) {
      if (asked === hubApi.value) onError((e as Error).message);
      // One read not answered (the network, a proxy, a server busy) stops no asking while a copy goes on, nor while
      // one was opening at the last answer: else it is left "opening" until the page is loaded again.
      if (asked === hubApi.value && (underWay || workspaces.value?.some((w) => w.opening || w.awaiting))) again(asked, AWAITING_POLL_MS);
    } finally {
      if (asked === hubApi.value) known.value = true;
    }
  }

  // Another address: nothing known of it yet, and no workspace of the old one.
  watch(hubApi, () => {
    workspaces.value = null;
    known.value = false;
    chosen.value = null;
  });
  watch([hubApi, active], () => {
    if (active()) void load();
  }, { immediate: true });
  // Begun from the list as the page last had it (1100), and the host's is another, or did not come: read again.
  onScopeDispose(onOtherwise((at) => {
    if (at.endsWith('/hub/api/workspaces') && active()) void load();
  }));
  watch(chosen, (id) => {
    if (id && !direct.value && options.remember !== false) browserStorage().local.set(chosenKey(), id);
  });

  /** The address answers, and a workspace is open. */
  // A workspace taken off the hub, or left, since its list was read (the open one, or another the menu asks of): the list
  // read again, which opens another in its place, rather than the gone one asked again and again (its tree, its feed,
  // how its features stand). Read once for many such answers, a moment after the first.
  let goneTimer: ReturnType<typeof setTimeout> | undefined;
  watch(hubApi, (h) => h.whenGone(() => {
    goneTimer ??= setTimeout(() => {
      goneTimer = undefined;
      if (h === hubApi.value && active()) void load();
    }, GONE_WAIT_MS);
  }), { immediate: true });

  const ready = computed(() => known.value && chosen.value !== null);
  const api = computed(() => markRaw(direct.value || chosen.value === null ? new HostApi(hostUrl.value, token.value) : hubApi.value.workspaceApi(chosen.value)));
  /** The open workspace's scope (1000 R6): made anew as its host's API is, whatever chose another. */
  const scope = workspaceScopes(api, chosen);

  return { hubApi, workspaces, canAdd, canInvite, canOpenFolder, canChangeSettings, ownerOff, folder, newer, hasTrash, joining, known, chosen, ready, api, scope, load, whileUnderWay };
}
