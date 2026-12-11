<script setup lang="ts">
// Settings › You › Your servers (decisions 0442, 0451, 0456): the servers you are paired with, kept in your settings so
// every device of yours knows them. Each with your role beside its name, its New workspaces box (ticked in Add
// workspace where on) and Remove… (you leave it, where it is reached); Pair a server… takes the three words
// `kuraa-host server pair` shows on it (making you its owner where it has none, else an admin) or its owner passes on.
// Shown where this device keeps your settings, as Your workspaces is, its card too; asked of the hub as You opens.
//
// A dot beside each name says whether it is reached (0520), and a tag the release it runs, as it said then: each asked as You opens, and once paired; one not reached
// says so (*not reached · check again*), and is asked again when that is clicked, the tag saying *checking…* meanwhile.
//
// In a browser signed in to a server (a seat, 0539), which never opens them: the server it is on, what it counts you as
// and whether you paired it, how many others you did, and that the rest is done in the app on your computers.
//
// Its name is the server's (0645): as it says each time it answers, its row takes it. Two of one name are told apart by
// the start of each one's key beside it, and the page's test ids go by key.
//
// People… asks the server who its owner and admins are, and its owner has Add an admin… (words to pass on), Make
// owner… and Remove… on each admin. Settings… shows its settings and how it stands (0638: YourServerSettings.vue),
// changed by its owner. One of the two is open at a time.
import { onMounted, ref, shallowRef } from 'vue';
import { askConfirm } from './ask.js';
import ErrorBanner from './ErrorBanner.vue';
import HelpTip from './HelpTip.vue';
import YourServerSettings from './YourServerSettings.vue';
import type { HubApi, SeatServers, ServerPerson, YourServer, YourServerPeople, YourServerStatus } from './hubApi.js';
import { serverKeyStart } from './labels.js';
import { S } from './strings.js';

/** `hidden`: kept, but not shown, while You shows a panel of its own (its `sub`). */
const props = defineProps<{ hub: HubApi; hidden?: boolean }>();

/** Null until the hub answers, and where it keeps no settings of yours. */
const servers = shallowRef<YourServer[] | null>(null);
/** In a browser signed in to a server (0539): what it may know of them; null elsewhere. */
const seat = shallowRef<SeatServers | null>(null);
onMounted(async () => {
  servers.value = await props.hub.yourServers().catch(() => null);
  for (const s of servers.value ?? []) void check(s.key);
  if (!servers.value) seat.value = await props.hub.seatServers().catch(() => null);
});

/** Whether each is reached (0520), by key: absent or `checking` while asked. */
const status = ref<Record<string, YourServerStatus | 'checking'>>({});
/** The release each runs, as it last said with its status: kept while it is asked again. */
const releases = ref<Record<string, string>>({});
const release = (key: string): string | null => releases.value[key] ?? null;

/** One asked whether it is reached; the role it says shown, as the hub keeps it. */
async function check(key: string) {
  if (status.value[key] === 'checking') return;
  status.value[key] = 'checking';
  let st: YourServerStatus;
  try {
    st = await props.hub.yourServerStatus(key);
  } catch (e) {
    st = { reached: false, role: servers.value?.find((x) => x.key === key)?.role ?? null, why: e instanceof Error ? e.message : String(e) };
  }
  status.value[key] = st;
  if (st.release) releases.value[key] = st.release;
  // Its role, and its name as it now says it (0645), as the hub keeps them.
  const name = st.name;
  if (servers.value?.some((x) => x.key === key && (x.role !== st.role || (name && x.name !== name)))) {
    listed(servers.value.map((x) => (x.key === key ? { ...x, role: st.role, ...(name ? { name } : {}) } : x)));
  }
}

/** The list as the hub now keeps it: the server whose people or settings are open given its row's name too. */
function listed(list: YourServer[] | null) {
  servers.value = list;
  const now = (s: YourServer | null) => (s && list?.find((x) => x.key === s.key)) || s;
  peopleOf.value = now(peopleOf.value);
  settingsOf.value = now(settingsOf.value);
}

/**
 * Restarted from its Settings… with a new name waiting (0645): asked again every ten seconds for a minute, until it is
 * back and says a name other than the one it had, which its row then shows.
 */
async function restarted(key: string, name: boolean) {
  if (!name) return;
  const was = servers.value?.find((x) => x.key === key)?.name;
  for (let i = 0; i < 6; i++) {
    await new Promise((r) => setTimeout(r, 10_000));
    if (!servers.value?.some((x) => x.key === key)) return;
    try {
      await props.hub.yourServerPeople(key, true);
    } catch {
      continue;
    }
    listed(await props.hub.yourServers().catch(() => servers.value));
    void check(key);
    if (servers.value?.find((x) => x.key === key)?.name !== was) return;
  }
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
 * Asked again from its *not reached · check again*: the tag stays where it is, saying *checking…*, until the server
 * answers or the ask gives up (up to 15 seconds), rather than going and coming back as if clicking had done nothing.
 */
const rechecking = ref<Record<string, boolean>>({});
async function checkAgain(key: string) {
  rechecking.value[key] = true;
  try {
    await check(key);
  } finally {
    delete rechecking.value[key];
  }
}

const pairing = ref(false);
const words = ref('');
const busy = ref(false);
const error = shallowRef<unknown>(null);
/** What was just done, said under the list. */
const said = ref('');

/** The server whose people are shown (0451), and them once it has answered. */
const peopleOf = shallowRef<YourServer | null>(null);
const people = shallowRef<YourServerPeople | null>(null);

async function act(fn: () => Promise<string | void>) {
  error.value = null;
  said.value = '';
  busy.value = true;
  try {
    said.value = (await fn()) ?? '';
    listed(await props.hub.yourServers());
  } catch (e) {
    error.value = e;
  } finally {
    busy.value = false;
  }
}

function pair() {
  if (!words.value.trim()) return;
  void act(async () => {
    const s = await props.hub.pairYourServer(words.value.trim());
    // Reached a moment ago, as it answered the pairing.
    status.value[s.key] = { reached: true, role: s.role };
    words.value = '';
    pairing.value = false;
    return S.yourServers.paired(s.name, s.role ?? 'admin');
  });
}

function setNew(s: YourServer, on: boolean) {
  void act(async () => void (await props.hub.setYourServer(s.key, { newWorkspaces: on })));
}

async function remove(s: YourServer) {
  if (!(await askConfirm(S.yourServers.removeAsk(s.name, s.role), S.yourServers.remove.replace(/…$/, ''), true))) return;
  if (peopleOf.value?.key === s.key) closePeople();
  if (settingsOf.value?.key === s.key) settingsOf.value = null;
  void act(async () => S.yourServers.removed(s.name, await props.hub.removeYourServer(s.key)));
}

function closePeople() {
  peopleOf.value = null;
  people.value = null;
}

/** The server whose settings are shown (0638). */
const settingsOf = shallowRef<YourServer | null>(null);
function toggleSettings(s: YourServer) {
  closePeople();
  settingsOf.value = settingsOf.value?.key === s.key ? null : s;
}

/** People… toggled: the server asked who its owner and admins are. */
function togglePeople(s: YourServer) {
  if (peopleOf.value?.key === s.key) return closePeople();
  settingsOf.value = null;
  peopleOf.value = s;
  people.value = null;
  void loadPeople(s);
}

async function loadPeople(s: YourServer) {
  let earlier = false;
  await act(async () => {
    const p = await props.hub.yourServerPeople(s.key);
    if (peopleOf.value?.key === s.key) people.value = p;
    earlier = !!p.earlier;
  });
  if (earlier) void refreshPeople(s);
}

/**
 * Shown as the server said them within the last minute (0528: You's dot asked it as it opened): asked again meanwhile,
 * without holding the buttons, and shown as it now says where it is still open.
 */
async function refreshPeople(s: YourServer) {
  try {
    const p = await props.hub.yourServerPeople(s.key, true);
    if (peopleOf.value?.key === s.key && !busy.value) people.value = p;
  } catch (e) {
    if (peopleOf.value?.key === s.key && !busy.value) error.value = e;
  }
  // Its role there, and its name, as it now says (none: People… gone, Pair again shown).
  listed(await props.hub.yourServers().catch(() => servers.value));
}

function addAdmin(s: YourServer) {
  void act(async () => S.yourServers.adminWords((await props.hub.yourServerAdminWords(s.key)).code));
}

async function makeOwner(s: YourServer, p: ServerPerson) {
  if (!(await askConfirm(S.yourServers.makeOwnerAsk(p.name, s.name), S.yourServers.makeOwner.replace(/…$/, ''), true))) return;
  await act(async () => {
    await props.hub.yourServerOwner(s.key, p.id);
    return S.yourServers.madeOwner(p.name);
  });
  const now = said.value;
  await loadPeople(s);
  said.value ||= now;
}

async function removeAdmin(s: YourServer, p: ServerPerson) {
  if (!(await askConfirm(S.yourServers.removeAdminAsk(p.name, s.name), S.yourServers.removeAdmin.replace(/…$/, ''), true))) return;
  await act(async () => {
    await props.hub.yourServerRemoveAdmin(s.key, p.id);
    return S.yourServers.removedAdmin(p.name);
  });
  const now = said.value;
  await loadPeople(s);
  said.value ||= now;
}
</script>

<template>
  <!-- A browser signed in to a server (0539): what it may know, and that the rest is not here. -->
  <section v-if="!servers && seat" v-show="!hidden" class="settings-part">
    <fieldset class="pref-group" data-testid="settings-your-servers-seat">
      <legend>{{ S.yourServers.legend }}<HelpTip :text="S.yourServers.about" :about="S.yourServers.legend" /></legend>
      <div v-if="seat.here" class="your-servers">
        <span class="your-server-name" data-testid="your-servers-here">
          {{ seat.here.name }}
          <span class="device-tag">{{ S.yourServers.thisServer }}</span>
          <span v-if="seat.here.role || seat.here.paired" class="device-tag" :title="seat.here.role ? undefined : S.yourServers.noRoleAbout" data-testid="your-servers-here-role">{{ S.yourServers.role(seat.here.role) }}</span>
        </span>
      </div>
      <p class="muted" data-testid="your-servers-others">{{ S.yourServers.seatOthers(seat.others, !!seat.here?.paired) }}</p>
      <p class="muted components-note" data-testid="your-servers-not-here">{{ S.yourServers.seatNotHere }}</p>
    </fieldset>
  </section>
  <!-- Its card drawn only with a list to show; a seat's is the one above. -->
  <section v-else-if="servers" v-show="!hidden" class="settings-part">
    <fieldset class="pref-group" data-testid="settings-your-servers">
      <legend>{{ S.yourServers.legend }}<HelpTip :text="S.yourServers.about" :about="S.yourServers.legend" /></legend>
      <p v-if="!servers.length" class="muted" data-testid="your-servers-none">{{ S.yourServers.none }}</p>
      <div v-else class="your-servers">
        <template v-for="s in servers" :key="s.key">
          <span class="your-server-name">
            <span :class="['device-dot', dot(s.key).class]" role="img" :aria-label="dot(s.key).label" :title="dot(s.key).label" :data-testid="`your-server-status:${s.key}`" :data-status="dot(s.key).class" />{{ s.name }}
            <span v-if="keyStart(s)" class="device-tag" :title="S.yourServers.keyStartTitle(keyStart(s)!)" :data-testid="`your-server-key:${s.key}`">{{ keyStart(s) }}</span>
            <span class="device-tag" :title="s.role ? undefined : S.yourServers.noRoleAbout" :data-testid="`your-server-role:${s.key}`">{{ S.yourServers.role(s.role) }}</span>
            <span v-if="release(s.key)" class="device-tag" :title="S.yourServers.releaseTitle(release(s.key)!)" :data-testid="`your-server-release:${s.key}`">{{ release(s.key) }}</span>
            <button v-if="rechecking[s.key]" type="button" class="device-tag warn" disabled aria-busy="true" :title="S.yourServers.checking" :data-testid="`your-server-unreached:${s.key}`">{{ S.yourServers.checkingAgain }}</button>
            <button v-else-if="unreached(s.key)" type="button" class="device-tag warn" :title="S.yourServers.notReachedAbout(unreached(s.key)!.why ?? '')" :data-testid="`your-server-unreached:${s.key}`" @click="checkAgain(s.key)">{{ S.yourServers.notReachedCheck }}</button>
            <span v-if="s.recovered" class="device-tag warn" :title="s.role ? S.yourServers.recoveredAbout : S.yourServers.recoveredNoRole" :data-testid="`your-server-recovered:${s.key}`">{{ S.yourServers.recovered }}</span>
          </span>
          <label class="check" :title="S.yourServers.newWorkspacesAbout(s.name)">
            <input type="checkbox" :checked="s.newWorkspaces" :disabled="busy" :data-testid="`your-server-new:${s.key}`" @change="setNew(s, ($event.target as HTMLInputElement).checked)">
            {{ S.yourServers.newWorkspaces }}
          </label>
          <button v-if="s.role" type="button" :disabled="busy" :aria-expanded="peopleOf?.key === s.key" :data-testid="`your-server-people:${s.key}`" @click="togglePeople(s)">
            {{ peopleOf?.key === s.key ? S.yourServers.peopleHide : S.yourServers.people }}
          </button>
          <span v-else />
          <button v-if="s.role" type="button" :disabled="busy" :aria-expanded="settingsOf?.key === s.key" :data-testid="`your-server-settings:${s.key}`" @click="toggleSettings(s)">
            {{ settingsOf?.key === s.key ? S.yourServers.settingsHide : S.yourServers.settings }}
          </button>
          <span v-else />
          <button type="button" class="danger" :disabled="busy" :data-testid="`your-server-remove:${s.key}`" @click="remove(s)">{{ S.yourServers.remove }}</button>
        </template>
      </div>
      <section v-if="peopleOf" class="your-server-people" :data-testid="`your-server-people-list:${peopleOf.key}`">
        <p class="muted">{{ S.yourServers.peopleAbout }}</p>
        <p v-if="!people && busy" class="muted">{{ S.yourServers.peopleLoading }}</p>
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
              <button type="button" :disabled="busy" :data-testid="`your-server-make-owner:${a.name}`" @click="makeOwner(peopleOf, a)">{{ S.yourServers.makeOwner }}</button>
              <button type="button" class="danger" :disabled="busy" :data-testid="`your-server-remove-admin:${a.name}`" @click="removeAdmin(peopleOf, a)">{{ S.yourServers.removeAdmin }}</button>
            </template>
          </li>
        </ul>
        <div v-if="people?.you === 'owner'" class="menu-actions">
          <button type="button" :disabled="busy" data-testid="your-server-add-admin" @click="addAdmin(peopleOf)">{{ S.yourServers.addAdmin }}</button>
        </div>
      </section>
      <YourServerSettings v-if="settingsOf" :key="settingsOf.key" :hub="hub" :server="settingsOf" @restarted="(name) => restarted(settingsOf!.key, name)" />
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
