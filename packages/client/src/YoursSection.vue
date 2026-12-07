<script setup lang="ts">
// Your workspaces on your other devices (0376), offered where a workspace is added (0461): the page with no workspace
// open, and the Add workspace dialog. Asked for as it shows, and again every few seconds; shown only where there is
// one to copy or something to say of how far this device has heard from your others.
import type { HubApi, YourWorkspace } from './hubApi.js';
import { S } from './strings.js';
import YoursOffered from './YoursOffered.vue';
import { useYoursNow, yoursShown } from './yoursNow.js';

const props = defineProps<{ hub: HubApi; testid: string }>();
const emit = defineEmits<{ copy: [w: YourWorkspace] }>();

const { now, asking, error, ask } = useYoursNow(() => props.hub);
</script>

<template>
  <section v-if="yoursShown(now)" class="yours-section" :data-testid="testid">
    <h3>{{ S.settings.yoursLegend }}</h3>
    <YoursOffered :now="now" :testid="testid" :asking="asking" :ask-error="error" @copy="(w) => emit('copy', w)" @ask="ask" />
  </section>
</template>
