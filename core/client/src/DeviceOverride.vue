<script setup lang="ts">
// A setting of yours set differently on this device (0201, step 2), as 0241 shows it: nothing beside a setting
// until asked for. `part="offer"`, beside the setting's name: *Set differently on this device*, seen as the
// pointer or focus is on the setting (always, on a touch screen), and only for the settings that offer it. Once
// set differently, `part="note"` beneath the setting: that it is this device's, what your other devices use,
// and a way back to that. A setting set differently before 0241 that no longer offers it still shows its note,
// so it can be given up.
import { computed } from 'vue';
import type { DeviceOverrides, YouKey } from './you.js';
import { S } from './strings.js';

const props = defineProps<{
  setting: YouKey;
  overrides: DeviceOverrides;
  part: 'offer' | 'note';
  /** How what your other devices use is said: a value, a colour, or a set of choices (not listed). */
  kind?: 'value' | 'colour' | 'choices';
  /** Whether it may be set differently here (0241: not your name or colour). */
  offered?: boolean;
  /** Settings set differently here with it, and given up with it: one group's (0463: the workspaces' order with their keys). */
  also?: YouKey[];
}>();
/** Set differently here: for the setting to take focus, its value now being this device's. */
const emit = defineEmits<{ set: [] }>();

const on = computed(() => props.overrides.on.includes(props.setting));
const theirs = computed(() => {
  const v = props.overrides.yours[props.setting];
  return typeof v === 'string' ? v : '';
});

function toggle(on: boolean) {
  for (const key of [props.setting, ...(props.also ?? [])]) props.overrides.toggle(key, on);
}
function set() {
  toggle(true);
  emit('set');
}
</script>

<template>
  <button
    v-if="part === 'offer' && offered && !on"
    type="button"
    class="device-set"
    :title="S.settings.setHereAbout"
    :data-testid="`set-here-${setting}`"
    @click="set"
  >{{ S.settings.setHere }}</button>
  <p v-else-if="part === 'note' && on" class="device-note" :data-testid="`here-${setting}`">
    <span class="device-badge" :title="S.settings.hereAbout">{{ S.settings.here }}</span>
    <span v-if="kind === 'choices'">{{ S.settings.otherDevicesChoices }}</span>
    <span v-else-if="!theirs">{{ S.settings.otherDevicesNone }}</span>
    <span v-else>{{ S.settings.otherDevicesUse }} <span v-if="kind === 'colour'" class="device-swatch" :style="{ backgroundColor: theirs }" /><strong>{{ theirs }}</strong>.</span>
    <button type="button" class="link" :data-testid="`use-yours-${setting}`" @click="toggle(false)">{{ kind === 'choices' ? S.settings.useThose : S.settings.useThat }}</button>
  </p>
</template>
