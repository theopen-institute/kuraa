<script setup lang="ts">
// Files… (0087): with no layout giving navigation, the core's plain list of the
// workspace's files, each by title (or name) with its folder beside it, under
// a filter. Enter or a click opens one; the arrows move; Escape closes. No
// folders to fold, no dragging, no menu: how a file is opened with every
// navigation component off.
//
// reka-ui's Listbox with its filter (0497): focus stays in the filter, a combobox whose active file a screen reader
// hears (aria-activedescendant), and the active row is kept in view as the arrows move.
import { computed, ref, useId, useTemplateRef, watch } from 'vue';
import { ListboxContent, ListboxFilter, ListboxItem, ListboxRoot } from 'reka-ui';
import { isAppPath, KEEP_FILE } from '@kuraa-writer/kernel';
import type { TreeFile } from './api.js';
import { S } from './strings.js';
import { vFocus } from './vue.js';
import ModalDialog from './ModalDialog.vue';

const props = defineProps<{
  files: TreeFile[];
  /** What it is for, where not Files… (0343: a file chosen for a new tab). */
  label?: string;
}>();
const emit = defineEmits<{ open: [path: string]; close: [] }>();

const filter = ref('');
const listId = useId();
/** What reka-ui's list says of its active row, and how it is moved. */
interface Highlights {
  highlightedElement: HTMLElement | null;
  highlightItem(value: string): void;
  highlightFirstItem(): void;
}
const listbox = useTemplateRef<Highlights>('listbox');
const nameOf = (f: TreeFile) => f.title || f.called || f.path.slice(f.path.lastIndexOf('/') + 1);
const folderOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
/** The files the app opens, but its own (and git's placeholder), by name; those the filter's words are all in. */
const shown = computed(() => {
  const words = filter.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return props.files
    .filter((f) => f.type && !isAppPath(f.path) && f.path.slice(f.path.lastIndexOf('/') + 1) !== KEEP_FILE)
    .filter((f) => words.every((w) => `${nameOf(f)} ${f.path}`.toLowerCase().includes(w)))
    .sort((a, b) => nameOf(a).localeCompare(nameOf(b), undefined, { numeric: true, sensitivity: 'base' }) || a.path.localeCompare(b.path));
});

function open(path: string | undefined) {
  if (!path) return;
  emit('open', path);
  emit('close');
}

// Enter opens the active one: the first, as the list fills or the filter changes it. The pointer leaving the list
// leaves none active (reka-ui's way); Enter then opens the one last active, else the first. Not made active again as
// the pointer leaves: a finger lifted leaves it too, before its tap's click, and the list scrolled to the active one
// then would put another under the finger.
let last: string | null = null;
function onHighlight(item: { value: unknown } | undefined) {
  if (item) last = String(item.value);
}
const activeGone = () => !listbox.value?.highlightedElement?.isConnected;
watch(() => shown.value.map((f) => f.path).join('\n'), () => {
  if (activeGone()) listbox.value?.highlightFirstItem();
}, { flush: 'post' });
function onEnter() {
  if (!activeGone()) return;
  open(shown.value.find((f) => f.path === last)?.path ?? shown.value[0]?.path);
}
</script>

<template>
  <ModalDialog :label="label ?? S.fallback.files" @escape="emit('close')" @backdrop="emit('close')">
    <ListboxRoot
      ref="listbox"
      class="modal file-list"
      data-testid="files-list"
      highlight-on-hover
      @highlight="onHighlight"
    >
      <ListboxFilter
        v-model="filter"
        v-focus
        type="search"
        role="combobox"
        aria-expanded="true"
        aria-autocomplete="list"
        :aria-controls="listId"
        :placeholder="S.fallback.filter"
        :aria-label="S.fallback.filter"
        spellcheck="false"
        data-testid="files-filter"
        @keydown.enter="onEnter"
      />
      <ListboxContent :id="listId" as="ul" :aria-label="label ?? S.fallback.files">
        <ListboxItem v-for="f in shown" :key="f.path" :value="f.path" as="li" :data-testid="`files-list:${f.path}`" @select.prevent="open(f.path)">
          <span class="file-list-name">{{ nameOf(f) }}</span>
          <span v-if="folderOf(f.path)" class="muted file-list-folder">{{ folderOf(f.path) }}</span>
        </ListboxItem>
      </ListboxContent>
      <p v-if="!shown.length" class="muted">{{ filter.trim() ? S.fallback.nothing : S.fallback.none }}</p>
    </ListboxRoot>
  </ModalDialog>
</template>
