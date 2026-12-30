<script setup lang="ts">
// This device's name (0332), in Settings › You where this device runs the host (telling You's keys, 0433): what your other devices, and everyone
// in your workspaces, call it. Saved as it is changed, in every workspace at once. Not yet chosen, it shows what the
// workspaces call it now (the computer's name); the suggestion from your name is the welcome's alone. Its field has its
// place from the first (1085), empty until its name is known, so that nothing beneath it moves as it comes.
import { onMounted, ref, useId } from 'vue';
import type { HubApi } from './hubApi.js';
import { S } from './strings.js';

const props = defineProps<{ hub: HubApi }>();
/** Its name, as known and as changed: for the line naming where you are signed in (0433). */
const emit = defineEmits<{ named: [name: string] }>();
const id = useId();

/** What it is called now, and whether its person chose it; null until known. */
const device = ref<{ name: string; chosen: boolean } | null>(null);
/** This page may not name it: no field. */
const refused = ref(false);
const value = ref('');
const error = ref('');
onMounted(async () => {
  device.value = await props.hub.thisDevice.device().catch(() => null);
  refused.value = !device.value;
  if (device.value) {
    value.value = device.value.name;
    emit('named', device.value.name);
  }
});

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
    device.value = await props.hub.thisDevice.setDeviceName(given);
    value.value = device.value.name;
    emit('named', device.value.name);
  } catch (e) {
    error.value = S.device.failed((e as Error).message);
  }
}
</script>

<template>
  <div v-if="!refused" class="field you-setting" data-testid="settings-device">
    <div class="field-head">
      <label :for="`${id}-device`">{{ S.device.label }}</label>
    </div>
    <input
      :id="`${id}-device`"
      v-model="value"
      name="deviceName"
      autocomplete="off"
      maxlength="60"
      :disabled="!device"
      data-testid="device-name"
      @change="save()"
      @keydown.enter.prevent="save()"
    >
    <div v-if="error" class="components-error" role="alert">{{ error }}</div>
  </div>
</template>
