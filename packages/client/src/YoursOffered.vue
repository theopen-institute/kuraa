<script setup lang="ts">
// Your workspaces on your other devices and not on this one (0376), each with its Copy here… (the app's, which asks
// first), and under them how far this device has heard from your others (0461). Shown by Settings › You, the page
// with no workspace open, and the Add workspace dialog, each asking for the list as it shows it (yoursNow.ts). In a
// browser signed in to a server (0462), with Ask your other devices…, as the server cannot see the list itself.
import { computed } from 'vue';
import ErrorBanner from './ErrorBanner.vue';
import type { YourWorkspace, YoursNow } from './hubApi.js';
import { S } from './strings.js';
import { yoursAskLine, yoursSyncLine } from './yoursNow.js';

const props = defineProps<{
  now: YoursNow;
  /** Said where none is offered: in Settings, that every one is here (where this device is in touch with your others, or has none). */
  none?: boolean;
  testid: string;
  /** Asking your other devices (0462): under way, and why it failed. */
  asking?: boolean;
  askError?: unknown;
}>();
const emit = defineEmits<{ copy: [w: YourWorkspace]; ask: [] }>();

const line = computed(() => yoursSyncLine(props.now));
const askLine = computed(() => yoursAskLine(props.now));
// Not where your other devices have not been heard from lately, nor where they are asked (the lines under it say why
// one may be missing).
const noneShown = computed(() => props.none && !props.now.ask && !props.now.workspaces.length && !props.now.arriving && (!props.now.computers.length || props.now.computers.some((c) => c.online)));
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
    <div v-if="askLine" class="yours-ask">
      <p class="muted" :data-testid="`${testid}-ask-line`">{{ askLine.text }}</p>
      <button v-if="askLine.button" type="button" :disabled="asking" :data-testid="`${testid}-ask`" @click="emit('ask')">
        {{ asking ? S.settings.yoursAsking : askLine.button }}
      </button>
    </div>
    <ErrorBanner v-if="askError" :error="askError" inline :data-testid="`${testid}-ask-error`" />
    <p v-if="line" class="muted yours-sync" role="status" :data-testid="`${testid}-sync`">{{ line }}</p>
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
