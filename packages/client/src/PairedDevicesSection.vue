<script setup lang="ts">
// Devices (decision 0181: what a person reads, writes or records on away from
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

/** A pairing put on all your computers or taken off them, or allowed to be (0206). */
async function share(id: string, change: { on?: boolean; allow?: boolean }) {
  await act(id, 'share', () => props.api.shareDevice(id, change));
}

/** Its pages written from Kuraa, or not (0252). */
async function writes(id: string, on: boolean) {
  await act(id, 'writes', () => props.api.setDeviceWrites(id, on));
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
        <!-- Writing to its pages from Kuraa (0252): off until switched on, here. -->
        <template v-if="d.writes !== null">
          <label class="pref-check">
            <input type="checkbox" :checked="d.writes" :disabled="!!busy" data-testid="devices-writes" @change="writes(d.id, ($event.target as HTMLInputElement).checked)">
            <span>{{ S.pairedDevices.writes }}</span>
          </label>
          <p class="muted components-note" data-testid="devices-writes-about">{{ S.pairedDevices.writesAbout(d.label) }}</p>
        </template>
        <button type="button" :disabled="!!busy" data-testid="devices-remove" @click="unpair(d.id, d.label)">{{ S.pairedDevices.remove }}</button>
        <p class="muted components-note">{{ S.pairedDevices.removeElsewhere(d.label) }}</p>
        <!-- On all your computers (0206): where its device asks first, allowed or not (reMarkable: to be tried). -->
        <template v-if="d.sharing?.travels">
          <label v-if="d.sharing.travels === 'if-allowed'" class="pref-check">
            <input type="checkbox" :checked="d.sharing.allowed" :disabled="!!busy" data-testid="devices-allow" @change="share(d.id, { allow: ($event.target as HTMLInputElement).checked })">
            <span>{{ S.sharing.allow(d.label) }}</span>
          </label>
          <label v-if="d.sharing.travels === true || d.sharing.allowed" class="pref-check">
            <input type="checkbox" :checked="d.sharing.shared" :disabled="!!busy || !!d.sharing.why" data-testid="devices-share" @change="share(d.id, { on: ($event.target as HTMLInputElement).checked })">
            <span>{{ S.sharing.onAll }}</span>
          </label>
          <p class="muted components-note" data-testid="devices-share-about">{{ d.sharing.why ?? (d.sharing.travels === 'if-allowed' ? S.sharing.allowAbout(d.label) : S.sharing.about) }}</p>
        </template>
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
