<script setup lang="ts">
// Signing in again as someone who deleted their keys from this device as they signed out (0402, step 3): chosen under
// Use an identity already on this computer, their folder is theirs again but holds no keys. Only their own identity signs
// in to it: by their recovery key (0702: never the identity's line, as its key is never copied), a recovery as at every
// door (0753: RecoveryPanel, the keys to keep shown first). Their settings and the workspaces kept for them are used
// again, with a new key for this device; the page loads again as theirs.
import { ref } from 'vue';
import type { HubApi } from './hubApi.js';
import { switchPerson } from './people.js';
import { S } from './strings.js';
import ModalDialog from './ModalDialog.vue';
import RecoveryPanel, { type RecoveryChoiceShown } from './RecoveryPanel.vue';

const props = defineProps<{ hub: HubApi; name: string }>();

const busy = ref(false);
const error = ref<string | null>(null);
const said = (e: unknown) => (e as Error).message;

async function preview(line: string): Promise<RecoveryChoiceShown | string> {
  return props.hub.peopleHere.signInPreview(line).catch(said);
}
async function signIn(line: string, keep: string[], undo: string[]): Promise<string | null> {
  busy.value = true;
  try {
    await props.hub.peopleHere.signInAgain(line, keep, undo);
    return null;
  } catch (e) {
    busy.value = false;
    return said(e);
  }
}

/** Signed in: the page loads again as theirs. */
function reload() {
  location.reload();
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
    <div class="modal settings-form" data-testid="away-sign-in">
      <h2 id="away-title">{{ S.onDevice.signInAs(name) }}</h2>
      <p class="menu-facts">{{ S.onDevice.signInAsAbout(name) }}</p>
      <RecoveryPanel :preview="preview" :recover="signIn" :action="S.onDevice.signInAsButton" tid="away" @recovered="reload" />
      <p v-if="error" class="menu-facts person-error" role="status" data-testid="away-not-them-error">{{ error }}</p>
      <div class="modal-actions">
        <button type="button" :disabled="busy" data-testid="away-not-them" @click="notThem">{{ S.onDevice.notThem(name) }}</button>
      </div>
    </div>
  </ModalDialog>
</template>
