<script setup lang="ts">
// What is yours of the open workspace alone, from components (1086: the shell's `open-workspace` panels): its links to
// your sites, your backups of it. In Settings › Workspace, among the core's own, a card for each in use, as a topic's
// are (1009), each saying which component it is from (1027); one with nothing for this workspace is left out, as it says.
import { computed, nextTick, reactive, useTemplateRef, watch } from 'vue';
import type { FeatureStatus, SettingsPanel } from '@kuraa-writer/page-kit';
import type { HostApi } from './api.js';
import type { ActiveFeature } from './features.js';
import { settingsOf } from './pointsInUse.js';
import type { TopicCard } from './settingsPanels.js';
import SettingsCard from './SettingsCard.vue';

const props = defineProps<{
  api: HostApi;
  parts: readonly ActiveFeature[];
  features: readonly FeatureStatus[];
  /** The component whose card to show at once, where one was asked for: a new object each time. */
  at: { id: string } | null;
}>();
const emit = defineEmits<{ open: [id: string] }>();

/** Those that say they have nothing here. */
const left = reactive(new Set<string>());
/** Each drawn by the same function each time, so that it is not drawn again as the section is (0544). */
const mounts = new WeakMap<SettingsPanel, (el: HTMLElement) => () => void>();
function mountOf(panel: SettingsPanel, id: string) {
  let m = mounts.get(panel);
  if (!m) mounts.set(panel, (m = (el) => panel.mount(el, { beside: null, show: (on) => void (on ? left.delete(id) : left.add(id)) })));
  return m;
}
const cards = computed(() => props.parts.flatMap((part): TopicCard[] => {
  const panel = settingsOf(part)['open-workspace'];
  if (!panel) return [];
  const id = part.feature.id;
  return [{
    id, components: [id], title: panel.label, from: { id, label: props.features.find((f) => f.id === id)?.label ?? panel.label }, who: null,
    panels: [{ key: 'open-workspace', feature: id, label: panel.label, note: '', mount: mountOf(panel, id), testid: `workspace-panel-${id}` }],
    keys: [], computer: false, parts: [], off: null,
  }];
}).toSorted((a, b) => a.title.localeCompare(b.title)));

const root = useTemplateRef<HTMLElement>('root');
watch(() => props.at, async (at) => {
  if (!at) return;
  await nextTick();
  await nextTick();
  root.value?.querySelector(`[data-card="${CSS.escape(at.id)}"]`)?.scrollIntoView({ block: 'nearest' });
}, { immediate: true });
</script>

<template>
  <div v-if="cards.length" ref="root" class="settings-topic" data-testid="workspace-cards">
    <SettingsCard v-for="c in cards" v-show="!left.has(c.id)" :key="c.id" :card="c" from :api="api" :can-connect="false" :kept-on-server="false" @open="(id) => emit('open', id)" />
  </div>
</template>
