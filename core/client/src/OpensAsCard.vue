<script setup lang="ts">
// How documents open, as formatted text or in the Source view, for each format (0662, 1019): the core's own card, in
// Editor's topic (1009) for every format and on a format's page for that one (1027). Set otherwise somewhere, neither,
// until one is chosen for everywhere.
import { computed, ref } from 'vue';
import type { OpensAsPlace } from './settingsPanels.js';
import HelpTip from './HelpTip.vue';
import PlaceMenu from './PlaceMenu.vue';
import { S } from './strings.js';

const props = defineProps<{ formats: { id: string; label: string }[]; places: OpensAsPlace[] }>();
const T = S.components.topic;
const value = (e: Event) => (e.target as HTMLSelectElement).value;
const chosen = ref<string | null>(null);
const place = computed(() => props.places.find((p) => p.key === chosen.value) ?? props.places[0]!);
</script>

<template>
  <section class="settings-part" data-card="opens-as" data-testid="topic-card-opens-as">
    <h4>{{ T.opensAs }}<HelpTip :text="T.opensAsAbout" :about="T.opensAs" /></h4>
    <PlaceMenu v-if="places.length > 1" of="opens-as" :title="T.opensAs" :places="places" :at="place" @choose="(key) => (chosen = key)" />
    <div class="topic-formats">
      <label v-for="f in formats" :key="f.id">
        <span>{{ f.label }}</span>
        <select :value="place.mixed(f.id) ? '' : place.formatted(f.id) ? 'text' : 'source'" :data-testid="`opens-as-${f.id}`" @change="place.choose(f.id, value($event) === 'text')">
          <option v-if="place.mixed(f.id)" value="" disabled>{{ T.opensMixed }}</option>
          <option value="text">{{ T.opensText }}</option>
          <option value="source">{{ T.opensSource }}</option>
        </select>
      </label>
    </div>
  </section>
</template>
