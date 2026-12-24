<script setup lang="ts">
// Where settings of yours are drawn for (0669): a *For* menu over them, your default, this device or a workspace, those
// set otherwise marked, and giving up what the place chosen sets otherwise. Over a component's panel and over
// how documents open (0662, 1019).
import type { SettingsAt } from './settingsPanels.js';
import HelpTip from './HelpTip.vue';
import { S } from './strings.js';

defineProps<{
  /** What the test ids say it is for: a feature's id, or `opens-as`. */
  of: string;
  /** What is set there, for people. */
  title: string;
  places: readonly SettingsAt[];
  at: SettingsAt;
}>();
const emit = defineEmits<{ choose: [key: string] }>();
const P = S.components.page;
</script>

<template>
  <div class="component-place">
    <label>
      <span>{{ P.forPlace }}<HelpTip :text="P.forPlaceAbout" :about="P.forPlace" /></span>
      <select :value="at.key" :aria-label="P.placeLabel(title)" :data-testid="`panel-place-${of}`" @change="emit('choose', ($event.target as HTMLSelectElement).value)">
        <option v-for="p in places" :key="p.key" :value="p.key">{{ p.label }}{{ p.set ? P.setThere : '' }}</option>
      </select>
    </label>
    <button v-if="at.set && at.reset" type="button" class="link" :data-testid="`panel-place-reset-${of}`" @click="at.reset()">{{ P.useDefaultHere }}</button>
  </div>
</template>
