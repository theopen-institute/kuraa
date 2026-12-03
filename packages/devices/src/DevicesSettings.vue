<script setup lang="ts">
// Your devices (decision 0181; the Devices' settings since 0298, the core's before): for each device you paired
// (Settings › Components › Devices), whether its pages may be written from Kuraa (0252). Yours, kept on this computer
// beside the pairing. Drawn below a device's pairing (`only`: that device), and as the feature's own panel, every one.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import type { FeatureClientContext, Json } from '@kuraa/feature-kit/client';
import { S } from './strings.js';
import { settingsChanged } from './device-service.js';

const props = defineProps<{ ctx: FeatureClientContext; only?: string }>();

interface Paired { id: string; label: string; account: { name: string } | null; writes: boolean | null }

const devices = shallowRef<Paired[] | null>(null);
const failed = ref<string | null>(null);
const busy = ref(false);
const error = ref<{ id: string; text: string } | null>(null);

async function load() {
  try {
    devices.value = ((await props.ctx.request('GET', 'paired')) as unknown as { devices: Paired[] }).devices;
    failed.value = null;
  } catch (e) {
    failed.value = e instanceof Error ? e.message : String(e);
  }
}
let stop: (() => void) | null = null;
onMounted(() => {
  void load();
  // Paired or its pairing removed (its row above): looked at again.
  stop = props.ctx.onCredentialsChange(() => void load());
});
onBeforeUnmount(() => stop?.());

const shown = computed(() => (devices.value ?? []).filter((d) => !props.only || d.id === props.only));

/** Its pages written from Kuraa, or not (0252): what shows them (the Devices view) hears of it. */
async function writes(id: string, on: boolean) {
  busy.value = true;
  error.value = null;
  try {
    await props.ctx.request('POST', 'paired/writes', { device: id, on } as Json);
  } catch (e) {
    error.value = { id, text: e instanceof Error ? e.message : String(e) };
  } finally {
    busy.value = false;
    await load();
    settingsChanged();
  }
}
</script>

<template>
  <p v-if="failed" class="devices-settings-note" role="alert">{{ failed }}</p>
  <p v-else-if="devices && !devices.length" class="devices-settings-note">{{ S.noDevices }}</p>
  <section v-for="d in shown" :key="d.id" class="devices-settings" :data-testid="`devices:${d.id}`">
    <h3 v-if="!only">{{ d.label }}</h3>
    <p v-if="!d.account" class="devices-settings-note">{{ S.pairFirst(d.label) }}</p>
    <template v-else>
      <!-- Writing to its pages from Kuraa (0252): off until switched on, here. -->
      <template v-if="d.writes !== null">
        <label>
          <input type="checkbox" :checked="d.writes" :disabled="busy" data-testid="devices-writes" @change="writes(d.id, ($event.target as HTMLInputElement).checked)">
          <span>{{ S.writes }}</span>
        </label>
        <p class="devices-settings-note" data-testid="devices-writes-about">{{ S.writesAbout(d.label) }}</p>
      </template>
      <p class="devices-settings-note">{{ S.removeElsewhere(d.label) }}</p>
    </template>
    <p v-if="error?.id === d.id" class="devices-settings-problem" role="alert">{{ error.text }}</p>
  </section>
</template>

<style scoped>
.devices-settings { margin-bottom: var(--sp-12, 12px); font-size: var(--fs-13, 13px); }
.devices-settings label { display: inline-flex; gap: var(--sp-6, 6px); align-items: baseline; }
.devices-settings-note { color: var(--muted, #666); }
.devices-settings-problem { color: var(--danger, #b00020); }
</style>
