<script setup lang="ts">
// A pane's tabs (0178, 0192), along its top: each what it shows, by its title and its icon (its own, 0413, else its type's); the one shown
// marked. Pressed, it is shown; its × or a middle click closes it; its right-click menu has the rest. Dragged, a tab
// moves among these, to the other pane's, or to a new pane beside (paneDrops.ts). On reka-ui's tabs (0353): ← and →,
// Home and End go between them, showing each; Delete closes one, Shift+F10 opens its menu. At the
// right, while there is one pane, the button that opens one beside. Where one pane is seen at a time (0343: a phone,
// a narrow window), none beside: ＋, a file opened in a new tab, and, with two panes, the other one shown.
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue';
import { TabsList, TabsRoot, TabsTrigger } from 'reka-ui';
import type { FileIcon as Icon } from '@kuraa-writer/kernel';
import DocIcon from '@kuraa-writer/feature-ui/DocIcon.vue';
import type { PaneDrops } from './paneDrops.js';
import { S } from './strings.js';

/** A tab, as the strip draws it. */
export interface ShownTab {
  id: string;
  title: string;
  /** Where it is: a file's path, a folder's. */
  where: string;
  icon?: Icon;
  /** A document's own icon (0413), drawn in place of its type's. */
  docIcon?: string;
}

const props = defineProps<{
  group: string;
  tabs: ShownTab[];
  shown: string | null;
  /** The active pane's. */
  active: boolean;
  drops: PaneDrops;
  /** Whether a pane may be opened beside (there is one pane). */
  beside: boolean;
  /** One pane seen at a time (0343): ＋ for a new tab, and the other pane, where there is one, instead of beside. */
  narrow?: boolean;
  /** There is another pane (not seen, while narrow). */
  others?: boolean;
}>();
const emit = defineEmits<{
  show: [tab: string];
  close: [tab: string];
  menu: [tab: string, at: { x: number; y: number }];
  beside: [];
  /** ＋: a new document in a new tab (0352). */
  add: [];
  /** ＋ held (or right-clicked): a document chosen to open in a new tab. */
  pick: [];
  other: [];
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

/** The keys reka-ui's tabs leave: Delete closes the tab, Shift+F10 opens its menu. */
function onKey(e: KeyboardEvent, i: number) {
  if (e.key === 'Delete' || e.key === 'Backspace') {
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
  <!-- A tab is shown as it is pressed (a browser's tabs are) or reached by the keys; tapped, by its click. -->
  <TabsRoot :class="['tab-strip', { active }]" data-testid="tab-strip" :model-value="shown ?? undefined" @update:model-value="(id) => emit('show', String(id))">
    <TabsList as-child loop :aria-label="S.panes.tabs">
      <div ref="strip" class="tab-strip-tabs" @dblclick.self="beside && emit('beside')">
        <TabsTrigger v-for="(t, i) in tabs" :key="t.id" :value="t.id" as-child>
          <div
            :data-tab="t.id"
            :class="['tab', { shown: t.id === shown }]"
            :title="t.where"
            :data-testid="`tab:${t.where}`"
            @click="emit('show', t.id)"
            @auxclick.prevent="(e) => e.button === 1 && emit('close', t.id)"
            @mousedown="(e) => e.button === 1 && e.preventDefault()"
            @pointerdown="(e) => ((e.currentTarget as HTMLElement).dataset.pointed = '')"
            @blur="(e: FocusEvent) => delete (e.currentTarget as HTMLElement).dataset.pointed"
            @contextmenu.prevent="(e) => emit('menu', t.id, { x: e.clientX, y: e.clientY })"
            @keydown="onKey($event, i)"
          >
            <DocIcon :icon="t.docIcon" :fallback="t.icon" />
            <span class="tab-title">{{ t.title }}</span>
            <button
              type="button"
              class="tab-close"
              tabindex="-1"
              :title="S.panes.close(t.title)"
              :aria-label="S.panes.close(t.title)"
              data-testid="tab-close"
              @mousedown.stop
              @click.stop="emit('close', t.id)"
            >×</button>
          </div>
        </TabsTrigger>
      </div>
    </TabsList>
    <template v-if="narrow">
      <button
        v-if="others"
        type="button"
        class="tab-strip-split"
        :title="S.panes.otherPane"
        :aria-label="S.panes.otherPane"
        data-testid="pane-other"
        @click="emit('other')"
      ><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="2" y="2.75" width="12" height="10.5" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.2" /><path d="M8 2.75v10.5" stroke="currentColor" stroke-width="1.2" /><path d="M8 2.75h4.5a1.5 1.5 0 0 1 1.5 1.5v7.5a1.5 1.5 0 0 1-1.5 1.5H8z" fill="currentColor" opacity="0.35" /></svg></button>
      <button
        type="button"
        class="tab-strip-split"
        :title="S.panes.newDocumentTabTitle"
        :aria-label="S.panes.newDocumentTab"
        data-testid="tab-new"
        @click="emit('add')"
        @contextmenu.prevent="emit('pick')"
      ><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" /></svg></button>
    </template>
    <button
      v-else-if="beside"
      type="button"
      class="tab-strip-split"
      :title="S.panes.beside"
      :aria-label="S.panes.openBeside"
      data-testid="pane-beside"
      @click="emit('beside')"
    ><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="2" y="2.75" width="12" height="10.5" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.2" /><path d="M8 2.75v10.5" stroke="currentColor" stroke-width="1.2" /></svg></button>
  </TabsRoot>
</template>
