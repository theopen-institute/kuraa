<script setup lang="ts">
// Signing out of a device several people use (0402): Kuraa stops syncing your workspaces here until you sign in again,
// and the device is as on its first run for whoever uses it next, who may choose you to sign back in (nothing sealed:
// the device is its person's to control). Your workspaces stay unless you remove them, which waits until each one's
// newest work is on another device of yours or a server, or asks, naming those whose work is only here.
import { ref, shallowRef } from 'vue';
import type { HubApi, OnlyHere } from './hubApi.js';
import { switchPerson } from './people.js';
import { S } from './strings.js';
import ModalDialog from './ModalDialog.vue';

const props = defineProps<{
  hub: HubApi;
  /** The device keeps your workspaces out of sight while you are signed out (a phone's Files app); else anyone may open them. */
  outOfSight: boolean;
}>();
const emit = defineEmits<{ cancel: [] }>();

const remove = ref(false);
const busy = ref(false);
const error = ref<string | null>(null);
/** Removing was asked, and some have work only here: named, to keep them or remove them anyway. */
const onlyHere = shallowRef<OnlyHere[] | null>(null);

async function signOut(o: { remove: boolean; force?: boolean }) {
  if (busy.value) return;
  busy.value = true;
  error.value = null;
  try {
    const refused = await switchPerson(props.hub, null, o);
    if (refused) {
      onlyHere.value = refused.onlyHere;
      busy.value = false;
    }
  } catch (e) {
    error.value = S.onDevice.failed((e as Error).message);
    busy.value = false;
  }
}

function cancel() {
  if (!busy.value) emit('cancel');
}
</script>

<template>
  <ModalDialog labelledby="sign-out-title" @escape="cancel" @backdrop="cancel">
    <form class="modal" data-testid="sign-out-dialog" @submit.prevent="signOut({ remove })">
      <h2 id="sign-out-title">{{ S.onDevice.signOutAsk }}</h2>
      <p>{{ S.onDevice.signOutAbout }}</p>
      <template v-if="!onlyHere">
        <label class="check">
          <input v-model="remove" type="checkbox" :disabled="busy" data-testid="sign-out-remove">
          <span>{{ S.onDevice.remove }}</span>
        </label>
        <p class="menu-facts">{{ remove ? S.onDevice.removeAbout : outOfSight ? S.onDevice.signOutPhone : S.onDevice.signOutComputer }}</p>
        <p v-if="error" class="menu-facts person-error" role="status" data-testid="sign-out-error">{{ error }}</p>
        <div class="modal-actions">
          <button type="button" :disabled="busy" @click="cancel">{{ S.common.cancel }}</button>
          <button type="submit" class="primary" :disabled="busy" data-testid="sign-out-confirm">{{ busy ? S.onDevice.signingOut : S.onDevice.signOutButton }}</button>
        </div>
      </template>
      <template v-else>
        <p role="status" data-testid="sign-out-only-here">{{ S.onDevice.onlyHere(onlyHere.map((w) => w.name)) }}</p>
        <p v-if="error" class="menu-facts person-error" role="status">{{ error }}</p>
        <div class="modal-actions">
          <button type="button" :disabled="busy" data-testid="sign-out-keep" @click="signOut({ remove: false })">{{ S.onDevice.keepAndSignOut }}</button>
          <button type="button" class="danger" :disabled="busy" data-testid="sign-out-remove-anyway" @click="signOut({ remove: true, force: true })">{{ S.onDevice.removeAnyway }}</button>
        </div>
      </template>
    </form>
  </ModalDialog>
</template>
