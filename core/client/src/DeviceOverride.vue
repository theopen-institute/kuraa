<script setup lang="ts">
// Where a setting of yours is set (0201, step 2): *Everywhere*, on every device of yours, or *This device*, kept here
// alone. A menu beside the setting's name, always there and always in that one place (1084; an offer seen as the pointer
// was on the setting, and a note beneath it once taken, before: 0241), in the words a component's settings for you
// have (PlaceMenu, 0669). In the accent colour while it is this device's; what your other devices use is said in its
// *Everywhere*. A setting set differently here that no longer offers it still shows it, so it can be given up.
import { computed } from 'vue';
import type { DeviceOverrides, YouKey } from './you.js';
import { S } from './strings.js';

const props = defineProps<{
  setting: YouKey;
  /** What it sets, for people. */
  title: string;
  overrides: DeviceOverrides;
  /** Whether it may be set differently here (0241: not your name or colour). */
  offered?: boolean;
  /** Settings set differently here with it, and given up with it: one group's (0463: the workspaces' order with their keys). */
  also?: YouKey[];
}>();
/** Set differently here: for the setting to take focus, its value now being this device's. */
const emit = defineEmits<{ set: [] }>();

const P = S.components.page;
const on = computed(() => props.overrides.on.includes(props.setting));
/** What your other devices use, where it differs here and is words. */
const theirs = computed(() => {
  const v = props.overrides.yours[props.setting];
  return on.value && typeof v === 'string' ? v : '';
});

function choose(here: boolean) {
  for (const key of [props.setting, ...(props.also ?? [])]) props.overrides.toggle(key, here);
  if (here) emit('set');
}
</script>

<template>
  <select
    v-if="offered || on"
    :class="['device-choice', { set: on }]"
    :value="on ? 'here' : 'everywhere'"
    :title="S.settings.setForAbout"
    :aria-label="S.settings.setForLabel(title)"
    :data-testid="`set-for-${setting}`"
    @change="choose(($event.target as HTMLSelectElement).value === 'here')"
  >
    <option value="everywhere">{{ P.everywhere }}{{ theirs ? ` (${theirs})` : '' }}</option>
    <option value="here">{{ P.thisDevice }}</option>
  </select>
</template>
