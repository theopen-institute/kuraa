<script setup lang="ts">
// Settings › Workspace's permissions and groups (0066, 0069), a tile each: its
// permissions first (who can change the whole workspace, ChangersSection; how it is read;
// then a file or folder, and who may read and change it: people, groups, or its admins),
// then the groups they name (who is in each, as admin or member). Everyone sees them; admins change them. Where there is no policy
// yet (a workspace on this computer only), nothing is shown.
//
// Changes that did not count, in a tile of their own: refused where they fell in
// the one order (0504), each with why; or, where there is no order yet, two made
// at the same time that could not both count, the one giving less having counted (0078). Everyone in the workspace sees
// them (every device holds the changes anyway, and a member whose place one
// decided should see why); admins, or whoever the change needs, have **Make it
// again**, which makes the losing change after both. A workspace from before
// 0066 says it must be founded again, with the button for whoever may.
//
// How the workspace is read, first under Permissions (0073, step 5): sealed, each
// file read by its readers alone; or, made before 0778 and not yet sealed by its
// owner's device (carries/workspace-sealed), the owner and its servers reading
// everything (0110). The owner says whether they read everything as its rule;
// readers say yes or no to whom their files propose (the owner, by it).
import { computed, onMounted, ref, shallowRef } from 'vue';
import type { HostApi, PeopleInfo, RulesInfo } from './api.js';
import { S } from './strings.js';
import { useAction } from './actions.js';
import { askConfirm } from './ask.js';
import ErrorBanner from './ErrorBanner.vue';
import HelpTip from './HelpTip.vue';
import ChangersSection from './ChangersSection.vue';

const props = defineProps<{ api: HostApi }>();
const emit = defineEmits<{ permissions: [path: string]; open: [path: string] }>();
const rules = shallowRef<RulesInfo | null>(null);
const people = shallowRef<PeopleInfo | null>(null);
/** The group of the people chosen to change the workspace (0508): its own tile above, named in words, never by its name. */
const changersGroup = computed(() => (people.value?.changers === 'chosen' ? people.value.changersGroup ?? null : null));
/**
 * The groups to show: not the people who may change the workspace (above), chosen or waiting while everyone may (0729),
 * nor one with no one in it (one emptied when everyone could change it again, before 0729).
 */
const shownGroups = computed(() => (rules.value?.groups ?? []).filter((g) => g.name !== people.value?.changersGroup && g.entries.length));
// Busy while something is done, what went wrong said, the rules read again after (actions.ts).
const { busy, error, act } = useAction(load);
/** The tile whose button went wrong, where the error is said. */
const errorIn = ref<'groups' | 'reading' | 'clashes'>('groups');

async function load() {
  try {
    const [r, p] = await Promise.all([props.api.rules(), props.api.peers()]);
    rules.value = r;
    people.value = p.enabled ? p.people ?? null : null;
  } catch {
    rules.value = null;
  }
}
onMounted(load);

/** Everyone a rule may name: the admins, each group, each person. */
const choices = computed(() => [
  { value: 'admins', label: S.rules.admins },
  { value: 'owner', label: S.permissions.theOwner },
  ...(changersGroup.value ? [{ value: `group:${changersGroup.value}`, label: S.rules.changersWords }] : []),
  ...shownGroups.value.map((g) => ({ value: `group:${g.name}`, label: g.name })),
  ...(people.value?.people ?? []).map((p) => ({ value: p.id, label: p.name ?? `${p.id.slice(0, 8)}…` })),
]);
const nameOf = (w: string) => choices.value.find((c) => c.value === w)?.label ?? (w.startsWith('group:') ? w.slice(6) : `${w.slice(0, 8)}…`);

const newPath = ref('');
/** The permissions to list: every file's and folder's. The whole workspace's is Who can change things, above (0508). */
const listed = computed(() => (rules.value?.permissions ?? []).filter((p) => p.path !== ''));
/** Who the whole workspace's permission names, where it names them in a way of its own (not the people chosen: 0508). */
const setWords = computed(() => S.rules.by(rules.value?.permissions?.find((p) => p.path === '')?.write?.map(nameOf) ?? []));

/** Whether you are the workspace's owner, who says whether they read everything (0073). */
const youOwn = computed(() => !!people.value?.owner && people.value.people.some((p) => p.you && p.id === people.value!.owner));
function reading(f: () => Promise<unknown>) {
  errorIn.value = 'reading';
  return act(f);
}
async function ownerReads(e: Event) {
  const on = (e.target as HTMLInputElement).checked;
  if (!on && !(await askConfirm(S.rules.ownerReadsOffAsk, S.rules.ownerReadsOffButton))) {
    (e.target as HTMLInputElement).checked = true;
    return;
  }
  await reading(() => props.api.setOwnerReads(on));
}
/** The workspace switched to sealed refs (0868): the owner's word, asked first, for good. */
async function switchSealedRefs() {
  if (!(await askConfirm(S.rules.sealedRefsAsk, S.rules.sealedRefsButton))) return;
  await reading(() => props.api.switchSealedRefs());
}
/** Yes or no to whom a file's audience proposes: one, or every one asked of you. */
function answer(paths: string[], yes: boolean) {
  return reading(async () => {
    for (const path of paths) await (yes ? props.api.agreeToReaders(path) : props.api.declineReaders(path));
  });
}

const newGroup = ref('');
const groupPerson = ref<Record<string, string>>({ '': '' });
function inGroups(f: () => Promise<unknown>) {
  errorIn.value = 'groups';
  return act(f);
}
function addToGroup(group: string, who: string, role: 'admin' | 'member') {
  if (!who) return;
  void inGroups(async () => {
    await props.api.setGroupRole(group, who, role);
    if (group === newGroup.value) newGroup.value = '';
  });
}
</script>

<template>
  <template v-if="rules && people?.founded">
  <section class="menu-section" data-testid="rules">
    <h3>{{ S.rules.title }}<HelpTip :text="S.rules.about" :about="S.rules.title" /></h3>
    <!-- Who can change the whole workspace (0508), first: its say on editing, as the line beneath is on reading. -->
    <ChangersSection :api="api" :people="people" :set-words="setWords" @changed="load" @change-set="emit('permissions', '')" />
    <!-- How it is read (0073, step 5): sealed or not; the owner's rule; what readers are asked. -->
    <div data-testid="reading">
      <p class="menu-facts" data-testid="reading-line">{{ people?.sealed ? S.rules.readingSealed : S.rules.readingOpen }}</p>
      <template v-if="people?.sealed">
        <label v-if="youOwn" class="check" data-testid="owner-reads">
          <input type="checkbox" :checked="people.sealed.ownerReads" :disabled="busy" @change="ownerReads"> {{ S.rules.ownerReads }}<HelpTip :text="S.rules.ownerReadsAbout" :about="S.rules.ownerReads" />
        </label>
        <p v-else-if="people.sealed.ownerReads" class="menu-facts" data-testid="owner-reads-line">{{ S.rules.ownerReadsLine(false) }}</p>
        <p v-if="people.sealed.sealedRefs" class="menu-facts" data-testid="sealed-refs-line">{{ S.rules.sealedRefsLine }}</p>
        <p v-else-if="youOwn"><button type="button" :disabled="busy" data-testid="sealed-refs-switch" @click="switchSealedRefs">{{ S.rules.sealedRefsSwitch }}</button><HelpTip :text="S.rules.sealedRefsAbout" :about="S.rules.sealedRefsSwitch" /></p>
      </template>
      <template v-if="rules.asked?.length">
        <p class="menu-facts" role="status" data-testid="asked">{{ S.rules.asked(rules.asked.length) }}</p>
        <ul class="menu-devices permissions-list">
          <li v-for="a in rules.asked" :key="a.path" :data-testid="`asked:${a.path}`">
            <code class="device-who">{{ a.path }}<span v-if="a.files > 1" class="muted"> {{ S.rules.askedMore(a.files - 1) }}</span></code>
            <span class="device-state">{{ S.rules.askedRow(a.proposed, a.readers) }}</span>
            <button type="button" :disabled="busy" :data-testid="`asked-yes:${a.path}`" @click="answer([a.path], true)">{{ S.rules.askedYes }}</button>
            <button type="button" :disabled="busy" :data-testid="`asked-no:${a.path}`" @click="answer([a.path], false)">{{ S.rules.askedNo }}</button>
          </li>
        </ul>
        <div v-if="rules.asked.length > 1" class="menu-actions">
          <button type="button" :disabled="busy" data-testid="asked-yes-all" @click="answer(rules.asked.map((a) => a.path), true)">{{ S.rules.askedYesAll }}</button>
          <button type="button" :disabled="busy" data-testid="asked-no-all" @click="answer(rules.asked.map((a) => a.path), false)">{{ S.rules.askedNoAll }}</button>
        </div>
      </template>
      <ErrorBanner v-if="error && errorIn === 'reading'" :error="error" inline />
    </div>
    <!-- Every file's and folder's permission (0069), by path; each changed in its Permissions… The whole workspace's is Who can change things. -->
    <ul v-if="listed.length" class="menu-devices permissions-list" data-testid="permission-list">
      <li v-for="(p, i) in listed" :key="p.path ?? `private-${i}`" :data-testid="`permission:${p.path ?? 'private'}`">
        <code v-if="p.path" class="device-who">{{ p.path }}</code>
        <span v-else class="device-who muted">{{ S.rules.private }}</span>
        <span class="device-state">{{ S.rules.says(p.read?.map(nameOf) ?? null, p.write?.map(nameOf) ?? null) }}</span>
        <button v-if="p.path" type="button" :data-testid="`change:${p.path}`" @click="emit('permissions', p.path)">{{ S.rules.change }}</button>
      </li>
    </ul>
    <p v-if="!listed.length" class="menu-facts" data-testid="no-rules">{{ S.rules.none }}</p>
    <form v-if="rules.admin" class="person-row rule-new-group" @submit.prevent="emit('permissions', newPath.trim())">
      <input v-model="newPath" :placeholder="S.rules.pathHint" spellcheck="false" data-testid="rule-path">
      <button type="submit" :disabled="!newPath.trim()" data-testid="rule-open">{{ S.rules.setFor }}</button>
    </form>
  </section>

  <!-- The groups the permissions name, beneath them. -->
  <section class="menu-section" data-testid="groups">
    <h3>{{ S.rules.groups }}<HelpTip :text="S.rules.groupsAbout" :about="S.rules.groups" /></h3>
    <p v-if="!shownGroups.length" class="menu-facts">{{ S.rules.noGroups }}</p>
    <div v-for="g in shownGroups" :key="g.name" class="rule-group" :data-testid="`group:${g.name}`">
      <strong>{{ g.name }}</strong>
      <ul class="menu-devices">
        <li v-for="e in g.entries" :key="e.who">
          <span class="device-who">{{ e.name ?? nameOf(e.who) }}</span>
          <span class="device-tag">{{ e.role === 'admin' ? S.rules.admin : S.rules.member }}</span>
          <button v-if="rules.admin" type="button" :disabled="busy" @click="inGroups(() => api.setGroupRole(g.name, e.who, null))">{{ S.rules.takeOut }}</button>
        </li>
      </ul>
      <div v-if="rules.admin" class="person-row">
        <select v-model="groupPerson[g.name]" :data-testid="`group-person:${g.name}`">
          <option v-for="p in people.people" :key="p.id" :value="p.id">{{ p.name ?? `${p.id.slice(0, 8)}…` }}</option>
        </select>
        <button type="button" :disabled="busy" :data-testid="`group-add:${g.name}`" @click="addToGroup(g.name, groupPerson[g.name] ?? '', 'member')">{{ S.rules.addTo }}</button>
      </div>
    </div>
    <form v-if="rules.admin" class="person-row rule-new-group" @submit.prevent="addToGroup(newGroup.trim(), groupPerson[''] ?? '', 'admin')">
      <input v-model="newGroup" :placeholder="S.rules.newGroup" spellcheck="false" data-testid="new-group">
      <select v-model="groupPerson['']" :aria-label="S.rules.newGroupWho" :title="S.rules.newGroupWho" data-testid="new-group-person">
        <option value="" disabled>{{ S.rules.newGroupWho }}</option>
        <option v-for="p in people.people" :key="p.id" :value="p.id">{{ p.name ?? `${p.id.slice(0, 8)}…` }}</option>
      </select>
      <button type="submit" :disabled="busy || !newGroup.trim()" data-testid="new-group-add">{{ S.rules.addTo }}</button>
    </form>
    <ErrorBanner v-if="error && errorIn === 'groups'" :error="error" inline />
  </section>

  <!-- The owner's (0687): files whose readers leave them out, not in their file list, opened from here. -->
  <section v-if="rules.notListed?.length" class="menu-section" data-testid="not-listed">
    <h3>{{ S.rules.notListed }}<HelpTip :text="people?.sealed ? S.rules.notListedAboutSealed : S.rules.notListedAbout" :about="S.rules.notListed" /></h3>
    <ul class="menu-devices permissions-list">
      <li v-for="f in rules.notListed" :key="f.path" :data-testid="`not-listed:${f.path}`">
        <code class="device-who">{{ f.path }}</code>
        <span class="device-state">{{ f.readers }}</span>
        <button type="button" :data-testid="`open:${f.path}`" @click="emit('open', f.path)">{{ S.rules.open }}</button>
      </li>
    </ul>
  </section>

  <!-- Clashes (0078): shown, never settled silently; the one that lost made again on purpose. -->
  <section v-if="rules.clashes?.length" class="menu-section">
    <h3>{{ S.rules.clashes }}<HelpTip :text="rules.clashes.some((c) => c.redo) ? S.rules.clashesAboutAdmin : S.rules.clashesAbout" :about="S.rules.clashes" /></h3>
    <ul class="menu-devices clash-list" data-testid="clashes">
      <li v-for="c in rules.clashes" :key="c.lost" :data-testid="`clash:${c.lost}`">
        <span class="device-who">{{ c.words }}</span>
        <button v-if="c.redo" type="button" :disabled="busy" :title="S.rules.redoTitle" :data-testid="`redo:${c.lost}`" @click="errorIn = 'clashes'; act(() => api.redoClash(c.lost))">{{ S.rules.redo }}</button>
      </li>
    </ul>
    <ErrorBanner v-if="error && errorIn === 'clashes'" :error="error" inline />
  </section>
  </template>
</template>
