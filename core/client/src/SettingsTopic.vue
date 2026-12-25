<script setup lang="ts">
// A topic of Settings (1009): components' settings by what they are about, for someone who looks for that and not for
// the component bringing it. The page, its order and its cards' headings are the core's, what is in a card its
// component's, each saying which (1027: SettingsCard, on its page too). One that serves another and has only a key is in
// that one's card. A component not in use leaves one line, with the switch it has in Components. Editor has the core's way
// documents open too, for each format whose editor does something (0662, 1019), and at its foot the way to the theme;
// Connections, to your servers.
// Drawn only: SettingsComponents says what.
import { computed, nextTick, ref, watch } from 'vue';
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
}>();
const emit = defineEmits<{ open: [id: string]; you: [] }>();
const T = S.components.topic;
const parts = computed(() => [
  ...props.first.map((card) => ({ key: card.id, card })),
  ...(props.formats.length ? [{ key: 'opens-as', card: null }] : []),
  ...props.rest.map((card) => ({ key: card.id, card })),
]);

// At a component's card, asked for by its settings' place (0183): in view once the page is drawn.
const root = ref<HTMLElement | null>(null);
watch(() => props.at, async (at) => {
  if (!at) return;
  await nextTick();
  await nextTick();
  const card = [...props.first, ...props.rest].find((c) => c.components.includes(at.id));
  const found = (id: string) => root.value?.querySelector<HTMLElement>(`[data-card="${CSS.escape(id)}"]`);
  const el = found(at.id) ?? (card && found(card.id));
  el?.scrollIntoView({ block: 'nearest' });
  // One asked for its key, which is in another's card: ready to be typed.
  if (el?.classList.contains('topic-part')) el.querySelector<HTMLElement>('form input')?.focus({ preventScroll: true });
}, { immediate: true });
</script>

<template>
  <div ref="root" class="settings-topic" :data-testid="`settings-topic-${topic}`">
    <template v-for="p in parts" :key="p.key">
      <OpensAsCard v-if="!p.card" :formats="formats" :places="opensAsPlaces" />
      <SettingsCard v-else :card="p.card" from :api="api" :can-connect="canConnect" :kept-on-server="keptOnServer" @open="(id) => emit('open', id)">
        <template #computer="{ id }"><slot name="computer" :id="id" /></template>
      </SettingsCard>
    </template>
    <!-- What is the core's stays where it is (1008), with the way there. -->
    <p v-if="topic === 'editor'" class="pref-note topic-elsewhere">{{ T.themeIn }} <button type="button" class="link" data-testid="topic-theme" @click="emit('you')">{{ S.sections.you }}</button>.</p>
    <p v-if="topic === 'connections'" class="pref-note topic-elsewhere">{{ T.serversIn }} <button type="button" class="link" data-testid="topic-servers" @click="emit('you')">{{ S.sections.you }}</button>.</p>
  </div>
</template>
