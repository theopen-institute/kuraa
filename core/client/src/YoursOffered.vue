<script setup lang="ts">
// Your workspaces on your other devices and not on this one (0376), each with its Copy here… (the app's, which asks
// first), and under them how far this device has heard from your others (0461; not in Settings, 0763, which since 0880
// is the one place that shows it, asking for the list as it shows it: yoursNow.ts). In a browser signed in to a
// server (0467), with Ask your other devices…, as the server cannot see the list itself.
import { computed } from 'vue';
import ErrorBanner from './ErrorBanner.vue';
import type { YourWorkspace, YoursNow } from './hubApi.js';
import { S } from './strings.js';
import { yoursAskLine, yoursSyncLine } from './yoursNow.js';

const props = defineProps<{
  now: YoursNow;
  /** In Settings (0763): without the line of how far this device has heard from your others. */
  quiet?: boolean;
  testid: string;
  /** Asking your other devices (0467): under way, and why it failed. */
  asking?: boolean;
  askError?: unknown;
}>();
const emit = defineEmits<{ copy: [w: YourWorkspace]; ask: []; startHere: [] }>();

const line = computed(() => (props.quiet ? null : yoursSyncLine(props.now)));
const askLine = computed(() => yoursAskLine(props.now));
</script>

<template>
  <div class="yours-offered">
    <div v-if="now.workspaces.length" class="workspace-keys">
      <template v-for="w in now.workspaces" :key="w.id">
        <span>{{ w.name }} <span class="muted">{{ S.settings.yoursOn(w.on, w.backups) }}</span></span>
        <button type="button" :data-testid="`${testid}:${w.id}`" @click="emit('copy', w)">{{ S.settings.yoursCopy }}</button>
      </template>
    </div>
    <div v-if="askLine" class="yours-ask">
      <p class="muted" :data-testid="`${testid}-ask-line`">{{ askLine.text }}</p>
      <button v-if="askLine.button" type="button" :disabled="asking" :data-testid="`${testid}-ask`" @click="emit('ask')">
        {{ asking ? S.settings.yoursAsking : askLine.button }}
      </button>
    </div>
    <ErrorBanner v-if="askError" :error="askError" inline :data-testid="`${testid}-ask-error`" />
    <!-- Awaited from another device of yours, and none reached (1018): said, with the way on. -->
    <div v-if="now.stalled" class="yours-ask">
      <p class="muted" :data-testid="`${testid}-stalled`">{{ S.settings.yoursStalled }}</p>
      <button type="button" :data-testid="`${testid}-start-here`" @click="emit('startHere')">{{ S.settings.yoursStartHere }}</button>
    </div>
    <p v-else-if="line" class="muted yours-sync" role="status" :data-testid="`${testid}-sync`">{{ line }}</p>
  </div>
</template>

<style scoped>
.yours-ask {
  display: flex;
  align-items: baseline;
  gap: 0.75rem;
  flex-wrap: wrap;
}
.yours-ask p {
  flex: 1 1 16rem;
  margin: 0.25rem 0;
}
</style>
