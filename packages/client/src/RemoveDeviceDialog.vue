<script setup lang="ts">
// Removing one of your devices (decision 0433): the one dialog for it, from Settings › You › Your devices and from
// your own device in a workspace's People. It names the device and when it was last seen, says what follows (it stops
// syncing all your workspaces, keeps its copies, and comes back by signing in again on it), asks plainly where it was
// in use within the hour, and offers, in red, "This device is lost or stolen…", which gives each workspace a new secret,
// warning that only recovering your identity shuts it out for good, the device holding it. The button says its name.
import { computed, ref } from 'vue';
import { ago } from './labels.js';
import { S } from './strings.js';
import ModalDialog from './ModalDialog.vue';

const props = defineProps<{
  /** What the device is called. */
  name: string;
  /** When it was last seen (ms since 1970), if known. */
  seen: number | null;
  /** Remove it: `elsewhere`, it may be in someone else's hands. An error message, or null. */
  remove: (elsewhere: boolean) => Promise<string | null>;
}>();
const emit = defineEmits<{ cancel: []; removed: [elsewhere: boolean] }>();

const HOUR = 60 * 60_000;
const elsewhere = ref(false);
const busy = ref(false);
const error = ref<string | null>(null);
const seenAgo = computed(() => (props.seen ? ago(props.seen) : null));
/** In use within the hour: asked plainly whether it is really gone. */
const recent = computed(() => !!props.seen && Date.now() - props.seen < HOUR);

async function confirm() {
  if (busy.value) return;
  busy.value = true;
  error.value = null;
  try {
    const why = await props.remove(elsewhere.value);
    if (why) error.value = why;
    else emit('removed', elsewhere.value);
  } finally {
    busy.value = false;
  }
}

function cancel() {
  if (!busy.value) emit('cancel');
}
</script>

<template>
  <ModalDialog labelledby="remove-device-title" @escape="cancel" @backdrop="cancel">
    <form class="modal" data-testid="remove-device-dialog" @submit.prevent="confirm">
      <h2 id="remove-device-title">{{ S.account.removeAsk(name, seenAgo) }}</h2>
      <p>{{ S.account.removeWhat }}</p>
      <p v-if="recent && seenAgo" role="alert" data-testid="remove-device-recent">{{ S.account.recentlySeen(seenAgo) }}</p>
      <label class="check remove-device-lost">
        <input v-model="elsewhere" type="checkbox" :disabled="busy" data-testid="remove-device-elsewhere">
        <span>{{ S.account.elsewhere }}</span>
      </label>
      <p v-if="elsewhere" class="menu-facts remove-device-warning" role="alert" data-testid="remove-device-elsewhere-what"><strong>{{ S.account.elsewhereWarning }}</strong> {{ S.account.elsewhereWhat }}</p>
      <p v-if="error" class="menu-facts person-error" role="status" data-testid="remove-device-error">{{ error }}</p>
      <div class="modal-actions">
        <button type="button" :disabled="busy" @click="cancel">{{ S.common.cancel }}</button>
        <button type="submit" class="danger" :disabled="busy" data-testid="remove-device-confirm">{{ busy ? S.account.removing : S.account.removeButton(name) }}</button>
      </div>
    </form>
  </ModalDialog>
</template>

<style scoped>
/* Lost or stolen, in red: the theme's red (the one for deleted text), not --warn's orange, which every Remove button wears. */
.remove-device-lost { color: var(--tok-deleted); font-weight: 600; }
.remove-device-warning { border-left: 3px solid var(--tok-deleted); padding-left: 0.75rem; margin: 0.25rem 0 0.75rem; color: var(--text); }
.remove-device-warning strong { color: var(--tok-deleted); }
</style>
