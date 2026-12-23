<script setup lang="ts">
// A component not in use, in its topic of Settings (1009): its name, that it is off, and its switch or where it is set.
import type { TopicCard } from './settingsPanels.js';
import { S } from './strings.js';

defineProps<{ id: string; title: string; off: NonNullable<TopicCard['off']> }>();
const emit = defineEmits<{ open: [] }>();
const T = S.components.topic;
</script>

<template>
  <div class="topic-off">
    <h4>{{ title }}<span class="topic-off-said">{{ T.off }}</span></h4>
    <button v-if="off.turnOn" type="button" :aria-label="T.turnOnLabel(title)" :data-testid="`topic-turn-on-${id}`" @click="off.turnOn()">{{ T.turnOn }}</button>
    <button v-else-if="off.byPlace" type="button" class="link" :data-testid="`topic-where-on-${id}`" @click="emit('open')">{{ S.components.page.whereOn }}</button>
  </div>
  <p v-if="off.why" class="pref-note" :data-testid="`topic-off-why-${id}`">{{ off.why }}</p>
</template>
