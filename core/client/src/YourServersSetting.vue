<script setup lang="ts">
// Settings › You › Your servers (decisions 0442, 0451, 0456, 0647): the servers you are paired with, kept in your
// settings so every device of yours knows them. Each is a line as Workspace settings' People has them (MemberRow): a dot
// saying whether it is reached (0520), its name, your role there, the release it runs, and what needs you (not reached,
// your identity recovered); the whole line opens its own view in the card's place, with a way back, the rest of You
// hidden meanwhile (`sub`). Pair a server… stays under the list: it takes the four words `kuraa server pair` shows
// on it (making you its owner where it has none, else an admin) or its owner passes on. Shown where this device keeps
// your settings, as Your workspaces is, its card too; asked of the hub as You opens.
//
// A server's own view (0647): whether it is reached, with Check again where it is not; its New workspaces box (ticked in
// Add workspace where on); its owner and admins, asked of it as the view opens (its owner has Add an admin…, words to
// pass on, and Make owner… and Remove… on each admin); not made one of your devices here, but in Your devices' Add a
// device… (0912), as any other server is; its settings and how it stands (0638: YourServerSettings.vue),
// changed by its owner; and, apart at its foot, Remove… (you leave it, where it is reached). Not reached as they are
// asked, that is said once, by its dot with Check again, which asks for them again once it is (the tester saw both errors
// stay after Check again had reached it).
//
// Its name is the server's (0645): as it says each time it answers, its line and its view take it. Two of one name are
// told apart by the start of each one's key beside it, and the page's test ids go by key.
//
// Under the list, servers no longer on it that still keep your settings, sealed (0963: removed before 0963 took them out
// with it), each with Stop keeping your settings there…, asked: it deletes its copy.
//
// In a browser signed in to a server (a server device, 0539), which never opens them: the server it is on, what it counts you as
// and whether you paired it, how many others you did, and that the rest is done in the app on your computers.
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import { askConfirm } from './ask.js';
import ErrorBanner from './ErrorBanner.vue';
import { ApiError } from './hostApi.js';
import HelpTip from './HelpTip.vue';
import ServerWorkspaces from './ServerWorkspaces.vue';
import YourServerSettings from './YourServerSettings.vue';
import type { HubApi, CarryingServer, DeviceServers, ServerPerson, YourServer, YourServerPeople, YourServerStatus } from './hubApi.js';
import { serverKeyStart } from './labels.js';
import { S } from './strings.js';

/**
 * `hidden`: kept, but not shown, while You shows a panel of another part (its keys' `sub`). `openAt`: one server's own
 * view asked for (0953: from an update held for it), each asking a new object.
 */
const props = defineProps<{ hub: HubApi; hidden?: boolean; openAt?: { key: string } | null }>();
/** `sub`: a server's own view opened or closed, for You to hide the rest meanwhile. */
const emit = defineEmits<{ sub: [open: boolean] }>();

/** Null until the hub answers, and where it keeps no settings of yours. */
const servers = shallowRef<YourServer[] | null>(null);
/** In a browser signed in to a server (0539): what it may know of them; null elsewhere. */
const serverDevice = shallowRef<DeviceServers | null>(null);
/** Off the list, still keeping your settings, sealed (0963). */
const carrying = shallowRef<CarryingServer[]>([]);
/** The list, and those off it still keeping your settings, as the hub says them. */
async function load() {
  const r = await props.hub.servers.yourServersCarrying();
  servers.value = r?.servers ?? null;
  carrying.value = r?.carrying ?? [];
}
onMounted(async () => {
  await load().catch(() => undefined);
  for (const s of servers.value ?? []) void check(s.key);
  if (!servers.value) serverDevice.value = await props.hub.servers.deviceServers().catch(() => null);
});

/** Whether each is reached (0520), by key: absent or `checking` while asked. */
const status = ref<Record<string, YourServerStatus | 'checking'>>({});
/** The release each runs, as it last said with its status: kept while it is asked again. */
const releases = ref<Record<string, string>>({});
const release = (key: string): string | null => releases.value[key] ?? null;
/** A newer release each could take (0951), as it last said: said beside its release, to its owner and admins. */
const newers = ref<Record<string, string | undefined>>({});
const newer = (key: string): string | null => newers.value[key] ?? null;

/** One asked whether it is reached; the role it says shown, as the hub keeps it. */
async function check(key: string) {
  if (status.value[key] === 'checking') return;
  status.value[key] = 'checking';
  let st: YourServerStatus;
  try {
    st = await props.hub.servers.yourServerStatus(key);
  } catch (e) {
    st = { reached: false, role: servers.value?.find((x) => x.key === key)?.role ?? null, why: e instanceof Error ? e.message : String(e) };
  }
  status.value[key] = st;
  if (st.release) releases.value[key] = st.release;
  if (st.reached) newers.value[key] = st.newer;
  // Its role, and its name as it now says it (0645), as the hub keeps them.
  const name = st.name;
  if (servers.value?.some((x) => x.key === key && (x.role !== st.role || (name && x.name !== name)))) {
    servers.value = servers.value.map((x) => (x.key === key ? { ...x, role: st.role, ...(name ? { name } : {}) } : x));
  }
}

/**
 * Restarted from its settings with a new name waiting (0645): asked again every ten seconds for a minute, until it is
 * back and says a name other than the one it had, which its line and its view then show.
 */
async function restarted(key: string, name: boolean) {
  if (!name) return;
  const was = servers.value?.find((x) => x.key === key)?.name;
  for (let i = 0; i < 6; i++) {
    await new Promise((r) => setTimeout(r, 10_000));
    if (!servers.value?.some((x) => x.key === key)) return;
    try {
      await props.hub.servers.yourServerPeople(key, true);
    } catch {
      continue;
    }
    servers.value = await props.hub.servers.yourServers().catch(() => servers.value);
    void check(key);
    if (servers.value?.find((x) => x.key === key)?.name !== was) return;
  }
}

/** Updated from its view and back (0951): the release it runs now, and nothing newer, said on its row. */
function updated(key: string, version: string) {
  releases.value[key] = version;
  newers.value[key] = undefined;
}

/** The start of its key where another of yours has its name (0645). */
const keyStart = (s: YourServer): string | null => serverKeyStart(s, servers.value ?? []);

function dot(key: string): { class: string; label: string } {
  const st = status.value[key];
  if (!st || st === 'checking') return { class: 'checking', label: S.yourServers.checking };
  if (!st.reached) return { class: 'unreached', label: st.why ?? S.yourServers.notReached };
  return { class: 'online', label: st.why ? S.yourServers.reachedRefused(st.why) : S.yourServers.reached };
}

function unreached(key: string): YourServerStatus | null {
  const st = status.value[key];
  return st && st !== 'checking' && !st.reached ? st : null;
}

/**
 * Not reached as its view asked for its owner and admins or its settings (the hub's 502): said once, by its dot with
 * Check again, rather than as an error under each part that asked. False for any other error.
 */
function unreachedBy(key: string, e: unknown): boolean {
  if (!(e instanceof ApiError) || e.status !== 502) return false;
  markUnreached(key, e.message);
  return true;
}
function markUnreached(key: string, why: string) {
  if (status.value[key] === 'checking') return;
  status.value[key] = { reached: false, role: servers.value?.find((x) => x.key === key)?.role ?? null, why };
}

/**
 * Asked again from its view's Check again: the button stays where it is, saying *checking…*, until the server answers or
 * the ask gives up (up to 15 seconds), rather than going and coming back as if clicking had done nothing. Reached, its
 * view asks again for what it could not show (its owner and admins, its settings), what it said of that gone.
 */
const rechecking = ref<Record<string, boolean>>({});
/** Goes up as its view asks for its settings again (YourServerSettings made anew). */
const settingsAsked = ref(0);
async function checkAgain(key: string) {
  rechecking.value[key] = true;
  try {
    await check(key);
  } finally {
    delete rechecking.value[key];
  }
  const st = status.value[key];
  const s = shown.value;
  if (!s || s.key !== key || !st || st === 'checking' || !st.reached) return;
  error.value = null;
  settingsAsked.value++;
  if (s.role && !people.value) void loadPeople(s);
}

const pairing = ref(false);
const words = ref('');
const busy = ref(false);
const error = shallowRef<unknown>(null);
/** What was just done, said under the list, or in the open server's view. */
const said = ref('');
/** In the open server's view, the card that action was done in, where what it said is shown (0722). */
type Part = 'workspaces' | 'people' | 'remove';
const saidIn = ref<Part>('workspaces');

/** The server whose own view is open, by key; the line shown is the list's, so it follows what the hub says. */
const openKey = ref<string | null>(null);
const shown = computed<YourServer | null>(() => servers.value?.find((s) => s.key === openKey.value) ?? null);
/** Its owner and admins (0451), once it has answered. */
const people = shallowRef<YourServerPeople | null>(null);

async function act(fn: () => Promise<string | void>, part: Part = 'workspaces') {
  error.value = null;
  said.value = '';
  saidIn.value = part;
  busy.value = true;
  try {
    said.value = (await fn()) ?? '';
    await load();
  } catch (e) {
    error.value = e;
  } finally {
    busy.value = false;
  }
}

/** A line clicked: its own view, the server asked who its owner and admins are where you have a role there. */
function open(s: YourServer) {
  error.value = null;
  said.value = '';
  pairing.value = false;
  people.value = null;
  openKey.value = s.key;
  emit('sub', true);
  if (s.role) void loadPeople(s);
}

/** A server's view asked for (0953), opened once the list is known: none where it is not one of yours. */
let openedAt: { key: string } | null = null;
watch([() => props.openAt, servers], ([at, list]) => {
  if (!at || !list || at === openedAt) return;
  openedAt = at;
  const s = list.find((x) => x.key === at.key);
  if (s && openKey.value !== s.key) open(s);
}, { immediate: true });

/** Back to the list; what was said in the view goes with it. */
function back() {
  openKey.value = null;
  people.value = null;
  error.value = null;
  said.value = '';
  emit('sub', false);
}

function pair() {
  if (!words.value.trim()) return;
  void act(async () => {
    const s = await props.hub.servers.pairYourServer(words.value.trim());
    // Reached a moment ago, as it answered the pairing.
    status.value[s.key] = { reached: true, role: s.role };
    words.value = '';
    pairing.value = false;
    return S.yourServers.paired(s.name, s.role ?? 'admin');
  });
}

function setNew(s: YourServer, on: boolean) {
  void act(async () => void (await props.hub.servers.setYourServer(s.key, { newWorkspaces: on })));
}

/** Its role there; or, with none, that it keeps your identity (0697), else that it counts you no longer. */
const roleTag = (s: YourServer) => (!s.role && s.account ? S.yourServers.account : S.yourServers.role(s.role));
const roleTitle = (s: YourServer) => (s.role ? S.yourServers.roleAbout(s.role) : s.account ? S.yourServers.accountAbout : S.yourServers.noRoleAbout);

/** Removed: back to the list, where what was done is said. */
async function remove(s: YourServer) {
  if (!(await askConfirm(S.yourServers.removeAsk(s.name, s.role), S.yourServers.remove.replace(/…$/, ''), true))) return;
  await act(async () => S.yourServers.removed(s.name, await props.hub.servers.removeYourServer(s.key)), 'remove');
  if (error.value) return;
  const now = said.value;
  back();
  said.value = now;
}

/** One off your list taken out of your settings, asked (0723): it deletes its copy. */
async function stopCarrying(c: CarryingServer) {
  if (!(await askConfirm(S.yourServers.stopCarryingAsk(c.name), S.yourServers.stopCarryingConfirm, true))) return;
  await act(async () => {
    await props.hub.servers.stopCarrying(c.key);
    return S.yourServers.stoppedCarrying(c.name);
  });
}

async function loadPeople(s: YourServer) {
  let earlier = false;
  await act(async () => {
    try {
      const p = await props.hub.servers.yourServerPeople(s.key);
      if (openKey.value === s.key) people.value = p;
      earlier = !!p.earlier;
    } catch (e) {
      if (!unreachedBy(s.key, e)) throw e;
    }
  }, 'people');
  if (earlier) void refreshPeople(s);
}

/**
 * Shown as the server said them within the last minute (0528: You's dot asked it as it opened): asked again meanwhile,
 * without holding the buttons, and shown as it now says where its view is still open.
 */
async function refreshPeople(s: YourServer) {
  try {
    const p = await props.hub.servers.yourServerPeople(s.key, true);
    if (openKey.value === s.key && !busy.value) people.value = p;
  } catch (e) {
    if (openKey.value === s.key && !busy.value && !unreachedBy(s.key, e)) {
      saidIn.value = 'people';
      error.value = e;
    }
  }
  // Its role there, and its name, as it now says (none: its owner and admins, and its settings, not shown; pair it again).
  servers.value = await props.hub.servers.yourServers().catch(() => servers.value);
}

function addAdmin(s: YourServer) {
  void act(async () => S.yourServers.adminWords((await props.hub.servers.yourServerAdminWords(s.key)).code), 'people');
}

async function makeOwner(s: YourServer, p: ServerPerson) {
  if (!(await askConfirm(S.yourServers.makeOwnerAsk(p.name, s.name), S.yourServers.makeOwner.replace(/…$/, ''), true))) return;
  await act(async () => {
    await props.hub.servers.yourServerOwner(s.key, p.id);
    return S.yourServers.madeOwner(p.name);
  }, 'people');
  const now = said.value;
  await loadPeople(s);
  said.value ||= now;
}

async function removeAdmin(s: YourServer, p: ServerPerson) {
  if (!(await askConfirm(S.yourServers.removeAdminAsk(p.name, s.name), S.yourServers.removeAdmin.replace(/…$/, ''), true))) return;
  await act(async () => {
    await props.hub.servers.yourServerRemoveAdmin(s.key, p.id);
    return S.yourServers.removedAdmin(p.name);
  }, 'people');
  const now = said.value;
  await loadPeople(s);
  said.value ||= now;
}
</script>

<template>
  <!-- A browser signed in to a server (0539): what it may know, and that the rest is not here. -->
  <section v-if="!servers && serverDevice" v-show="!hidden" class="settings-part">
    <fieldset class="pref-group" data-testid="settings-your-servers-server-device">
      <legend>{{ S.yourServers.legend }}<HelpTip :text="S.yourServers.about" :about="S.yourServers.legend" /></legend>
      <div v-if="serverDevice.here" class="your-servers-server-device">
        <span class="your-server-name" data-testid="your-servers-here">
          {{ serverDevice.here.name }}
          <span class="device-tag">{{ S.yourServers.thisServer }}</span>
          <span v-if="serverDevice.here.role || serverDevice.here.paired" class="device-tag" :title="serverDevice.here.role ? undefined : S.yourServers.noRoleAbout" data-testid="your-servers-here-role">{{ S.yourServers.role(serverDevice.here.role) }}</span>
        </span>
      </div>
      <p class="muted" data-testid="your-servers-others">{{ S.yourServers.serverDeviceOthers(serverDevice.others, !!serverDevice.here?.paired) }}</p>
      <p class="muted components-note" data-testid="your-servers-not-here">{{ S.yourServers.serverDeviceNotHere }}</p>
    </fieldset>
  </section>
  <template v-else-if="servers">
    <!-- A server's own view (0647), in the card's place, with a way back. -->
    <div v-if="shown" v-show="!hidden" class="your-server-view" :data-testid="`your-server-view:${shown.key}`">
      <div class="subpanel-head">
        <button type="button" class="subpanel-back" data-testid="your-server-back" @click="back">{{ S.person.back(S.sections.you) }}</button>
        <h4 data-testid="your-server-title">{{ shown.name }}</h4>
        <span v-if="keyStart(shown)" class="device-tag" :title="S.yourServers.keyStartTitle(keyStart(shown)!)">{{ keyStart(shown) }}</span>
        <span v-if="release(shown.key)" class="device-tag" :title="S.yourServers.releaseTitle(release(shown.key)!)" :data-testid="`your-server-release:${shown.key}`">{{ release(shown.key) }}</span>
        <span v-if="newer(shown.key)" class="device-tag accent" :title="S.yourServers.newerTitle(newer(shown.key)!)">{{ S.yourServers.newer }}</span>
      </div>
      <!-- What waits for a restart, a banner kept in view as the view scrolls (0947): put here by its settings. -->
      <div id="your-server-banner" class="your-server-banner" />
      <!-- Its parts each a card of its own, under a heading (0722), what is said of an action in the card it was done in. -->
      <section class="settings-part">
        <fieldset class="pref-group">
          <legend>{{ S.yourServers.statusHeading }}</legend>
          <div class="your-server-facts">
            <span class="your-server-label">{{ S.people.role }}</span>
            <span class="device-tag" :title="roleTitle(shown)" :data-testid="`your-server-role:${shown.key}`">{{ roleTag(shown) }}</span>
            <span :class="['device-dot', 'your-server-dot', dot(shown.key).class]" aria-hidden="true" :data-testid="`your-server-status:${shown.key}`" :data-status="dot(shown.key).class" />
            <span class="your-server-state" data-testid="your-server-state">{{ dot(shown.key).label }}</span>
            <button v-if="rechecking[shown.key]" type="button" disabled aria-busy="true" :data-testid="`your-server-check:${shown.key}`">{{ S.yourServers.checkingAgain }}</button>
            <button v-else-if="unreached(shown.key)" type="button" :disabled="busy" :data-testid="`your-server-check:${shown.key}`" @click="checkAgain(shown.key)">{{ S.yourServers.checkAgain }}</button>
          </div>
          <p v-if="!shown.role && !shown.account" class="menu-facts warn" data-testid="your-server-no-role">{{ S.yourServers.noRoleAbout }}</p>
          <p v-if="!shown.role && shown.account" class="menu-facts" :data-testid="`your-server-account:${shown.key}`">{{ S.yourServers.accountAbout }}</p>
          <p v-if="shown.recovered" class="menu-facts warn" :data-testid="`your-server-recovered:${shown.key}`">{{ shown.role ? S.yourServers.recoveredAbout : S.yourServers.recoveredNoRole }}</p>
        </fieldset>
      </section>

      <template v-if="shown.role">
        <!-- Its owner and admins (0451), asked of it as the view opened. -->
        <section class="settings-part">
          <fieldset class="pref-group your-server-people" :data-testid="`your-server-people-list:${shown.key}`">
            <legend>{{ S.yourServers.ownerAndAdmins }}<HelpTip :text="S.yourServers.peopleAbout" :about="S.yourServers.ownerAndAdmins" /></legend>
            <p v-if="!people && busy" class="muted">{{ S.yourServers.peopleLoading }}</p>
            <p v-else-if="!people && unreached(shown.key)" class="muted" data-testid="your-server-people-unreached">{{ S.yourServers.shownOnceReached }}</p>
            <ul v-if="people">
              <li v-if="people.owner" data-testid="your-server-person">
                <span>{{ people.owner.name }} <span v-if="people.owner.id === people.me" class="muted">{{ S.yourServers.you }}</span></span>
                <span class="device-tag">{{ S.yourServers.owner }}</span>
              </li>
              <li v-else class="muted">{{ S.yourServers.noOwner }}</li>
              <li v-for="a in people.admins" :key="a.id" data-testid="your-server-person">
                <span>{{ a.name }} <span v-if="a.id === people.me" class="muted">{{ S.yourServers.you }}</span></span>
                <span class="device-tag">{{ S.yourServers.admin }}</span>
                <template v-if="people.you === 'owner'">
                  <button type="button" :disabled="busy" :data-testid="`your-server-make-owner:${a.name}`" @click="makeOwner(shown, a)">{{ S.yourServers.makeOwner }}</button>
                  <button type="button" class="danger" :disabled="busy" :data-testid="`your-server-remove-admin:${a.name}`" @click="removeAdmin(shown, a)">{{ S.yourServers.removeAdmin }}</button>
                </template>
              </li>
            </ul>
            <div v-if="people?.you === 'owner'" class="menu-actions">
              <button type="button" :disabled="busy" data-testid="your-server-add-admin" @click="addAdmin(shown)">{{ S.yourServers.addAdmin }}</button>
            </div>
            <template v-if="saidIn === 'people'">
              <p v-if="said" class="muted" role="status" data-testid="your-servers-said">{{ said }}</p>
              <ErrorBanner v-if="error" :error="error" inline />
            </template>
          </fieldset>
        </section>
      </template>

      <section class="settings-part">
        <fieldset class="pref-group">
          <legend>{{ S.yourServers.workspacesHeading }}</legend>
          <label class="check your-server-new">
            <input type="checkbox" :checked="shown.newWorkspaces" :disabled="busy" :data-testid="`your-server-new:${shown.key}`" @change="setNew(shown, ($event.target as HTMLInputElement).checked)">
            <span>{{ S.yourServers.newWorkspaces }} <span class="muted">{{ shown.account ? S.yourServers.newWorkspacesAccount : S.yourServers.newWorkspacesAbout(shown.name) }}</span></span>
          </label>
          <!-- This device's workspaces, ticked to add it to several at once (0718). -->
          <ServerWorkspaces v-if="shown.role" :key="shown.key" :hub="hub" :server="shown" />
          <template v-if="saidIn === 'workspaces'">
            <p v-if="said" class="muted" role="status" data-testid="your-servers-said">{{ said }}</p>
            <ErrorBanner v-if="error" :error="error" inline />
          </template>
        </fieldset>
      </section>

      <template v-if="shown.role">
        <!-- Its settings and how it stands (0638), in cards of their own. -->
        <YourServerSettings :key="`${shown.key}:${settingsAsked}`" :hub="hub" :server="shown" @restarted="(name) => restarted(shown!.key, name)" @updated="(version) => updated(shown!.key, version)" @unreached="(why) => markUnreached(shown!.key, why)" />
      </template>

      <section class="settings-part">
        <fieldset class="pref-group your-server-remove">
          <legend>{{ S.yourServers.removeHeading }}</legend>
          <p v-if="shown.account && !shown.role" class="menu-facts" :data-testid="`your-server-account-stays:${shown.key}`">{{ S.yourServers.accountRemoveAbout }}</p>
          <template v-else>
            <p class="muted">{{ S.yourServers.removeAbout }}</p>
            <div class="menu-actions">
              <button type="button" class="danger" :disabled="busy" :data-testid="`your-server-remove:${shown.key}`" @click="remove(shown)">{{ S.yourServers.remove }}</button>
            </div>
          </template>
          <template v-if="saidIn === 'remove'">
            <p v-if="said" class="muted" role="status" data-testid="your-servers-said">{{ said }}</p>
            <ErrorBanner v-if="error" :error="error" inline />
          </template>
        </fieldset>
      </section>
    </div>
    <!-- Its card drawn only with a list to show; a server device's is the one above. -->
    <section v-else v-show="!hidden" class="settings-part">
      <fieldset class="pref-group" data-testid="settings-your-servers">
        <legend>{{ S.yourServers.legend }}<HelpTip :text="S.yourServers.about" :about="S.yourServers.legend" /></legend>
        <p v-if="!servers.length" class="muted" data-testid="your-servers-none">{{ S.yourServers.none }}</p>
        <!-- Each a line as People's (MemberRow): what is worth a glance, the whole of it opening the server's own view. -->
        <ul v-else class="your-servers-list">
          <li v-for="s in servers" :key="s.key">
            <button type="button" class="member-row" :data-testid="`your-server:${s.key}`" @click="open(s)">
              <span class="your-server-row-dot" :title="dot(s.key).label"><span :class="['device-dot', dot(s.key).class]" role="img" :aria-label="dot(s.key).label" :data-testid="`your-server-dot:${s.key}`" :data-status="dot(s.key).class" /></span>
              <span class="device-who">{{ s.name }}</span>
              <span v-if="keyStart(s)" class="device-tag" :title="S.yourServers.keyStartTitle(keyStart(s)!)" :data-testid="`your-server-key:${s.key}`">{{ keyStart(s) }}</span>
              <span class="device-tag" :title="roleTitle(s)" :data-testid="`your-server-row-role:${s.key}`">{{ roleTag(s) }}</span>
              <span v-if="release(s.key)" class="device-tag" :title="S.yourServers.releaseTitle(release(s.key)!)">{{ release(s.key) }}</span>
              <span v-if="newer(s.key)" class="device-tag accent" :title="S.yourServers.newerTitle(newer(s.key)!)" :data-testid="`your-server-newer:${s.key}`">{{ S.yourServers.newer }}</span>
              <span v-if="unreached(s.key)" class="device-tag warn" :title="dot(s.key).label" :data-testid="`your-server-unreached:${s.key}`">{{ S.yourServers.notReached }}</span>
              <span v-if="s.recovered" class="device-tag warn" :title="s.role ? S.yourServers.recoveredAbout : S.yourServers.recoveredNoRole">{{ S.yourServers.recovered }}</span>
              <span class="member-go" aria-hidden="true">›</span>
            </button>
          </li>
        </ul>
        <!-- Off the list, still keeping your settings, sealed (0963): each taken out as you ask. -->
        <div v-if="carrying.length" class="your-servers-carrying" data-testid="your-servers-carrying">
          <p class="muted">{{ S.yourServers.carryingAbout }}</p>
          <ul class="your-servers-list">
            <li v-for="c in carrying" :key="c.key" class="your-servers-carrying-row">
              <span class="device-who">{{ c.name }}</span>
              <button type="button" :disabled="busy" :data-testid="`your-servers-stop-carrying:${c.key}`" @click="stopCarrying(c)">{{ S.yourServers.stopCarrying }}</button>
            </li>
          </ul>
        </div>
        <form v-if="pairing" class="your-servers-pair" data-testid="your-servers-pair" @submit.prevent="pair">
          <p class="muted">{{ S.yourServers.pairAbout }}</p>
          <label class="field">
            <span>{{ S.yourServers.words }}</span>
            <input v-model="words" name="words" autocapitalize="off" autocorrect="off" spellcheck="false" :placeholder="S.yourServers.wordsPlaceholder" :disabled="busy" data-testid="your-servers-words">
          </label>
          <div class="menu-actions">
            <button type="button" :disabled="busy" @click="pairing = false; error = null">{{ S.common.cancel }}</button>
            <button type="submit" class="primary" :disabled="busy || !words.trim()" data-testid="your-servers-pair-submit">{{ busy ? S.yourServers.pairing : S.yourServers.pairButton }}</button>
          </div>
        </form>
        <div v-else class="menu-actions">
          <button type="button" :disabled="busy" data-testid="your-servers-pair-open" @click="pairing = true; said = ''">{{ S.yourServers.pair }}</button>
        </div>
        <p v-if="said" class="muted" role="status" data-testid="your-servers-said">{{ said }}</p>
        <ErrorBanner v-if="error" :error="error" inline />
      </fieldset>
    </section>
  </template>
</template>

<style scoped>
.your-servers-list { list-style: none; margin: 0; padding: 0; display: grid; font-size: var(--fs-13); }
/* The dot, with room around it to point at for its tooltip, as People's has. */
.your-server-row-dot { display: inline-flex; padding: var(--sp-4); margin: calc(-1 * var(--sp-4)); }
.your-server-facts { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-8); font-size: var(--fs-13); }
.your-server-label { color: var(--muted); }
.your-server-dot { margin-left: 12px; }
.your-server-state { color: var(--muted); }
.your-server-new { display: flex; gap: var(--sp-6); align-items: baseline; font-size: var(--fs-13); }
.your-server-remove button.danger { color: var(--warn); }
.your-servers-carrying { display: grid; gap: var(--sp-6); }
.your-servers-carrying-row { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-8); }
</style>
