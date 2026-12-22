<script setup lang="ts">
// A file's or folder's permissions (0066, 0067, 0069), from its ⋯ menu or its
// right-click menu, or Workspace settings' overview: who can read it, and who
// can change it, in one place. Each is either its own, or what the folder it is
// in (or the whole workspace) says: the nearest up the tree counts.
//
// - Who can read: a file's is who it is sent to (its space): everyone, only
//   you (0687), or people and groups, always with you; whoever may change
//   it says, and once it has readers of its own, whoever chose them or the owner
//   (0110). A folder's is who reads what is made in it, and its files that
//   followed it; the workspace's admins say. The owner reads everything
//   (0110), and the dialog says so; the workspace's servers, which work for
//   the owner, too, unnamed. A group's readers are its admins' to say.
// - Who can change: its own (only you, or people, groups, admins), or as its
//   folder says; the workspace's admins say. Anyone else sees who can, and why.
//   Only someone who reads it has it to change (0775): where fewer than everyone
//   read it, "anyone" is anyone who can read it, and those named who can't are
//   left out of who can change it now.
// The dialog says little (0876): a choice with no rule of its own is named by
// whom the rule above comes to ("Everyone in the workspace", "Ada and editors"),
// with where it is said as a note; what choosing readers does is said only once
// fewer than everyone are chosen.
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import type { HostApi, PeopleInfo, PermissionsInfo, RulesInfo } from './api.js';
import { changersInFact, permissionNamer } from './permissionNames.js';
import { S } from './strings.js';
import ErrorBanner from './ErrorBanner.vue';
import ModalDialog from './ModalDialog.vue';

const props = defineProps<{ api: HostApi; path: string; name: string }>();
const emit = defineEmits<{ close: []; saved: [what: string] }>();

const people = shallowRef<PeopleInfo | null>(null);
const groups = shallowRef<RulesInfo['groups']>([]);
const info = shallowRef<PermissionsInfo | null>(null);
/** Sealed (0073, steps 2b and 5): whom this file's audience proposes, waiting for a reader's yes. */
const proposed = shallowRef<string[]>([]);
/** Whether they are yours to say yes or no to: you read it. */
const asked = ref(false);
const loaded = ref(false);
const busy = ref(false);
const error = shallowRef<unknown>(null);
const me = computed(() => people.value?.people.find((p) => p.you)?.id ?? null);
const folder = computed(() => !!info.value?.folder);
const everything = computed(() => props.path === '');

/** 'all': a file read by everyone, or (a folder's, or changing) as the folder above says; 'me': only you; 'chosen'. */
type Mode = 'all' | 'me' | 'chosen';
const read = ref<{ mode: Mode; chosen: string[] }>({ mode: 'all', chosen: [] });
const write = ref<{ mode: Mode; chosen: string[] }>({ mode: 'all', chosen: [] });
let readWas = '';
let writeWas = '';
const key = (x: { mode: Mode; chosen: string[] }) => `${x.mode}:${[...x.chosen].sort().join(',')}`;
const modeOf = (list: string[] | null) => (!list ? { mode: 'all' as Mode, chosen: [] } : list.length === 1 && list[0] === me.value ? { mode: 'me' as Mode, chosen: [] } : { mode: 'chosen' as Mode, chosen: list });
/** Who reads it: everyone (as above), only you (0687: a private file, offered as for who changes it), or those chosen. */
const readModeOf = modeOf;

onMounted(async () => {
  try {
    const [peers, r, p] = await Promise.all([props.api.peers(), props.api.rules(), props.api.permissions(props.path)]);
    people.value = peers.enabled ? peers.people ?? null : null;
    groups.value = r.groups;
    info.value = p;
    if (people.value?.sealed && !p.folder) {
      const readers = (await props.api.access(props.path)).readers;
      proposed.value = readers?.proposed ?? [];
      asked.value = !!readers?.asked;
    }
    read.value = readModeOf(p.folder ? p.own?.read ?? null : p.readers);
    write.value = modeOf(p.own?.write ?? null);
    readWas = key(read.value);
    writeWas = key(write.value);
  } catch (e) {
    error.value = e;
  } finally {
    loaded.value = true;
  }
});

// A file is always read by whoever says who reads it: no one makes a file they cannot read themselves.
watch([() => read.value.mode, me], () => {
  if (!folder.value && read.value.mode === 'chosen' && me.value && !read.value.chosen.includes(me.value)) read.value.chosen = [me.value, ...read.value.chosen];
});

/** The group of the people chosen to change the workspace, as a permission names it (0508); null where there are none. */
const changersEntry = computed(() => (people.value?.changers === 'chosen' && people.value.changersGroup ? `group:${people.value.changersGroup}` : null));
const namer = computed(() => permissionNamer(people.value));
const nameOf = (w: string) => namer.value(w);
/** Who can be chosen: groups first (they last as people come and go), then the admins, then people. */
const choices = computed(() => [
  ...groups.value.filter((g) => g.entries.length || `group:${g.name}` === changersEntry.value).map((g) => ({ value: `group:${g.name}`, label: nameOf(`group:${g.name}`), group: true })),
  { value: 'admins', label: S.permissions.admins, group: true },
  // The owner as such, in a sealed workspace (0073, step 5): whoever has the role.
  ...(people.value?.sealed ? [{ value: 'owner', label: S.permissions.theOwner, group: true }] : []),
  ...(people.value?.people ?? []).map((p) => ({ value: p.id, label: nameOf(p.id), group: false })),
]);

/** Fewer than everyone read it, as chosen here (or, a folder's, as the folder above says): only they have it to change (0775). */
const readLimited = computed(() => !everything.value && (read.value.mode !== 'all' || (folder.value && !!info.value?.fromAbove.read)));
/** With no rule of its own (0876): whom the rule above comes to, as the choice's name, and where it is said, as a note. */
const writeFromAbove = computed(() => {
  const rule = info.value?.fromAbove.write;
  if (rule) return { who: S.permissions.who(rule.by.map(nameOf)), from: S.permissions.asSays(rule.path) };
  return { who: readLimited.value ? S.permissions.everyoneReading : S.readers.everyone, from: '' };
});
const readFromAbove = computed(() => {
  const rule = info.value?.fromAbove.read;
  return rule ? { who: S.permissions.who(rule.audience.map(nameOf)), from: S.permissions.asSays(rule.path) } : { who: S.readers.everyone, from: '' };
});
const canRead = computed(() => (folder.value ? !!info.value?.admin : !!info.value?.canWrite) && !everything.value && !info.value?.readersLocked);
/**
 * Who reads everything besides (0110): the owner (and the workspace's servers, which work for the owner: not named).
 * Sealed (0073, step 5): no one, or the owner by the workspace's rule.
 */
const youOwn = computed(() => !!people.value?.owner && people.value.owner === me.value);
const readsEverything = computed(() => (people.value?.sealed ? S.readers.readsSealed(youOwn.value, people.value.sealed.ownerReads) : S.readers.readsEverything(youOwn.value)));
/** Only you, as reading it: with the owner where they read everything (0110) and it is not theirs. */
const onlyYouRead = computed(() => (youOwn.value || (people.value?.sealed && !people.value.sealed.ownerReads) ? S.readers.onlyMe : S.readers.onlyMeAndOwner));

/** Kept from the servers, in a workspace not sealed (0938), as chosen here: every private file by the setting; else what is sealed already, as it is. */
const encrypted = computed(() => !people.value?.sealed && readLimited.value && (!!people.value?.privateSealed?.on || (!!info.value?.sealed && key(read.value) === readWas)));
/** What choosing readers does (0876). */
const readAbout = computed(() => (folder.value
  ? (people.value?.sealed ? S.permissions.folderReadAboutSealed : encrypted.value ? S.permissions.folderReadAboutEncrypted : S.permissions.folderReadAbout)
  : (people.value?.sealed ? S.readers.aboutSealed : encrypted.value ? S.readers.aboutEncrypted : S.readers.about)));
/** Read by everyone until now, and about to be encrypted: what was plain stays so (0938). */
const narrowed = computed(() => encrypted.value && readWas === 'all:' && read.value.mode !== 'all' && !(folder.value && info.value?.fromAbove.read));

async function answer(yes: boolean) {
  busy.value = true;
  error.value = null;
  try {
    const now = yes ? await props.api.agreeToReaders(props.path) : await props.api.declineReaders(props.path);
    proposed.value = now.readers?.proposed ?? [];
    asked.value = !!now.readers?.asked;
    info.value = await props.api.permissions(props.path);
    read.value = readModeOf(info.value.readers);
    readWas = key(read.value);
  } catch (e) {
    error.value = e;
  } finally {
    busy.value = false;
  }
}
const canRule = computed(() => !!info.value?.admin);
/** Who can change it now, for someone who may not say: in fact, of those who read it (0775). */
const writersNow = computed(() => {
  const p = info.value;
  if (!p) return '';
  const rule = p.own?.write ? { path: props.path, by: p.own.write } : p.fromAbove.write;
  const writers = changersInFact(rule?.by ?? null, folder.value ? null : p.readers, people.value);
  if (writers && !writers.length) return S.permissions.noOne;
  return rule && writers ? S.permissions.fromRule(rule.path, writers.map(nameOf)) : `${writeFromAbove.value.who} ${writeFromAbove.value.from}`.trim();
});

/** People who could change it but not read it (as chosen here): to say so before saving. */
const cannotRead = computed(() => {
  if (read.value.mode === 'all' || write.value.mode === 'all') return [];
  const readers = new Set(read.value.mode === 'me' ? [me.value] : read.value.chosen);
  const writers = write.value.mode === 'me' ? [me.value!] : write.value.chosen;
  return writers.filter((w) => w && !readers.has(w) && !w.startsWith('group:') && w !== 'admins');
});

async function save() {
  const you = me.value;
  if (!you) return;
  const change: { write?: string[] | null; read?: string[] | null } = {};
  if (canRule.value && key(write.value) !== writeWas) {
    if (write.value.mode === 'chosen' && !write.value.chosen.length) {
      error.value = new Error(S.permissions.chooseSomeone);
      return;
    }
    change.write = write.value.mode === 'all' ? null : write.value.mode === 'me' ? [you] : [...new Set(write.value.chosen)];
  }
  if (canRead.value && key(read.value) !== readWas) {
    // You alone (0687): kept out of the owner's file list, though the owner reads it (0110).
    const chosen = read.value.mode === 'me' ? [you] : [...new Set(folder.value ? read.value.chosen : [you, ...read.value.chosen])];
    if (read.value.mode === 'chosen' && !chosen.length) {
      error.value = new Error(S.permissions.chooseSomeone);
      return;
    }
    change.read = read.value.mode === 'all' ? null : chosen;
  }
  if (!('write' in change) && !('read' in change)) {
    emit('saved', S.permissions.unchanged);
    return;
  }
  busy.value = true;
  error.value = null;
  try {
    await props.api.setPermissions(props.path, change);
    emit('saved', S.permissions.saved);
  } catch (e) {
    error.value = e;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <ModalDialog labelledby="permissions-title" @escape="emit('close')" @backdrop="emit('close')">
    <form class="modal naming readers permissions" data-testid="permissions-dialog" @submit.prevent="save">
      <h2 id="permissions-title">{{ everything ? S.permissions.titleEverything : folder ? S.permissions.titleFolder(name) : S.permissions.title(name) }}</h2>
      <p v-if="loaded && !people?.founded" class="naming-hint">{{ S.readers.notShared }}</p>
      <template v-if="people && info">
        <fieldset v-if="!everything" class="permissions-part" :disabled="!canRead" data-testid="permissions-read">
          <legend>{{ S.permissions.read }}</legend>
          <!-- A folder's first choice is what the folder above says (0876): those people, and where it is said. -->
          <label class="check"><input v-model="read.mode" type="radio" value="all" data-testid="read-everyone"> {{ folder ? readFromAbove.who : S.readers.everyone }} <span v-if="folder && readFromAbove.from" class="muted">{{ readFromAbove.from }}</span></label>
          <label class="check"><input v-model="read.mode" type="radio" value="me" data-testid="read-me"> {{ onlyYouRead }}</label>
          <label class="check"><input v-model="read.mode" type="radio" value="chosen" data-testid="read-chosen"> {{ S.readers.chosen }}</label>
          <div v-if="read.mode === 'chosen'" class="readers-who">
            <label v-for="c in choices" :key="c.value" class="check">
              <input v-model="read.chosen" type="checkbox" :value="c.value" :disabled="!folder && c.value === me" :data-testid="`read-${c.group ? 'group' : 'person'}:${c.label.replace(S.permissions.you, '')}`"> {{ c.label }}
            </label>
            <p class="naming-hint" data-testid="groups-about">{{ S.readers.groupsAbout }}</p>
          </div>
          <!-- What choosing readers does, said once fewer than everyone are chosen (0876). -->
          <p v-if="read.mode !== 'all' && canRead" class="naming-hint" data-testid="read-about">{{ readAbout }}</p>
          <p v-if="narrowed && canRead" class="naming-hint" data-testid="read-narrowed">{{ folder ? S.readers.folderNarrowed : S.readers.narrowed }}</p>
          <p v-if="info.readersLocked" class="naming-hint" data-testid="readers-locked">{{ S.readers.locked }}</p>
          <p v-else-if="!folder && !canRead" class="naming-hint">{{ S.permissions.readOnlyRead }}</p>
          <p class="naming-hint" data-testid="reads-everything">{{ readsEverything }}</p>
        </fieldset>
        <div v-if="proposed.length" class="permissions-part" data-testid="permissions-proposed">
          <p class="naming-hint">{{ S.readers.proposed(proposed.map(nameOf).join(', ')) }}</p>
          <div v-if="asked" class="menu-actions">
            <button type="button" :disabled="busy" data-testid="proposed-yes" @click="answer(true)">{{ S.readers.proposedYes }}</button>
            <button type="button" :disabled="busy" data-testid="proposed-no" @click="answer(false)">{{ S.readers.proposedNo }}</button>
          </div>
        </div>

        <fieldset class="permissions-part" data-testid="permissions-write">
          <legend>{{ S.permissions.write }}</legend>
          <template v-if="canRule">
            <!-- No rule of its own: the people its folder's or the workspace's rule comes to, and where it is said (0876). -->
            <label class="check"><input v-model="write.mode" type="radio" value="all" data-testid="write-inherit"> {{ everything ? S.permissions.anyoneChoice : writeFromAbove.who }} <span v-if="!everything && writeFromAbove.from" class="muted">{{ writeFromAbove.from }}</span></label>
            <label class="check"><input v-model="write.mode" type="radio" value="me" data-testid="write-me"> {{ S.readers.onlyMe }}</label>
            <label class="check"><input v-model="write.mode" type="radio" value="chosen" data-testid="write-chosen"> {{ S.readers.chosen }}</label>
            <div v-if="write.mode === 'chosen'" class="readers-who">
              <label v-for="c in choices" :key="c.value" class="check">
                <input v-model="write.chosen" type="checkbox" :value="c.value" :data-testid="`write-${c.group ? 'group' : 'person'}:${c.label.replace(S.permissions.you, '')}`"> {{ c.label }}
              </label>
            </div>
          </template>
          <template v-else>
            <p class="naming-hint" data-testid="writers-now">{{ writersNow }}</p>
            <p class="naming-hint">{{ S.permissions.adminsSay }}</p>
          </template>
        </fieldset>
        <p v-if="cannotRead.length" class="naming-hint warn" data-testid="permissions-contradiction">{{ S.permissions.cannotRead(cannotRead.map(nameOf)) }}</p>
      </template>
      <ErrorBanner v-if="error" :error="error" inline class="naming-error" />
      <div class="modal-actions">
        <button type="button" @click="emit('close')">{{ S.common.cancel }}</button>
        <button v-if="people?.founded && (canRead || canRule)" type="submit" class="primary" :disabled="busy" data-testid="permissions-save">{{ S.readers.save }}</button>
      </div>
    </form>
  </ModalDialog>
</template>
