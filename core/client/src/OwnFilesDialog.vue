<script setup lang="ts">
// A document's own files (0109, 1109), from its ⋯ menu: the pictures and other files kept with it, which no list of the
// workspace's files shows. Each opens by its name; Remove takes one away for everyone, as any file's Delete does, and
// Undo, here, puts back the last taken.
import { computed, ref } from 'vue';
import { filesFolderOf } from '@kuraa-writer/kernel';
import type { TreeFile } from './api.js';
import ModalDialog from './ModalDialog.vue';
import { S } from './strings.js';

const props = defineProps<{
  /** The document: its path, and what it is called. */
  path: string;
  name: string;
  files: TreeFile[];
  /** Whether this person may change it, and so its files. */
  mayRemove: boolean;
  remove: (path: string) => Promise<void>;
  undo: () => void;
}>();
const emit = defineEmits<{ open: [path: string]; close: [] }>();

const nameOf = (path: string) => path.slice(filesFolderOf(props.path).length + 1);
const busy = ref(false);
/** The one removed last, while it is not back. */
const last = ref<string | null>(null);
const removed = computed(() => (last.value && !props.files.some((f) => f.path === last.value) ? last.value : null));
async function take(path: string) {
  busy.value = true;
  await props.remove(path);
  last.value = path;
  busy.value = false;
}
</script>

<template>
  <ModalDialog labelledby="own-files-title" @escape="emit('close')" @backdrop="emit('close')">
    <div class="modal own-files" data-testid="own-files">
      <h2 id="own-files-title">{{ S.ownFiles.title(name) }}</h2>
      <ul class="own-files-list">
        <li v-for="f in files" :key="f.path" :data-testid="`own-file:${nameOf(f.path)}`">
          <button type="button" class="own-file-name" :title="S.ownFiles.open" @click="emit('open', f.path)">{{ nameOf(f.path) }}</button>
          <button v-if="mayRemove" type="button" :disabled="busy" :aria-label="S.ownFiles.remove(nameOf(f.path))" data-testid="own-file-remove" @click="take(f.path)">{{ S.common.remove }}</button>
        </li>
        <li v-if="!files.length" class="muted">{{ S.ownFiles.none }}</li>
      </ul>
      <p v-if="removed" class="own-files-removed" role="status">{{ S.fileUndo.deleted(nameOf(removed)) }} <button type="button" data-testid="own-file-undo" @click="undo()">{{ S.fileUndo.undo }}</button></p>
      <div class="modal-actions">
        <button type="button" @click="emit('close')">{{ S.common.close }}</button>
      </div>
    </div>
  </ModalDialog>
</template>

<style scoped>
.own-files { width: min(420px, calc(100vw - 32px)); }
.own-files-list { list-style: none; margin: 0 0 12px; padding: 0; max-height: min(50vh, 420px); overflow: auto; }
.own-files-list li { display: flex; align-items: center; gap: var(--sp-8); padding: var(--sp-6) 0; border-bottom: 1px solid var(--border); }
.own-file-name { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; border: 0; padding: 0; background: none; color: var(--text); text-align: left; cursor: pointer; }
.own-files-removed { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-8); margin: 0 0 12px; font-size: var(--fs-13); }
</style>
