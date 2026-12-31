<script setup lang="ts">
// Settings › Host (0964): whether this device looks for updates on its own, one choice for the device, kept at once by
// its hub (nothing opened again). On, as it is unless changed: the desktop app asks for a newer release of itself
// (0051), and the hub for Kuraa's catalogue of components (0944). Off, each only when asked for. Each look tells
// whoever is asked this computer's address, which is why it can be turned off; that is said behind its (?). Shown
// where something here looks: in the desktop app, or a hub that reads the catalogue. The owner's alone (0047).
import { shallowRef, watch } from 'vue';
import type { HubApi, UpdateLooks } from './hubApi.js';
import { S } from './strings.js';
import HelpTip from './HelpTip.vue';

const props = defineProps<{
  hub: HubApi;
  /** The desktop app, which updates itself and has Check for Updates… in its menu. */
  app: boolean;
}>();

const looks = shallowRef<UpdateLooks | null>(null);
const failed = shallowRef('');
/** Not yet answered (1121). */
const waiting = shallowRef(true);
watch(() => props.hub, (hub) => {
  looks.value = null;
  hub.thisDevice.updateLooks().then((l) => {
    if (hub === props.hub) looks.value = l;
  }, () => undefined).finally(() => (waiting.value = false));
}, { immediate: true });

async function choose(box: HTMLInputElement): Promise<void> {
  failed.value = '';
  try {
    looks.value = await props.hub.thisDevice.setUpdateLooks(box.checked);
  } catch (e) {
    failed.value = S.preferences.savingFailed((e as Error).message);
    // The box as the hub still has it.
    box.checked = looks.value?.on ?? true;
  }
}
</script>

<template>
  <span v-if="waiting" hidden data-waiting />
  <fieldset v-if="looks && (app || looks.components)" class="settings-part pref-group" data-testid="pref-update-looks">
    <label class="pref-check">
      <input type="checkbox" :checked="looks.on" data-testid="pref-look-for-updates" @change="choose($event.target as HTMLInputElement)">
      <span>{{ S.preferences.lookForUpdates }}<HelpTip :text="app ? S.preferences.lookForUpdatesApp : S.preferences.lookForUpdatesHub" :about="S.preferences.lookForUpdates" /></span>
    </label>
    <span v-if="failed" class="pref-hint warn" data-testid="pref-look-for-updates-failed">{{ failed }}</span>
  </fieldset>
</template>
