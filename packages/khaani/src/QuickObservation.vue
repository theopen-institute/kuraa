<script setup lang="ts">
// Quick start, at the top of the dashboard (0570): a new observation by its title, typed and Enter. It is made in the
// project's observations, dated by the day it is on this computer (`khaani-date`), and opened to be written.
import { ref } from 'vue';
import type { ProjectView } from './project.js';
import { S } from './strings.js';

const props = defineProps<{ p: ProjectView }>();
const draft = ref('');
const making = ref(false);
async function add() {
  const title = draft.value.trim();
  if (!title || making.value) return;
  making.value = true;
  try {
    if (await props.p.make('observation', title)) draft.value = '';
  } finally {
    making.value = false;
  }
}
</script>

<template>
  <label class="khaani-quick-one" data-kind="observation">
    <span class="khaani-quick-label">{{ S.quickObservation }}</span>
    <input v-model="draft" class="khaani-new" :placeholder="S.quickObservationPlaceholder" :readonly="making" data-testid="khaani-quick-observation" @keydown.enter.prevent="add" />
  </label>
</template>
