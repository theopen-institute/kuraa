<script setup lang="ts">
// The slots' chooser (0417 §7): for each slot that more than one feature offers to fill, which one fills it, chosen for
// the workspace (for everyone in it) or for this device, at the head of its tab in Settings › Components (1007). A slot with one
// candidate, or none, offers no choice and is not shown; none shown, the section is not either.
import { computed, ref } from 'vue';
import { offeredSlots, type SlotOffer } from './featureHost.js';
import HelpTip from './HelpTip.vue';
import { S } from './strings.js';

const props = defineProps<{
  scope: 'workspace' | 'device';
  offers: SlotOffer[];
  /** The choices may be made here (a workspace's: by whoever may change its features). */
  mayChoose: boolean;
  setSlot: (slot: SlotOffer['slot'], chosen: string | null) => Promise<void>;
}>();

const shown = computed(() => offeredSlots(props.offers, props.scope));
const busy = ref<string | null>(null);
const error = ref<string | null>(null);
async function choose(o: SlotOffer, id: string) {
  busy.value = o.slot;
  error.value = null;
  try {
    // The first is the default (Kuraa's own, where it is among them): chosen, nothing is kept.
    await props.setSlot(o.slot, id === o.candidates[0]?.id ? null : id);
  } catch (e) {
    error.value = S.components.slots.failed((e as Error).message);
  } finally {
    busy.value = null;
  }
}
</script>

<template>
  <section v-if="shown.length" class="settings-part slot-choices" :data-testid="`slots-${scope}`">
    <!-- What it chooses, behind its (?) (0930). -->
    <h4>{{ scope === 'workspace' ? S.components.slots.workspace : S.components.slots.device }}<HelpTip :text="scope === 'workspace' ? S.components.slots.workspaceAbout : S.components.slots.deviceAbout" :about="scope === 'workspace' ? S.components.slots.workspace : S.components.slots.device" /></h4>
    <div v-for="o in shown" :key="o.slot" class="pref-row slot-row">
      <label :for="`slot-${o.slot}`">{{ S.components.slots.names[o.slot] ?? o.slot }}</label>
      <select
        :id="`slot-${o.slot}`"
        :value="o.used"
        :disabled="!mayChoose || busy !== null"
        :title="mayChoose ? undefined : S.components.slots.mayNot"
        :data-testid="`slot-${o.slot}`"
        @change="choose(o, ($event.target as HTMLSelectElement).value)"
      >
        <option v-for="c in o.candidates" :key="c.id" :value="c.id">{{ c.label }}</option>
      </select>
    </div>
    <p v-if="!mayChoose" class="muted components-note">{{ S.components.slots.mayNot }}</p>
    <div v-if="error" class="components-error" role="alert">{{ error }}</div>
  </section>
</template>

<style scoped>
.slot-row { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-8); }
</style>
