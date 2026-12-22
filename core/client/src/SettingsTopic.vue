<script setup lang="ts">
// A topic of Settings (1009): components' settings by what they are about, for someone who looks for that and not for
// the component bringing it. The page, its order and its cards' headings are the core's, what is in a card its
// component's. A component not in use leaves one line, with the switch it has in Components. Editor has the core's
// formatting as you type too, for each format whose editor does something (0662), and at its foot the way to the theme.
// Drawn only: SettingsComponents says what.
import { computed, nextTick, ref, watch } from 'vue';
import type { SettingsTopic } from '@kuraa-writer/feature-kit';
import type { FormattingFormat, FormattingPlace, TopicCard } from './settingsPanels.js';
import ComponentPanel from './ComponentPanel.vue';
import HelpTip from './HelpTip.vue';
import PlaceMenu from './PlaceMenu.vue';
import { S } from './strings.js';

const props = defineProps<{
  topic: SettingsTopic;
  /** In order: those before formatting as you type, and those after. */
  first: TopicCard[];
  rest: TopicCard[];
  formats: FormattingFormat[];
  formattingPlaces: FormattingPlace[];
  /** The card to show at once, where one was asked for: a new object each time. */
  at: { id: string } | null;
}>();
const emit = defineEmits<{ open: [id: string]; you: [] }>();
const T = S.components.topic;
const checked = (e: Event) => (e.target as HTMLInputElement).checked;

const chosen = ref<string | null>(null);
const place = computed(() => props.formattingPlaces.find((p) => p.key === chosen.value) ?? props.formattingPlaces[0] ?? null);
const parts = computed(() => [
  ...props.first.map((card) => ({ key: card.id, card })),
  ...(props.formats.length && place.value ? [{ key: 'formatting', card: null }] : []),
  ...props.rest.map((card) => ({ key: card.id, card })),
]);

// At a component's card, asked for by its settings' place (0183): in view once the page is drawn.
const root = ref<HTMLElement | null>(null);
watch(() => props.at, async (at) => {
  if (!at) return;
  await nextTick();
  await nextTick();
  root.value?.querySelector(`[data-card="${CSS.escape(at.id)}"]`)?.scrollIntoView({ block: 'nearest' });
}, { immediate: true });
</script>

<template>
  <div ref="root" class="settings-topic" :data-testid="`settings-topic-${topic}`">
    <template v-for="p in parts" :key="p.key">
      <!-- Formatting as you type, for each format (0201, 0662). -->
      <section v-if="!p.card" class="settings-part" data-card="formatting" data-testid="topic-card-formatting">
        <h4>{{ T.formatting }}<HelpTip :text="T.formattingAbout" :about="T.formatting" /></h4>
        <PlaceMenu v-if="formattingPlaces.length > 1" of="formatting" :title="T.formatting" :places="formattingPlaces" :at="place!" @choose="(key) => (chosen = key)" />
        <div class="topic-formats">
          <label v-for="f in formats" :key="f.id" class="pref-check">
            <input type="checkbox" :checked="place!.on(f.id)" :indeterminate="place!.mixed(f.id)" :title="place!.mixed(f.id) ? S.components.parts.mixed(f.label) : f.title" :data-testid="`editor-${f.id}`" @change="place!.toggle(f.id, checked($event))">
            {{ f.label }}
          </label>
        </div>
      </section>
      <section v-else class="settings-part" :data-card="p.card.id" :data-testid="`topic-card-${p.card.id}`">
        <!-- Off, one line: its name, and its switch, for whoever may turn it on. -->
        <template v-if="p.card.off">
          <div class="topic-off">
            <h4>{{ p.card.title }}<span class="topic-off-said">{{ T.off }}</span></h4>
            <button v-if="p.card.off.turnOn" type="button" :aria-label="T.turnOnLabel(p.card.title)" :data-testid="`topic-turn-on-${p.card.id}`" @click="p.card.off.turnOn()">{{ T.turnOn }}</button>
            <button v-else-if="p.card.off.byPlace" type="button" class="link" :data-testid="`topic-where-on-${p.card.id}`" @click="emit('open', p.card.id)">{{ S.components.page.whereOn }}</button>
          </div>
          <p v-if="p.card.off.why" class="pref-note" :data-testid="`topic-off-why-${p.card.id}`">{{ p.card.off.why }}</p>
        </template>
        <template v-else>
          <h4>{{ p.card.title }}</h4>
          <p v-if="p.card.who" class="pref-note">{{ p.card.who }}</p>
          <ComponentPanel v-for="panel in p.card.panels" :key="panel.key" :panel="panel" :title="p.card.title">
            <h5 v-if="p.card.panels.length > 1">{{ panel.note }}</h5>
          </ComponentPanel>
        </template>
      </section>
    </template>
    <!-- What is the core's stays where it is (1008), with the way there. -->
    <p v-if="topic === 'editor'" class="pref-note topic-elsewhere">{{ T.themeIn }} <button type="button" class="link" data-testid="topic-theme" @click="emit('you')">{{ S.sections.you }}</button>.</p>
  </div>
</template>
