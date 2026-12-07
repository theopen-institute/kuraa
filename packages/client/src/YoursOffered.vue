<script setup lang="ts">
// Your workspaces on your other devices and not on this one (0376), each with its Copy here… (the app's, which asks
// first), and under them how far this device has heard from your others (0461). Shown by Settings › You, the page
// with no workspace open, and the Add workspace dialog, each asking for the list as it shows it (yoursNow.ts).
import { computed } from 'vue';
import type { YourWorkspace, YoursNow } from './hubApi.js';
import { S } from './strings.js';
import { yoursSyncLine } from './yoursNow.js';

const props = defineProps<{
  now: YoursNow;
  /** Said where none is offered: in Settings, that every one is here (where this device is in touch with your others, or has none). */
  none?: boolean;
  testid: string;
}>();
const emit = defineEmits<{ copy: [w: YourWorkspace] }>();

const line = computed(() => yoursSyncLine(props.now));
// Not where your other devices have not been heard from lately: the line under it says why one may be missing.
const noneShown = computed(() => props.none && !props.now.workspaces.length && !props.now.arriving && (!props.now.computers.length || props.now.computers.some((c) => c.online)));
</script>

<template>
  <div class="yours-offered">
    <p v-if="noneShown" class="muted" :data-testid="`${testid}-none`">{{ S.settings.yoursNone }}</p>
    <div v-if="now.workspaces.length" class="workspace-keys">
      <template v-for="w in now.workspaces" :key="w.id">
        <span>{{ w.name }} <span class="muted">{{ S.settings.yoursOn(w.on, w.backups) }}</span></span>
        <button type="button" :data-testid="`${testid}:${w.id}`" @click="emit('copy', w)">{{ S.settings.yoursCopy }}</button>
      </template>
    </div>
    <p v-if="line" class="muted yours-sync" role="status" :data-testid="`${testid}-sync`">{{ line }}</p>
  </div>
</template>
