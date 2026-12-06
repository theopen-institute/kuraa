<script setup lang="ts">
// Settings › You › Your workspaces (decision 0376): those you are in that your other devices hold and this one does
// not, each with the devices that hold it, as the workspaces' menu and the welcome (0387) offer them. Copy here… asks
// first and copies it as the menu's Open here… does (the app's, so Settings closes for it). Shown only where this
// device keeps your settings and workspaces may be added here; asked of the hub as You opens.
import { onMounted, shallowRef } from 'vue';
import HelpTip from './HelpTip.vue';
import type { HubApi, YourWorkspace } from './hubApi.js';
import { S } from './strings.js';

const props = defineProps<{ hub: HubApi }>();
const emit = defineEmits<{ copy: [w: YourWorkspace] }>();

/** Null until the hub answers, and where it keeps no settings of yours. */
const yours = shallowRef<YourWorkspace[] | null>(null);
onMounted(async () => {
  yours.value = await props.hub.yours().catch(() => null);
});
</script>

<template>
  <fieldset v-if="yours" class="pref-group" data-testid="settings-yours">
    <legend>{{ S.settings.yoursLegend }}<HelpTip :text="S.settings.yoursHereAbout" :about="S.settings.yoursLegend" /></legend>
    <p v-if="!yours.length" class="muted" data-testid="settings-yours-none">{{ S.settings.yoursNone }}</p>
    <div v-else class="workspace-keys">
      <template v-for="w in yours" :key="w.id">
        <span>{{ w.name }} <span class="muted">{{ S.settings.yoursOn(w.on, w.backups) }}</span></span>
        <button type="button" :data-testid="`settings-yours:${w.id}`" @click="emit('copy', w)">{{ S.settings.yoursCopy }}</button>
      </template>
    </div>
  </fieldset>
</template>
