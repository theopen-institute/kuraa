<script setup lang="ts">
// Confirming a change with the passkey (0174, step 2): signed in on a server, a change to the workspace (who is
// in it, their roles, who reads and changes what, invitations) is signed by a key of this person's that only
// their passkey unlocks, here. While the page asks the seat for a change, it looks for one waiting; one there,
// it says what the change is, and the person confirms it with their passkey, or cancels it.
import { onBeforeUnmount, ref, watch } from 'vue';
import type { HubApi, SigningAsked } from './api.js';
import PresentSignDialog from './PresentSignDialog.vue';
import { onChangesInFlight } from './presentSigning.js';

const props = defineProps<{ hub: HubApi; sign(messages: Record<string, string>): Promise<{ key: string; signature: string }> }>();

const asked = ref<SigningAsked | null>(null);
const busy = ref(false);
const error = ref<string | null>(null);
let timer: ReturnType<typeof setTimeout> | null = null;
let looking = false;

async function look(): Promise<void> {
  timer = null;
  if (!looking || asked.value) return;
  try {
    const first = (await props.hub.signing()).asked[0];
    if (first && looking) asked.value = first;
  } catch { /* the seat's: none to give here */ }
  if (looking && !asked.value) timer = setTimeout(() => void look(), 600);
}

const stop = onChangesInFlight((n) => {
  looking = n > 0;
  if (looking && !timer && !asked.value) timer = setTimeout(() => void look(), 300);
});
onBeforeUnmount(() => {
  stop();
  if (timer) clearTimeout(timer);
});
watch(asked, (a) => {
  error.value = null;
  if (!a && looking && !timer) timer = setTimeout(() => void look(), 300);
});

async function confirm(): Promise<void> {
  const a = asked.value;
  if (!a) return;
  busy.value = true;
  error.value = null;
  try {
    await props.hub.answerSigning(a.id, await props.sign(a.messages));
    asked.value = null;
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}

async function cancel(): Promise<void> {
  const a = asked.value;
  asked.value = null;
  if (a) await props.hub.refuseSigning(a.id).catch(() => undefined);
}
</script>

<template>
  <PresentSignDialog v-if="asked" :what="asked.what" :busy="busy" :error="error" @confirm="confirm" @cancel="cancel" />
</template>
