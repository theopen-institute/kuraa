<script setup lang="ts">
// A pane's tabs (0178), along its top: each what it shows, by its title and its type's icon; the one shown marked, a
// preview's title in italics. Clicked, it is shown; double-clicked, kept; its × or a middle click closes it; its
// right-click menu has the rest. Dragged, a tab moves among these, to another pane's, or to a new pane at a side of
// one (paneDrops.ts). ← and → go between them. At the right, the button that splits the pane.
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue';
import type { FileIcon as Icon } from '@kuraa/kernel';
import FileIcon from '@kuraa/feature-ui/FileIcon.vue';
import type { PaneDrops } from './paneDrops.js';
import { S } from './strings.js';

/** A tab, as the strip draws it. */
export interface ShownTab {
  id: string;
  title: string;
  /** Where it is: a file's path, a folder's. */
  where: string;
  icon?: Icon;
  preview?: boolean;
}

const props = defineProps<{
  group: string;
  tabs: ShownTab[];
  shown: string | null;
  /** The active pane's. */
  active: boolean;
  drops: PaneDrops;
}>();
const emit = defineEmits<{
  show: [tab: string];
  keep: [tab: string];
  close: [tab: string];
  menu: [tab: string, at: { x: number; y: number }];
  split: [down: boolean];
}>();

const strip = useTemplateRef<HTMLElement>('strip');
const cleanups = new Map<string, () => void>();
let stripCleanup: (() => void) | null = null;
/** Each tab's element made draggable, and a place to drop, once. */
function attach() {
  const el = strip.value;
  if (!el) return;
  const present = new Set<string>();
  el.querySelectorAll<HTMLElement>('[data-tab]').forEach((t) => {
    const id = t.dataset.tab!;
    present.add(id);
    if (cleanups.has(id)) return;
    cleanups.set(id, props.drops.tab(t, () => props.group, () => id, () => props.tabs.findIndex((x) => x.id === id)));
  });
  for (const [id, down] of [...cleanups]) {
    if (present.has(id)) continue;
    down();
    cleanups.delete(id);
  }
}
onMounted(() => {
  if (strip.value) stripCleanup = props.drops.strip(strip.value, () => props.group, () => props.tabs.length);
  attach();
});
watch(() => props.tabs.map((t) => t.id).join('\n'), attach, { flush: 'post' });
onBeforeUnmount(() => {
  stripCleanup?.();
  for (const down of cleanups.values()) down();
});

function onKey(e: KeyboardEvent, i: number) {
  const to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? props.tabs.length - 1 : null;
  if (to !== null) {
    const t = props.tabs[(to + props.tabs.length) % props.tabs.length];
    if (!t) return;
    e.preventDefault();
    emit('show', t.id);
    strip.value?.querySelector<HTMLElement>(`[data-tab="${t.id}"]`)?.focus();
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    emit('keep', props.tabs[i]!.id);
  } else if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    emit('close', props.tabs[i]!.id);
  } else if (e.key === 'F10' && e.shiftKey) {
    e.preventDefault();
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    emit('menu', props.tabs[i]!.id, { x: box.left, y: box.bottom });
  }
}
// The tab shown is in sight.
watch(() => props.shown, (id) => strip.value?.querySelector(`[data-tab="${id}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }), { flush: 'post' });
</script>

<template>
  <div :class="['tab-strip', { active }]" data-testid="tab-strip">
    <div ref="strip" class="tab-strip-tabs" role="tablist" :aria-label="S.panes.tabs" @dblclick.self="emit('split', false)">
      <div
        v-for="(t, i) in tabs"
        :key="t.id"
        :data-tab="t.id"
        :class="['tab', { shown: t.id === shown, preview: t.preview }]"
        role="tab"
        :aria-selected="t.id === shown"
        :tabindex="t.id === shown ? 0 : -1"
        :title="t.preview ? `${t.where}\n${S.panes.preview}` : t.where"
        :data-testid="`tab:${t.where}`"
        @click="emit('show', t.id)"
        @dblclick="emit('keep', t.id)"
        @auxclick.prevent="(e) => e.button === 1 && emit('close', t.id)"
        @mousedown="(e) => e.button === 1 && e.preventDefault()"
        @contextmenu.prevent="(e) => emit('menu', t.id, { x: e.clientX, y: e.clientY })"
        @keydown="onKey($event, i)"
      >
        <FileIcon :icon="t.icon" />
        <span class="tab-title">{{ t.title }}</span>
        <button
          type="button"
          class="tab-close"
          tabindex="-1"
          :title="S.panes.close(t.title)"
          :aria-label="S.panes.close(t.title)"
          data-testid="tab-close"
          @click.stop="emit('close', t.id)"
        >×</button>
      </div>
    </div>
    <button
      type="button"
      class="tab-strip-split"
      :title="S.panes.split"
      :aria-label="S.panes.splitRight"
      data-testid="pane-split"
      @click="(e) => emit('split', e.altKey)"
    ><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="2" y="2.75" width="12" height="10.5" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.2" /><path d="M8 2.75v10.5" stroke="currentColor" stroke-width="1.2" /></svg></button>
  </div>
</template>
