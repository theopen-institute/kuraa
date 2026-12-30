<script setup lang="ts">
// Move to… (0312): a file or folder moved into a folder chosen from the workspace's, as a drag onto it moves it, for
// whoever does not drag (a finger on a phone, the keyboard). The top level first, by the workspace's name (as the
// sidebar has it: a drop on the name moves to the top), then each folder under its parent, indented, each by its icon; a filter when there are many, which shows each folder by its whole path. The folder it is in now is shown,
// not offered; a folder is not offered inside itself. Chosen, it is moved: one press, as a drop is one. Where the host
// has other workspaces, one of them can be chosen first (0393): its folders are offered then, every one.
import { computed, ref, watch } from 'vue';
import { S } from './strings.js';
import ModalDialog from './ModalDialog.vue';
import FileIcon from '@kuraa-writer/feature-ui/FileIcon.vue';

const props = defineProps<{
  /** What is moved: a file's path, or a folder's (no `/` at its end); several chosen together (0150), all into one. */
  from: string[];
  /** How it is called (a document's title, else its name), where it is one. */
  name: string;
  /** Every folder of the workspace, by its path. */
  folders: string[];
  /** Of those, the ones it may not go into (a folder into a set, 0149, which shows only documents). */
  notInto?: string[];
  /** This workspace's name, and the host's others it may go to (0393): none, and none is offered. */
  workspace?: string;
  workspaces?: { id: string; name: string }[];
  /** Every folder of another workspace, by its path. */
  foldersIn?: (id: string) => Promise<string[]>;
}>();
const emit = defineEmits<{ chosen: [folder: string, workspace?: string]; cancel: [] }>();

/** The icons of the rows: the workspace's (its top level), and a folder's, as the file tree draws one closed. */
const WORKSPACE = { paths: ['M1.5 3.5h13v3h-13z', 'M2.5 6.5v6h11v-6', 'M6.5 9h3'] };
const FOLDER = { paths: ['M1.5 12.5v-9h4.25l1.5 1.5h7.25v7.5z'] };

/** Where a filter is offered: more folders than a screen shows at once. */
const FILTER_FROM = 9;

/** The workspace chosen: '' this one. */
const into = ref('');
/** Its folders, once read (null meanwhile); what it was, if reading them failed. */
const elsewhere = ref<string[] | null>(null);
const failed = ref<string | null>(null);
watch(into, async (id) => {
  elsewhere.value = null;
  failed.value = null;
  if (!id || !props.foldersIn) return;
  try {
    const folders = await props.foldersIn(id);
    if (into.value === id) elsewhere.value = folders;
  } catch (e) {
    if (into.value === id) failed.value = (e as Error).message;
  }
});
const folders = computed(() => (into.value ? elsewhere.value ?? [] : props.folders));
/** The top level's row: the chosen workspace's name. */
const top = computed(() => (into.value ? props.workspaces?.find((w) => w.id === into.value)?.name : props.workspace) || S.app.files);
const folderOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
/** Where it is now, in this workspace only; several, where all of them are, if they are in one folder. */
const here = computed(() => {
  const at = new Set(props.from.map(folderOf));
  return into.value || at.size !== 1 ? null : [...at][0]!;
});
const typed = ref('');
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
const depthOf = (p: string) => (p ? p.split('/').length : 0);

/** The folders it may go into, the top level ('') first: not itself, nor one inside it (nor any moved, nor in one), nor one it may not go into. */
const places = computed(() => {
  const refused = (f: string) => !into.value && [...props.from, ...(props.notInto ?? [])].some((p) => f === p || f.startsWith(`${p}/`));
  const all = ['', ...[...folders.value].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true }))];
  const want = typed.value.trim().toLowerCase();
  return all.filter((f) => !refused(f) && (!want || (f || top.value).toLowerCase().includes(want)));
});
const filtering = computed(() => !!typed.value.trim());
const loading = computed(() => !!into.value && elsewhere.value === null && !failed.value);
const choose = (f: string) => emit('chosen', f, into.value || undefined);
</script>

<template>
  <ModalDialog labelledby="move-to-title" @escape="emit('cancel')" @backdrop="emit('cancel')">
    <form class="modal move-to" data-testid="move-to" @submit.prevent="filtering && !loading && places[0] !== undefined && places[0] !== here && choose(places[0])">
      <h2 id="move-to-title">{{ from.length > 1 ? S.moveTo.titleSeveral(from.length) : S.moveTo.title(name) }}</h2>
      <label v-if="workspaces?.length" class="field">
        <span class="move-to-label">{{ S.moveTo.workspace }}</span>
        <select v-model="into" data-testid="move-to-workspace">
          <option value="">{{ S.moveTo.thisWorkspace(workspace ?? '') }}</option>
          <option v-for="w in workspaces" :key="w.id" :value="w.id">{{ w.name }}</option>
        </select>
      </label>
      <label v-if="folders.length >= FILTER_FROM" class="field">
        <span class="sr-only">{{ S.moveTo.filter }}</span>
        <input v-model="typed" type="search" :placeholder="S.moveTo.filter" spellcheck="false" autocomplete="off" data-testid="move-to-filter">
      </label>
      <p v-if="failed" class="error-line" role="alert">{{ failed }}</p>
      <p v-else-if="loading" class="muted">{{ S.moveTo.loading }}</p>
      <ul v-else class="move-to-list" :aria-label="S.moveTo.folders">
        <li v-for="f in places" :key="f">
          <button
            type="button"
            :disabled="f === here"
            :style="filtering ? undefined : { paddingLeft: `calc(${depthOf(f)} * 14px + 10px)` }"
            :title="f || top"
            :data-testid="`move-to:${f}`"
            @click="choose(f)"
          >
            <FileIcon :icon="f ? FOLDER : WORKSPACE" />
            <span class="move-to-name">{{ f ? (filtering ? f : nameOf(f)) : top }}</span>
            <span v-if="f === here" class="move-to-here">{{ S.moveTo.here }}</span>
          </button>
        </li>
        <li v-if="!places.length" class="muted">{{ S.moveTo.none }}</li>
      </ul>
      <div class="modal-actions">
        <button type="button" @click="emit('cancel')">{{ S.common.cancel }}</button>
      </div>
    </form>
  </ModalDialog>
</template>

<style scoped>
.move-to { width: min(420px, calc(100vw - 32px)); }
.move-to-list { list-style: none; margin: 0 0 12px; padding: 0; max-height: min(50vh, 420px); overflow: auto; border: 1px solid var(--border); border-radius: var(--r-6); }
.move-to-list button { display: flex; align-items: center; gap: var(--sp-8); width: 100%; min-height: 34px; padding: var(--sp-6) var(--sp-10); border: 0; border-radius: 0; background: none; color: var(--text); text-align: left; }
.move-to-list button:hover:not(:disabled), .move-to-list button:focus-visible { background: var(--selected); outline: none; }
.move-to-list button:disabled { color: var(--muted); }
.move-to-list li + li button { border-top: 1px solid var(--border); }
.move-to-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.move-to-list .file-icon { flex: none; }
.move-to-here { flex: none; margin-left: auto; color: var(--muted); font-size: var(--fs-12); }
.move-to-list .muted { padding: var(--sp-8) var(--sp-10); }
.move-to .field { display: block; margin-bottom: 8px; }
.move-to .field input, .move-to .field select { width: 100%; }
.move-to-label { display: block; margin-bottom: var(--sp-4); color: var(--muted); font-size: var(--fs-12); }
@media (pointer: coarse) {
  .move-to-list button { min-height: 44px; }
}
</style>
