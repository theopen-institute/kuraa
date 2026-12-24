<script setup lang="ts">
// A topic of Settings (1009): components' settings by what they are about, for someone who looks for that and not for
// the component bringing it. The page, its order and its cards' headings are the core's, what is in a card its
// component's, but for your keys (0298) and what this computer's owner sets (1007), the core's to draw. One that serves
// another and has only a key is in that one's card. A component not in use leaves one line, with the switch it has in Components. Editor has the
// core's way documents open too, for each format whose editor does something (0662, 1019), and at its foot the way to the theme; Connections, to your servers.
// Drawn only: SettingsComponents says what.
import { computed, nextTick, ref, watch } from 'vue';
import type { SettingsTopic } from '@kuraa-writer/feature-kit';
import type { OpensAsPlace, TopicCard } from './settingsPanels.js';
import type { HostApi } from './api.js';
import ComponentPanel from './ComponentPanel.vue';
import CredentialRow from './CredentialRow.vue';
import HelpTip from './HelpTip.vue';
import PlaceMenu from './PlaceMenu.vue';
import { S } from './strings.js';
import TopicOff from './TopicOff.vue';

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
const value = (e: Event) => (e.target as HTMLSelectElement).value;

const chosen = ref<string | null>(null);
const place = computed(() => props.opensAsPlaces.find((p) => p.key === chosen.value) ?? props.opensAsPlaces[0] ?? null);
const parts = computed(() => [
  ...props.first.map((card) => ({ key: card.id, card })),
  ...(props.formats.length && place.value ? [{ key: 'opens-as', card: null }] : []),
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
      <!-- How documents open, for each format (0662, 1019): set otherwise somewhere, neither, until one is chosen for everywhere. -->
      <section v-if="!p.card" class="settings-part" data-card="opens-as" data-testid="topic-card-opens-as">
        <h4>{{ T.opensAs }}<HelpTip :text="T.opensAsAbout" :about="T.opensAs" /></h4>
        <PlaceMenu v-if="opensAsPlaces.length > 1" of="opens-as" :title="T.opensAs" :places="opensAsPlaces" :at="place!" @choose="(key) => (chosen = key)" />
        <div class="topic-formats">
          <label v-for="f in formats" :key="f.id">
            <span>{{ f.label }}</span>
            <select :value="place!.mixed(f.id) ? '' : place!.formatted(f.id) ? 'text' : 'source'" :data-testid="`opens-as-${f.id}`" @change="place!.choose(f.id, value($event) === 'text')">
              <option v-if="place!.mixed(f.id)" value="" disabled>{{ T.opensMixed }}</option>
              <option value="text">{{ T.opensText }}</option>
              <option value="source">{{ T.opensSource }}</option>
            </select>
          </label>
        </div>
      </section>
      <section v-else class="settings-part" :data-card="p.card.id" :data-testid="`topic-card-${p.card.id}`">
        <!-- Off, one line: its name, and its switch, for whoever may turn it on. -->
        <TopicOff v-if="p.card.off" :id="p.card.id" :title="p.card.title" :off="p.card.off" @open="emit('open', p.card.id)" />
        <template v-else>
          <h4>{{ p.card.title }}</h4>
          <p v-if="p.card.who" class="pref-note">{{ p.card.who }}</p>
        </template>
        <slot v-if="p.card.computer" name="computer" :id="p.card.components[0]!" />
        <ComponentPanel v-for="panel in p.card.panels" :key="panel.key" :panel="panel" :title="p.card.title">
          <h5 v-if="p.card.panels.length > 1">{{ panel.note }}</h5>
        </ComponentPanel>
        <CredentialRow v-for="c in p.card.keys" :key="c.name" :api="api" :view="c" :can-connect="canConnect" :kept-on-server="keptOnServer" />
        <!-- What serves it and has only a key: its key, or that it is off. -->
        <div v-for="part in p.card.parts" :key="part.id" class="topic-part" :data-card="part.id" :data-testid="`topic-card-${part.id}`">
          <TopicOff v-if="part.off" :id="part.id" :title="part.title" :off="part.off" @open="emit('open', part.id)" />
          <CredentialRow v-for="c in part.keys" :key="c.name" :api="api" :view="c" :can-connect="canConnect" :kept-on-server="keptOnServer" />
        </div>
      </section>
    </template>
    <!-- What is the core's stays where it is (1008), with the way there. -->
    <p v-if="topic === 'editor'" class="pref-note topic-elsewhere">{{ T.themeIn }} <button type="button" class="link" data-testid="topic-theme" @click="emit('you')">{{ S.sections.you }}</button>.</p>
    <p v-if="topic === 'connections'" class="pref-note topic-elsewhere">{{ T.serversIn }} <button type="button" class="link" data-testid="topic-servers" @click="emit('you')">{{ S.sections.you }}</button>.</p>
  </div>
</template>
