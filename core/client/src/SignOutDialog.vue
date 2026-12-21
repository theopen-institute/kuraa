<script setup lang="ts">
// Signing out of a device several people use (0402): Kuraa stops syncing your workspaces here until you sign in again,
// and the device is as on its first run for whoever uses it next, who may choose you to sign back in (nothing sealed:
// the device is its person's to control). Your workspaces stay unless you remove them, which waits until each one's
// newest work is on another device of yours or a server, or asks, naming those whose work is only here.
//
// Your keys may go too (step 3): warned of in place, with what it costs (the recovery key only here, no other device
// known, credentials kept here alone), and asked once more where nothing would be left to sign in with. Never refused.
import { computed, onMounted, ref, shallowRef } from 'vue';
import type { HubApi, KeysHere, OnlyHere } from './hubApi.js';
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
const deleteKeys = ref(false);
const busy = ref(false);
const error = ref<string | null>(null);
/** Removing was asked, and some have work only here: named, to keep them or remove them anyway. */
const onlyHere = shallowRef<OnlyHere[] | null>(null);
/** What deleting your keys would cost, as the hub tells it. */
const keys = shallowRef<KeysHere | null>(null);
/** Your recovery key, shown to save. */
const recovery = ref<string | null>(null);
/** Deleting them asked once more: nothing would be left to sign in with. */
const lastAsk = ref(false);

onMounted(async () => {
  keys.value = await props.hub.peopleHere.keysHere().catch(() => null);
});

/** Nothing left anywhere to sign in with: no other device known, and the recovery key here only. */
const lastCopy = computed(() => keys.value?.recovery === 'here' && keys.value.others === 0);
/** What the warning says, beneath the box, in order. */
const warnings = computed(() => {
  const k = keys.value;
  if (!k) return [S.onDevice.deleteKeysWarning] as string[];
  const out: string[] = [S.onDevice.deleteKeysWarning];
  if (lastCopy.value) out.push(S.onDevice.lastCopy);
  else if (k.recovery === 'here') out.push(S.onDevice.recoveryOnlyHere);
  else if (k.others === 0) out.push(S.onDevice.noOtherDevice);
  if (k.credentials.length) out.push(S.onDevice.credentialsLost(k.credentials.map((c) => (c.account ? `${c.name} (${c.account})` : c.name))));
  return out;
});

async function showRecovery() {
  error.value = null;
  try {
    recovery.value = await props.hub.peopleHere.recoveryHere();
  } catch (e) {
    error.value = (e as Error).message;
  }
}

async function recoverySaved() {
  error.value = null;
  try {
    keys.value = await props.hub.peopleHere.recoverySavedHere();
    recovery.value = null;
  } catch (e) {
    error.value = (e as Error).message;
  }
}

async function signOut(o: { remove: boolean; force?: boolean; deleteKeys?: boolean; asked?: boolean }) {
  if (busy.value) return;
  const del = o.deleteKeys ?? deleteKeys.value;
  // What it costs known first, where it was not yet told; then, nothing left to sign in with: asked once more, saying so.
  if (del && !keys.value) keys.value = await props.hub.peopleHere.keysHere().catch(() => null);
  if (del && lastCopy.value && !o.asked) {
    lastAsk.value = true;
    return;
  }
  busy.value = true;
  error.value = null;
  try {
    const refused = await switchPerson(props.hub, null, { remove: o.remove, ...(o.force ? { force: true } : {}), ...(del ? { deleteKeys: true } : {}) });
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
      <template v-if="lastAsk">
        <h2 id="sign-out-title">{{ S.onDevice.deleteAnywayAsk }}</h2>
        <p role="alert" data-testid="sign-out-last-copy">{{ S.onDevice.lastCopy }}</p>
        <p>{{ S.onDevice.deleteAnywayAbout }}</p>
        <p v-if="error" class="menu-facts person-error" role="status">{{ error }}</p>
        <div class="modal-actions">
          <button type="button" :disabled="busy" @click="lastAsk = false">{{ S.common.cancel }}</button>
          <button type="button" class="danger" :disabled="busy" data-testid="sign-out-delete-anyway" @click="signOut({ remove, asked: true })">{{ busy ? S.onDevice.signingOut : S.onDevice.deleteAnyway }}</button>
        </div>
      </template>
      <template v-else>
        <h2 id="sign-out-title">{{ S.onDevice.signOutAsk }}</h2>
        <p>{{ S.onDevice.signOutAbout }}</p>
        <template v-if="!onlyHere">
          <label class="check">
            <input v-model="remove" type="checkbox" :disabled="busy" data-testid="sign-out-remove">
            <span>{{ S.onDevice.remove }}</span>
          </label>
          <p class="menu-facts">{{ remove ? S.onDevice.removeAbout : outOfSight ? S.onDevice.signOutPhone : S.onDevice.signOutComputer }}</p>
          <template v-if="!keys || keys.identity">
            <label class="check">
              <input v-model="deleteKeys" type="checkbox" :disabled="busy" data-testid="sign-out-delete-keys">
              <span>{{ S.onDevice.deleteKeys }}</span>
            </label>
            <div v-if="deleteKeys" class="sign-out-warning" role="alert" data-testid="sign-out-keys-warning">
              <p v-for="w in warnings" :key="w" class="menu-facts">{{ w }}</p>
              <template v-if="keys?.recovery === 'here'">
                <div v-if="recovery" class="sign-out-recovery">
                  <label class="menu-facts">{{ S.onDevice.recoveryLabel }}
                    <textarea :value="recovery" readonly rows="3" spellcheck="false" data-testid="sign-out-recovery-line" @focus="($event.target as HTMLTextAreaElement).select()" />
                  </label>
                  <button type="button" :disabled="busy" data-testid="sign-out-recovery-saved" @click="recoverySaved">{{ S.onDevice.recoverySaved }}</button>
                </div>
                <button v-else type="button" :disabled="busy" data-testid="sign-out-show-recovery" @click="showRecovery">{{ S.onDevice.showRecovery }}</button>
              </template>
            </div>
          </template>
          <p v-if="error" class="menu-facts person-error" role="status" data-testid="sign-out-error">{{ error }}</p>
          <div class="modal-actions">
            <button type="button" :disabled="busy" @click="cancel">{{ S.common.cancel }}</button>
            <button type="submit" class="primary" :class="{ danger: deleteKeys }" :disabled="busy" data-testid="sign-out-confirm">{{ busy ? S.onDevice.signingOut : S.onDevice.signOutButton }}</button>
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
      </template>
    </form>
  </ModalDialog>
</template>

<style scoped>
/* The box and its words apart, as in the other dialogs. */
.check { display: flex; gap: var(--sp-8); align-items: baseline; }
.sign-out-warning {
  border-left: 3px solid var(--warn);
  padding-left: 0.75rem;
  margin: 0.25rem 0 0.75rem;
}
.sign-out-recovery textarea {
  display: block;
  width: 100%;
  font-family: var(--mono); font-variation-settings: var(--mono-axes);
  font-size: 0.8em;
  margin: 0.25rem 0;
}
</style>
