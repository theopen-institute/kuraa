<script setup lang="ts">
// Settings › You › Your workspaces (decision 0376): those you are in that your other devices hold and this one does
// not, each with the devices that hold it, as the workspaces' menu and the welcome (0387) offer them. Copy here… asks
// first and copies it as the menu's Open here… does (the app's, so Settings closes for it). Shown only where this
// device keeps your settings (or they are on their way) and workspaces may be added here; asked of the hub as You
// opens, and again every few seconds while it is open, with how far this device has heard from your others (0461).
import HelpTip from './HelpTip.vue';
import type { HubApi, YourWorkspace } from './hubApi.js';
import { S } from './strings.js';
import YoursOffered from './YoursOffered.vue';
import { useYoursNow } from './yoursNow.js';

const props = defineProps<{ hub: HubApi }>();
const emit = defineEmits<{ copy: [w: YourWorkspace] }>();

/** Null until the hub answers, and where it keeps no settings of yours. */
const { now, asking, error, ask } = useYoursNow(() => props.hub);
</script>

<template>
  <fieldset v-if="now" class="pref-group" data-testid="settings-yours">
    <legend>{{ S.settings.yoursLegend }}<HelpTip :text="S.settings.yoursHereAbout" :about="S.settings.yoursLegend" /></legend>
    <YoursOffered :now="now" none testid="settings-yours" :asking="asking" :ask-error="error" @copy="(w) => emit('copy', w)" @ask="ask" />
  </fieldset>
</template>
