<script setup lang="ts">
// Signing in again as someone who deleted their keys from this device as they signed out (0402, step 3): chosen under
// Use an identity already on this computer, their folder is theirs again but holds no keys. Only their own identity signs in to it: by the
// three words their other device shows (0171, 0386), their identity's line, or their recovery key. Their settings and
// the workspaces kept for them are used again, with a new key for this device; the page loads again as theirs.
import { ref } from 'vue';
import type { HubApi } from './hubApi.js';
import { switchPerson } from './people.js';
import { S } from './strings.js';
import { vFocus } from './vue.js';
import ModalDialog from './ModalDialog.vue';

const props = defineProps<{ hub: HubApi; name: string }>();

const line = ref('');
const busy = ref(false);
const error = ref<string | null>(null);

async function signIn() {
  const typed = line.value.trim();
  if (!typed || busy.value) return;
  busy.value = true;
  error.value = null;
  try {
    await props.hub.signInAgain(typed);
    location.reload();
  } catch (e) {
    error.value = (e as Error).message;
    busy.value = false;
  }
}

/** Not them: signed out, for the welcome to ask who it is. */
async function notThem() {
  if (busy.value) return;
  busy.value = true;
  error.value = null;
  try {
    await switchPerson(props.hub, null);
  } catch (e) {
    error.value = S.onDevice.failed((e as Error).message);
    busy.value = false;
  }
}
</script>

<template>
  <ModalDialog labelledby="away-title">
    <form class="modal settings-form" data-testid="away-sign-in" @submit.prevent="signIn">
      <h2 id="away-title">{{ S.onDevice.signInAs(name) }}</h2>
      <p class="menu-facts">{{ S.onDevice.signInAsAbout(name) }}</p>
      <div class="person-row">
        <input
          v-model="line"
          v-focus="true"
          :aria-label="S.onDevice.signInAsLabel"
          :placeholder="S.onDevice.signInAsLabel"
          :disabled="busy"
          spellcheck="false"
          autocapitalize="off"
          autocorrect="off"
          autocomplete="off"
          data-testid="away-line"
        >
        <button type="submit" class="primary" :disabled="!line.trim() || busy" data-testid="away-sign-in-button">{{ busy ? S.onDevice.signingInAs : S.onDevice.signInAsButton }}</button>
      </div>
      <p v-if="error" class="menu-facts person-error" role="status" data-testid="away-error">{{ error }}</p>
      <div class="modal-actions">
        <button type="button" :disabled="busy" data-testid="away-not-them" @click="notThem">{{ S.onDevice.notThem(name) }}</button>
      </div>
    </form>
  </ModalDialog>
</template>
