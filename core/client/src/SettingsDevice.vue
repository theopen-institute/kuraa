<script setup lang="ts">
// Settings › Host (0417 §10): the features that are about the device itself (its menu bar, its pop-up menus, its
// taps, its notifications: `"scope": "device"`), each on or off here alone, kept on this device (featureScopes.ts), with
// a workspace open or none; under each one on, its settings for this device (`shell.settings`' `device` panels), drawn
// in its row. One that needs what this device does not offer (0369) is not listed: it could do nothing here, and
// Settings › Components still says why (0548). What the shell refused of one is said in its row, as Components says it. Below them, which feature fills each of its slots (0417 §7: navigation, pop-up menus) where
// more than one offers to (SlotChoices).
import { computed, ref } from 'vue';
import type { FeatureStatus } from '@kuraa-writer/page-kit';
import { chosenOn, type ActiveFeature, type FeatureChoices, type FeatureRelations } from './features.js';
import { settingsOf } from './pointsInUse.js';
import { S } from './strings.js';
import type { SlotOffer } from './featureHost.js';
import FeatureMount from '@kuraa-writer/feature-ui/FeatureMount.vue';
import HelpTip from './HelpTip.vue';
import SlotChoices from './SlotChoices.vue';

const props = defineProps<{
  /** This device's features, as they stand now. */
  features: FeatureStatus[];
  /** The client halves in use, for their `device` panels. */
  featureParts: ActiveFeature[];
  featureRelations: Map<string, FeatureRelations>;
  choices: FeatureChoices;
  /** This device's hub keeps the choices (else this browser does). */
  keptByHub: boolean;
  setFeature: (id: string, on: boolean) => Promise<void>;
  /** The slots (0417 §7), this device's among them, and choosing what fills one. */
  slotOffers: SlotOffer[];
  setSlot: (slot: SlotOffer['slot'], chosen: string | null) => Promise<void>;
}>();

/** The features this device can run: one needing a service it lacks is left out (0548). */
const shown = computed(() => props.features.filter((x) => !props.featureRelations.get(x.id)?.lacks.length));
const checked = (e: Event) => (e.target as HTMLInputElement).checked;
const busy = ref<string | null>(null);
const error = ref<string | null>(null);
async function turn(x: FeatureStatus, on: boolean) {
  busy.value = x.id;
  error.value = null;
  try {
    await props.setFeature(x.id, on);
  } catch (e) {
    error.value = S.features.failed(x.label, (e as Error).message);
  } finally {
    busy.value = null;
  }
}
/** Each feature's settings for this device, drawn in its row while it is on: mounted once for each. */
const panels = computed(() => {
  const out = new Map<string, { label: string; mount: (el: HTMLElement) => () => void }>();
  for (const part of props.featureParts) {
    const panel = settingsOf(part).device;
    if (panel) out.set(part.feature.id, { label: panel.label, mount: (el: HTMLElement) => panel.mount(el, { beside: null }) });
  }
  return out;
});
</script>

<template>
  <div class="settings-device" data-testid="settings-device">
    <section class="settings-part components-part" data-testid="device-features">
      <!-- Whose they are and where kept, behind a (?) (0657). -->
      <h4>{{ S.components.deviceFeatures }}<HelpTip :text="`${S.components.deviceFeaturesAbout} ${keptByHub ? S.components.deviceKeptHub : S.components.deviceKeptBrowser}`" :about="S.components.deviceFeatures" /></h4>
      <p v-if="!shown.length" class="muted components-note">{{ S.components.deviceNone }}</p>
      <table v-else class="component-table">
        <tbody>
          <template v-for="x in shown" :key="x.id">
            <tr class="component-row" :data-testid="`component:device-feature:${x.id}`">
              <td class="component-text">
                <span class="component-name">{{ x.label }}<HelpTip v-if="x.description" :text="x.description" :about="x.label" /></span>
                <span v-for="r in featureRelations.get(x.id)?.refused ?? []" :key="r" class="component-about component-unavailable" :data-testid="`feature-refused-${x.id}`">{{ S.components.refused(r) }}</span>
              </td>
              <td class="component-cell">
                <label class="component-check">
                  <input
                    type="checkbox"
                    :checked="chosenOn(x, choices)"
                    :disabled="busy !== null"
                    :aria-label="S.components.deviceOn(x.label)"
                    :data-testid="`device-feature-${x.id}`"
                    @change="turn(x, checked($event))"
                  >
                </label>
              </td>
            </tr>
            <tr v-if="chosenOn(x, choices) && panels.get(x.id)" class="component-more">
              <td colspan="2">
                <FeatureMount class="feature-inline" :mount="panels.get(x.id)!.mount" :testid="`feature-device-${x.id}`" />
              </td>
            </tr>
          </template>
        </tbody>
      </table>
      <div v-if="error" class="components-error" role="alert">{{ error }}</div>
    </section>
    <SlotChoices scope="device" :offers="slotOffers" :may-choose="true" :set-slot="setSlot" />
  </div>
</template>
