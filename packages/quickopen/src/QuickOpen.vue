<script setup lang="ts">
// Go to a file (⌘P, 0157): a field, and the files its letters match (match.ts), the best first, each by its title or
// name, with where it is; the letters matched marked. ↑ and ↓ choose one, Enter or a click opens it. The dialog is
// the core's (a panel placed as one): Escape or a click outside closes it.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import type { FeaturePanelContext, NavigationFile } from '@kuraa/feature-kit/client';
import FileIcon from '@kuraa/feature-ui/FileIcon.vue';
import { find, parts } from './match.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: FeaturePanelContext }>();

const query = ref('');
const files = shallowRef<NavigationFile[]>(props.ctx.files?.() ?? []);
const chosen = ref(0);
const field = ref<HTMLInputElement | null>(null);
const list = ref<HTMLElement | null>(null);

const stopFiles = props.ctx.onFilesChange?.(() => (files.value = props.ctx.files?.() ?? []));
const stopAsk = props.ctx.onAsk(() => {
  field.value?.focus();
  field.value?.select();
});
onMounted(() => field.value?.focus());
onBeforeUnmount(() => {
  stopFiles?.();
  stopAsk();
});

const listed = computed(() => find(files.value, query.value));
watch(listed, () => (chosen.value = 0));
const iconOf = (path: string) => props.ctx.typeOf(path)?.icon?.(path);

function open(path: string) {
  props.ctx.closePanel('open');
  props.ctx.openFile(path);
}

function move(by: 1 | -1) {
  const n = listed.value.length;
  if (!n) return;
  chosen.value = (chosen.value + by + n) % n;
  void nextTick(() => list.value?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }));
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') move(1);
  else if (e.key === 'ArrowUp') move(-1);
  else if (e.key === 'Enter') {
    const f = listed.value[chosen.value];
    if (f) open(f.path);
  } else return;
  e.preventDefault();
}
</script>

<template>
  <div class="quick-open" data-testid="quick-open">
    <input
      ref="field"
      v-model="query"
      type="text"
      role="combobox"
      aria-expanded="true"
      aria-controls="quick-open-list"
      :aria-activedescendant="listed.length ? `quick-open-${chosen}` : undefined"
      :aria-label="S.field"
      :placeholder="S.placeholder"
      spellcheck="false"
      autocomplete="off"
      data-testid="quick-open-input"
      @keydown="onKey"
    >
    <ol v-if="listed.length" id="quick-open-list" ref="list" class="quick-open-list" role="listbox" :aria-label="S.title">
      <li
        v-for="(f, i) in listed"
        :id="`quick-open-${i}`"
        :key="f.path"
        role="option"
        :aria-selected="i === chosen"
        :class="{ chosen: i === chosen }"
        :data-testid="`quick-open-item:${f.path}`"
        @mousemove="chosen = i"
        @click="open(f.path)"
      >
        <FileIcon :icon="iconOf(f.path)" />
        <span class="quick-open-shown"><template v-for="(p, k) in parts(f.shown, f.shownAt)" :key="k"><mark v-if="p.matched">{{ p.text }}</mark><template v-else>{{ p.text }}</template></template></span>
        <span class="quick-open-where muted"><template v-for="(p, k) in parts(f.where, f.whereAt)" :key="k"><mark v-if="p.matched">{{ p.text }}</mark><template v-else>{{ p.text }}</template></template></span>
      </li>
    </ol>
    <p v-else class="quick-open-empty muted" data-testid="quick-open-empty">{{ query.trim() ? S.nothing(query.trim()) : S.noFiles }}</p>
  </div>
</template>

<style>
/* Always as tall: the core centres its dialogs, so a box that grew and shrank with the list would move the field as letters are typed. */
.quick-open { width: min(600px, 92vw); display: grid; grid-template-rows: auto minmax(0, 1fr); height: min(440px, 70vh); }
.quick-open input { margin: 12px; font-size: 15px; padding: 8px 10px; }
.quick-open-list { list-style: none; margin: 0; padding: 0 6px 8px; overflow: auto; }
.quick-open-list li { display: grid; grid-template-columns: 16px minmax(0, auto) minmax(0, 1fr); align-items: baseline; gap: 8px; padding: 6px 8px; border-radius: 6px; cursor: pointer; }
.quick-open-list li.chosen { background: var(--selected); }
.quick-open-list .file-icon { align-self: center; }
.quick-open-shown { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.quick-open-where { font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.quick-open-list mark { background: none; color: inherit; font-weight: 700; }
.quick-open-empty { margin: 0; padding: 4px 16px 16px; font-size: 13px; }
</style>
