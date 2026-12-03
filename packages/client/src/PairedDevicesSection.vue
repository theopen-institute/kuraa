<script setup lang="ts">
// Devices (decision 0181: what a person reads, writes or records on away from Kuraa, not their computers, which
// DevicesSection lists), in a device's subpanel under Settings › Components, You column (0095), below its pairing
// (CredentialRow, 0298): whether its pages are written from Kuraa (0252). Yours, kept on this computer by the host.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import type { PairedDevicesInfo, HostApi } from './api.js';
import ErrorBanner from './ErrorBanner.vue';
import { S } from './strings.js';
import { CREDENTIALS_CHANGED } from './workspaceFiles.js';

const props = defineProps<{
  api: HostApi;
  /** Only this device (its subpanel). */
  only?: string;
}>();

const info = shallowRef<PairedDevicesInfo | null>(null);
const busy = ref<string | null>(null);
const error = shallowRef<{ id: string; error: unknown } | null>(null);

async function load() {
  try {
    info.value = await props.api.pairedDevices();
  } catch {
    info.value = null;
  }
}
const reload = () => void load();
onMounted(() => {
  void load();
  window.addEventListener(CREDENTIALS_CHANGED, reload);
});
onBeforeUnmount(() => window.removeEventListener(CREDENTIALS_CHANGED, reload));

const devices = computed(() => (info.value?.devices ?? []).filter((d) => !props.only || d.id === props.only));

async function act(id: string, what: string, fn: () => Promise<unknown>) {
  busy.value = what;
  error.value = null;
  try {
    await fn();
  } catch (e) {
    error.value = { id, error: e };
  } finally {
    busy.value = null;
    await load();
    // What a feature's views show hears of it (the Library's libraries, the Devices' writes), by the event the core
    // passes on to features, until these settings are the features' own (0298, step 2).
    window.dispatchEvent(new Event(CREDENTIALS_CHANGED));
  }
}

/** Its pages written from Kuraa, or not (0252). */
async function writes(id: string, on: boolean) {
  await act(id, 'writes', () => props.api.setDeviceWrites(id, on));
}

</script>

<template>
  <section v-for="d in devices" :key="d.id" class="components-group" :data-testid="`devices:${d.id}`">
    <h3 v-if="!only">{{ d.label }}</h3>
    <template v-if="info?.canPair && d.account">
      <!-- Writing to its pages from Kuraa (0252): off until switched on, here. -->
      <template v-if="d.writes !== null">
        <label class="pref-check">
          <input type="checkbox" :checked="d.writes" :disabled="!!busy" data-testid="devices-writes" @change="writes(d.id, ($event.target as HTMLInputElement).checked)">
          <span>{{ S.pairedDevices.writes }}</span>
        </label>
        <p class="muted components-note" data-testid="devices-writes-about">{{ S.pairedDevices.writesAbout(d.label) }}</p>
      </template>
      <p class="muted components-note">{{ S.pairedDevices.removeElsewhere(d.label) }}</p>
    </template>
    <ErrorBanner v-if="error?.id === d.id" :error="error.error" inline />
  </section>
</template>
