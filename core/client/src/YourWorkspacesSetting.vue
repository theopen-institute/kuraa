<script setup lang="ts">
// Settings › You › Your workspaces, beneath their order and keys (decisions 0376, 0484): those you are in that your
// other devices hold and this one does not, each with the devices that hold it: the one place they are offered, apart
// from the welcome as you sign in (0387; the menu, Add a workspace and the page with none open offer none since 0880).
// Copy here… asks first and copies it (the app's, so Settings closes for it). Shown only where this
// device keeps your settings and workspaces may be added here, and only while there is one to copy (or, in a browser
// on a server, your other devices to ask): with none, nothing is said, nor how far this device has heard from your
// others (0763). Asked of the hub as You opens, and again every few seconds while it is open, so one arriving shows.
import { askConfirm } from './ask.js';
import HelpTip from './HelpTip.vue';
import type { HubApi, YourWorkspace } from './hubApi.js';
import { S } from './strings.js';
import YoursOffered from './YoursOffered.vue';
import { useYoursNow, yoursAskLine } from './yoursNow.js';

const props = defineProps<{ hub: HubApi }>();
const emit = defineEmits<{ copy: [w: YourWorkspace] }>();

/** Null until the hub answers, and where it keeps no settings of yours. */
const { now, asking, error, ask, load } = useYoursNow(() => props.hub);
/** Go on without settings awaited from another device (1018), asked first. */
async function startHere() {
  if (!(await askConfirm(S.settings.yoursStartHereAsk, S.settings.yoursStartHereButton))) return;
  await props.hub.yourSettings.startHere();
  await load();
}
</script>

<template>
  <div v-if="now && (now.workspaces.length || yoursAskLine(now) || now.stalled)" class="yours-elsewhere" data-testid="settings-yours">
    <h5 class="yours-elsewhere-head">{{ S.settings.yoursElsewhere }}<HelpTip :text="S.settings.yoursHereAbout" :about="S.settings.yoursElsewhere" /></h5>
    <YoursOffered :now="now" quiet testid="settings-yours" :asking="asking" :ask-error="error" @copy="(w) => emit('copy', w)" @ask="ask" @start-here="startHere" />
  </div>
</template>

<style scoped>
.yours-elsewhere { margin-top: 1rem; }
.yours-elsewhere-head { margin: 0 0 0.25rem; font-size: inherit; font-weight: 600; }
</style>
