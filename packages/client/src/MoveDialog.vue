<script setup lang="ts">
// Move to… (0312): a file or folder moved into a folder chosen from the workspace's, as a drag onto it moves it, for
// whoever does not drag (a finger on a phone, the keyboard). The top level first, then each folder under its parent,
// indented; a filter when there are many, which shows each folder by its whole path. The folder it is in now is shown,
// not offered; a folder is not offered inside itself. Chosen, it is moved: one press, as a drop is one.
import { computed, ref } from 'vue';
import { S } from './strings.js';
import ModalDialog from './ModalDialog.vue';

const props = defineProps<{
  /** What is moved: a file's path, or a folder's (no `/` at its end). */
  from: string;
  /** How it is called (a document's title, else its name). */
  name: string;
  /** Every folder of the workspace, by its path. */
  folders: string[];
}>();
const emit = defineEmits<{ chosen: [folder: string]; cancel: [] }>();

/** Where a filter is offered: more folders than a screen shows at once. */
const FILTER_FROM = 9;

const here = props.from.includes('/') ? props.from.slice(0, props.from.lastIndexOf('/')) : '';
const typed = ref('');
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
const depthOf = (p: string) => (p ? p.split('/').length : 0);

/** The folders it may go into, the top level ('') first: not itself, nor one inside it. */
const places = computed(() => {
  const inside = (f: string) => f === props.from || f.startsWith(`${props.from}/`);
  const all = ['', ...[...props.folders].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true }))];
  const want = typed.value.trim().toLowerCase();
  return all.filter((f) => !inside(f) && (!want || (f ? f.toLowerCase().includes(want) : S.moveTo.top.toLowerCase().includes(want))));
});
const filtering = computed(() => !!typed.value.trim());
</script>

<template>
  <ModalDialog labelledby="move-to-title" @escape="emit('cancel')" @backdrop="emit('cancel')">
    <form class="modal move-to" data-testid="move-to" @submit.prevent="filtering && places[0] !== undefined && places[0] !== here && emit('chosen', places[0])">
      <h2 id="move-to-title">{{ S.moveTo.title(name) }}</h2>
      <label v-if="folders.length >= FILTER_FROM" class="field">
        <span class="sr-only">{{ S.moveTo.filter }}</span>
        <input v-model="typed" type="search" :placeholder="S.moveTo.filter" spellcheck="false" autocomplete="off" data-testid="move-to-filter">
      </label>
      <ul class="move-to-list" :aria-label="S.moveTo.folders">
        <li v-for="f in places" :key="f">
          <button
            type="button"
            :disabled="f === here"
            :style="filtering ? undefined : { paddingLeft: `calc(${depthOf(f)} * 14px + 10px)` }"
            :title="f || S.moveTo.top"
            :data-testid="`move-to:${f}`"
            @click="emit('chosen', f)"
          >
            <span class="move-to-name">{{ f ? (filtering ? f : nameOf(f)) : S.moveTo.top }}</span>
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
.move-to-list button { display: flex; align-items: baseline; gap: var(--sp-8); width: 100%; min-height: 34px; padding: var(--sp-6) var(--sp-10); border: 0; border-radius: 0; background: none; color: var(--text); text-align: left; }
.move-to-list button:hover:not(:disabled), .move-to-list button:focus-visible { background: var(--selected); outline: none; }
.move-to-list button:disabled { color: var(--muted); }
.move-to-list li + li button { border-top: 1px solid var(--border); }
.move-to-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.move-to-here { flex: none; color: var(--muted); font-size: var(--fs-12); }
.move-to-list .muted { padding: var(--sp-8) var(--sp-10); }
.move-to .field { display: block; margin-bottom: 8px; }
.move-to .field input { width: 100%; }
@media (pointer: coarse) {
  .move-to-list button { min-height: 44px; }
}
</style>
