<script setup lang="ts">
// A few next steps (0570), each with what does it: a nudge, not all there is to do (five, taken in turn from each kind's).
// A line's page's and a kind's page's for theirs; the dashboard's To tidy for the project's own (0606), all of them.
import { computed } from 'vue';
import { nudges, type Step } from './method.js';
import { indent, type ProjectView } from './project.js';
import { S } from './strings.js';

const props = defineProps<{ p: ProjectView; steps: readonly Step[]; copy?: () => void; title?: string; all?: boolean }>();
const shown = computed(() => (props.all ? props.steps : nudges(props.steps, props.p.kindOf)));
</script>

<template>
  <section class="khaani-next" data-testid="khaani-next-steps">
    <h3 v-if="title !== ''">{{ title ?? S.nextSteps }}</h3>
    <p v-if="!shown.length" class="khaani-muted">{{ S.noSteps }}</p>
    <ul v-else>
      <li v-for="s in shown" :key="s.id" class="khaani-step" :data-kind="p.colourOf(s)">
        <span class="khaani-step-text">{{ s.text }}</span>
        <select v-if="'code' in s.action && !('make' in s.action) && p.choosingCode.value === s.action.code" class="khaani-kind-choice" :aria-label="S.chooseCode" @change="p.setMapCode(s.about, ($event.target as HTMLSelectElement).value)">
          <option value="">{{ S.chooseCode }}</option>
          <option v-for="c in p.codes.value" :key="c.id" :value="c.id">{{ indent(c.depth) }}{{ c.label }}</option>
        </select>
        <button v-else type="button" class="khaani-step-do" :disabled="p.busy.value === s.id" :data-testid="`khaani-step:${s.id}`" @click="p.run(s, $event, copy)">{{ s.label }}</button>
      </li>
    </ul>
  </section>
</template>
