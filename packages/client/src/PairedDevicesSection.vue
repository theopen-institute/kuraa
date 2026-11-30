<script setup lang="ts">
// Devices (decision 0178: what a person reads, writes or records on away from
// Kuraa, not their computers, which DevicesSection lists), in a device's subpanel under Settings › Components,
// You column (0095): your pairing with it. A setting of yours, kept on this
// computer by the host: the pairing is never shown (the page is told only whose
// account it reaches), and nothing of it is in a workspace. Before pairing, it
// says what a pairing lets Kuraa do there, and what Kuraa does with it.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import type { PairedDevicesInfo, HostApi } from './api.js';
import { askConfirm } from './ask.js';
import ErrorBanner from './ErrorBanner.vue';
import { S } from './strings.js';
import { DEVICES_CHANGED } from './workspaceFiles.js';

const props = defineProps<{
  api: HostApi;
  /** Only this device (its subpanel). */
  only?: string;
}>();

const info = shallowRef<PairedDevicesInfo | null>(null);
const code = ref<Record<string, string>>({});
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
  window.addEventListener(DEVICES_CHANGED, reload);
});
onBeforeUnmount(() => window.removeEventListener(DEVICES_CHANGED, reload));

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
    window.dispatchEvent(new Event(DEVICES_CHANGED));
  }
}

async function pair(id: string) {
  const c = code.value[id]?.trim();
  if (!c) return;
  await act(id, 'pair', () => props.api.pairDevice(id, c));
  if (!error.value) code.value = { ...code.value, [id]: '' };
}

async function unpair(id: string, label: string) {
  if (!(await askConfirm(S.pairedDevices.removeAsk(label), S.pairedDevices.remove, true))) return;
  await act(id, 'unpair', () => props.api.unpairDevice(id));
}
</script>

<template>
  <section v-for="d in devices" :key="d.id" class="components-group" :data-testid="`devices:${d.id}`">
    <h3 v-if="!only">{{ d.label }}</h3>
    <p v-if="d.description" class="muted components-note">{{ d.description }}</p>

    <template v-if="info?.canPair">
      <h4>{{ S.pairedDevices.pairYour(d.label) }}</h4>
      <template v-if="d.account">
        <p data-testid="devices-account">{{ S.pairedDevices.pairedAs(d.account.name) }}</p>
        <p v-if="d.account.limits" class="pref-note" data-testid="devices-limits">{{ d.account.limits }}</p>
        <button type="button" :disabled="!!busy" data-testid="devices-remove" @click="unpair(d.id, d.label)">{{ S.pairedDevices.remove }}</button>
        <p class="muted components-note">{{ S.pairedDevices.removeElsewhere(d.label) }}</p>
      </template>
      <template v-else>
        <!-- What a pairing reaches, said before it is made. -->
        <p class="pref-note" data-testid="devices-reach">{{ d.reach }}</p>
        <form class="person-row" @submit.prevent="pair(d.id)">
          <input
            v-model="code[d.id]"
            type="text"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            :placeholder="d.pairing.placeholder"
            :aria-label="d.pairing.label"
            data-testid="devices-code"
          >
          <button type="submit" :disabled="!!busy" data-testid="devices-pair">{{ busy === 'pair' ? S.pairedDevices.pairingNow : S.pairedDevices.pair }}</button>
        </form>
        <p v-if="d.pairing.help" class="muted components-note">{{ d.pairing.help }}</p>
      </template>
      <p class="muted components-note">{{ S.pairedDevices.pairingAbout }}</p>
    </template>
    <p v-else class="muted components-note">{{ S.pairedDevices.notHere }}</p>
    <ErrorBanner v-if="error?.id === d.id" :error="error.error" inline />
  </section>
</template>
