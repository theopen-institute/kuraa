<script setup lang="ts">
// This device's name (0332), in Settings › Account's row for this device (0433), where this device runs the host: what your other devices, and everyone
// in your workspaces, call it. Saved as it is changed, in every workspace at once. Not yet chosen, it shows what the
// workspaces call it now (the computer's name), with a suggestion from your name to take instead.
import { computed, onMounted, ref, useId } from 'vue';
import type { HubApi } from './hubApi.js';
import { suggestDeviceName } from './deviceName.js';
import { S } from './strings.js';

const props = defineProps<{ hub: HubApi; yourName: string }>();
/** Its name, as known and as changed: for the line naming where you are signed in (0433). */
const emit = defineEmits<{ named: [name: string] }>();
const id = useId();

/** What it is called now, and whether its person chose it; null until known, or where this page may not name it. */
const device = ref<{ name: string; chosen: boolean } | null>(null);
const value = ref('');
const error = ref('');
onMounted(async () => {
  device.value = await props.hub.device().catch(() => null);
  if (device.value) {
    value.value = device.value.name;
    emit('named', device.value.name);
  }
});

const suggestion = computed(() => suggestDeviceName(props.yourName));
/** The suggestion offered while the name is not chosen and differs from it. */
const offer = computed(() => (device.value && !device.value.chosen && suggestion.value !== value.value ? suggestion.value : null));

async function save(name = value.value) {
  const given = name.trim();
  if (!device.value) return;
  if (!given) {
    value.value = device.value.name;
    return;
  }
  if (given === device.value.name && device.value.chosen) return;
  error.value = '';
  try {
    device.value = await props.hub.setDeviceName(given);
    value.value = device.value.name;
    emit('named', device.value.name);
  } catch (e) {
    error.value = S.device.failed((e as Error).message);
  }
}
</script>

<template>
  <div v-if="device" class="field you-setting" data-testid="settings-device">
    <div class="field-head">
      <label :for="`${id}-device`">{{ S.device.label }}</label>
    </div>
    <input
      :id="`${id}-device`"
      v-model="value"
      name="deviceName"
      autocomplete="off"
      maxlength="60"
      data-testid="device-name"
      @change="save()"
      @keydown.enter.prevent="save()"
    >
    <p class="menu-facts">{{ S.device.about }}</p>
    <p v-if="offer" class="menu-facts">
      <button type="button" class="link" data-testid="device-suggestion" @click="save(offer)">{{ S.device.take(offer) }}</button>
    </p>
    <div v-if="error" class="components-error" role="alert">{{ error }}</div>
  </div>
</template>
