<script setup lang="ts">
// Whether a kind of your component choices is the same on all your devices or kept on this one (0486, changing how
// 0241 shows 0201's override in Settings › Components' You tab): a menu beside the kind's heading, *Default* or
// *This device*, always shown. What an override is, and where it is kept, stay as 0201 and 0205 have them.
import { computed } from 'vue';
import type { DeviceOverrides, YouKey } from './you.js';
import { S } from './strings.js';

const props = defineProps<{
  overrides: DeviceOverrides;
  setting: YouKey;
  /** What the choices are, for the menu's name: *Formatting as you type*. */
  label: string;
}>();

const T = S.components.deviceChoice;
const here = computed(() => props.overrides.on.includes(props.setting));
</script>

<template>
  <select
    :class="['device-choice', { here }]"
    :value="here ? 'here' : 'default'"
    :aria-label="T.label(label)"
    :title="T.about"
    :data-testid="`device-choice-${setting}`"
    @change="overrides.toggle(setting, ($event.target as HTMLSelectElement).value === 'here')"
  >
    <option value="default">{{ T.default }}</option>
    <option value="here">{{ T.here }}</option>
  </select>
</template>
