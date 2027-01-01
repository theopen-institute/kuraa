<script setup lang="ts">
// Your devices (decision 0181; the Devices' settings since 0298, the core's before): for each device its providers
// give (0427 §4), where it is not paired and its pairing is not in the same card (1009), a link to where it is entered;
// and for each paired one, whether it may be changed from Kuraa (0252). Yours: kept in your
// settings (`writes`, so on every computer of yours) and on this computer.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import HelpTip from '@kuraa-writer/feature-ui/HelpTip.vue';
import type { FeatureSettings, Json, PageContext } from '@kuraa-writer/page-kit';
import { S } from './strings.js';
import { settingsChanged } from './device-service.js';
import { PAIRED, PAIRED_WRITES } from './routes.js';

const props = defineProps<{ ctx: PageContext; keyHere?: (feature: string) => boolean }>();

interface Paired { id: string; label: string; feature: string; account: { name: string } | null; writes: boolean | null }

const devices = shallowRef<Paired[] | null>(null);
const failed = ref<string | null>(null);
const busy = ref(false);
const error = ref<{ id: string; text: string } | null>(null);

async function load() {
  try {
    devices.value = (await props.ctx.route(PAIRED)).devices;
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

/** One not paired is left out where its pairing's field is in the same card: the field says it. */
const shown = computed(() => (devices.value ?? []).filter((d) => d.account || !props.keyHere?.(d.feature)));

/** Its provider's settings, where its pairing is entered. */
function pair(d: Paired) {
  props.ctx.window.openSettings({ section: 'components', kind: 'features', id: d.feature });
}

/** Its pages written from Kuraa, or not (0252): what shows them (the Devices view) hears of it. */
async function writes(id: string, on: boolean) {
  busy.value = true;
  error.value = null;
  try {
    await props.ctx.route(PAIRED_WRITES, { body: { device: id, on } });
    // In your settings too, so on every computer of yours (each keeps it as they say, as they change).
    const mine: FeatureSettings = props.ctx.you.get();
    const now = { ...((mine.writes && typeof mine.writes === 'object' && !Array.isArray(mine.writes) ? mine.writes : {}) as { [d: string]: Json }) };
    now[id] = on;
    props.ctx.you.set({ ...mine, writes: now });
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
  <p v-else-if="!devices" class="devices-settings-note" data-waiting>{{ S.loading }}</p>
  <p v-else-if="!devices.length" class="devices-settings-note">{{ S.noDevices }}</p>
  <section v-for="d in shown" :key="d.id" class="devices-settings" :data-testid="`devices:${d.id}`">
    <h3>{{ d.label }}</h3>
    <p v-if="!d.account" class="devices-settings-note">
      {{ S.pairFirst }}
      <button type="button" class="devices-settings-pair" data-testid="devices-pair" @click="pair(d)">{{ S.pairIt(d.label) }}</button>
    </p>
    <template v-else>
      <!-- Writing to its pages from Kuraa (0252): off until switched on, here. -->
      <template v-if="d.writes !== null">
        <label>
          <input type="checkbox" :checked="d.writes" :disabled="busy" data-testid="devices-writes" @change="writes(d.id, ($event.target as HTMLInputElement).checked)">
          <span>{{ S.writes }}<HelpTip :text="S.writesAbout(d.label)" :about="S.writes" /></span>
        </label>
      </template>
    </template>
    <p v-if="error?.id === d.id" class="devices-settings-problem" role="alert">{{ error.text }}</p>
  </section>
</template>
