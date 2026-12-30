<script setup lang="ts">
// A topic of Settings (1009): components' settings by what they are about, for someone who looks for that and not for
// the component bringing it. The page, its order and its cards' headings are the core's, what is in a card its
// component's, each saying which (1027: SettingsCard, on its page too). One that serves another and has only a key is in
// that one's card. A component not in use leaves one line, with the switch it has in Components. Editor has the core's way
// documents open too, for each format whose editor does something (0662, 1019), and at its foot the way to the theme;
// Connections, to your servers, and to what is each workspace's alone (1086).
// Drawn only: SettingsComponents says what.
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue';
import type { SettingsTopic } from '@kuraa-writer/feature-kit';
import type { OpensAsPlace, TopicCard } from './settingsPanels.js';
import type { HostApi } from './api.js';
import OpensAsCard from './OpensAsCard.vue';
import SettingsCard from './SettingsCard.vue';
import { S } from './strings.js';

const props = defineProps<{
  topic: SettingsTopic;
  /** In order: those before how documents open, and those after. */
  first: TopicCard[];
  rest: TopicCard[];
  formats: { id: string; label: string }[];
  opensAsPlaces: OpensAsPlace[];
  /** The card to show at once, where one was asked for: a new object each time. */
  at: { id: string } | null;
  api: HostApi;
  /** Credentials are added here, and are kept on a server (CredentialRow's). */
  canConnect: boolean;
  keptOnServer: boolean;
  /** What is each workspace's alone (1086), by its cards' names in Workspace: said at Connections' foot. */
  perWorkspace: string[];
}>();
const emit = defineEmits<{ open: [id: string]; you: []; workspace: [] }>();
const T = S.components.topic;
const parts = computed(() => [
  ...props.first.map((card) => ({ key: card.id, card })),
  ...(props.formats.length ? [{ key: 'opens-as', card: null }] : []),
  ...props.rest.map((card) => ({ key: card.id, card })),
]);

// At a component's card, asked for by its settings' place (0183): in view once the page is drawn.
const root = ref<HTMLElement | null>(null);
const shownCards = useTemplateRef<InstanceType<typeof SettingsCard>[]>('shownCards');
watch(() => props.at, async (at) => {
  if (!at) return;
  await nextTick();
  await nextTick();
  const card = [...props.first, ...props.rest].find((c) => c.components.includes(at.id));
  const found = (id: string) => root.value?.querySelector<HTMLElement>(`[data-card="${CSS.escape(id)}"]`);
  const el = found(at.id) ?? (card && found(card.id));
  el?.scrollIntoView({ block: 'nearest' });
}, { immediate: true });
// One asked for its key: its line opened (1086), ready to be typed, once this computer's keys are known.
let key: string | null = null;
watch([() => props.at, () => [...props.first, ...props.rest].flatMap((c) => [c, ...c.parts]).flatMap((c) => c.keys.map((k) => k.name)).join()], async ([at], [was]) => {
  if (at !== was) key = at?.id ?? null;
  await nextTick();
  if (key && shownCards.value?.some((c) => c.openKey(key!))) key = null;
}, { immediate: true, flush: 'post' });
</script>

<template>
  <div ref="root" class="settings-topic" :data-testid="`settings-topic-${topic}`">
    <template v-for="p in parts" :key="p.key">
      <OpensAsCard v-if="!p.card" :formats="formats" :places="opensAsPlaces" />
      <SettingsCard v-else ref="shownCards" :card="p.card" from :api="api" :can-connect="canConnect" :kept-on-server="keptOnServer" @open="(id) => emit('open', id)">
        <template #computer="{ id }"><slot name="computer" :id="id" /></template>
      </SettingsCard>
    </template>
    <!-- What is the core's stays where it is (1008), with the way there. -->
    <p v-if="topic === 'editor'" class="pref-note topic-elsewhere">{{ T.themeIn }} <button type="button" class="link" data-testid="topic-theme" @click="emit('you')">{{ S.sections.you }}</button>.</p>
    <p v-if="topic === 'connections'" class="pref-note topic-elsewhere">{{ T.serversIn }} <button type="button" class="link" data-testid="topic-servers" @click="emit('you')">{{ S.sections.you }}</button>.<template v-if="perWorkspace.length">{{ ' ' }}{{ T.perWorkspace(perWorkspace) }} <button type="button" class="link" data-testid="topic-workspace" @click="emit('workspace')">{{ S.sections.workspace }}</button>.</template></p>
  </div>
</template>
