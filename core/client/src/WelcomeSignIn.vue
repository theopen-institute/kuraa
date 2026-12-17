<script setup lang="ts">
// Welcome to Kuraa, for someone who already uses it on another device (0386): signed in here from the start, in place
// of being asked a name and made a new identity. This device shows four words (0454), typed on the device holding
// your identity, which vouches for this one: your identity stays there (0702: never a line pasted). The name is the identity's (0292), and the email and colour come with your settings (0205), taken
// from the other device as it answers; this device's name is still asked (0332), suggested from the name. Your
// workspaces on your other devices are offered too (0376, 0387), each copied here only if ticked. Or, by the welcome's
// other link (0640), a server's account (0611, 0620), signed in to or made: the device vouched for by the server. Or,
// every other device lost, your recovery key alone (0806, step 3): your servers found with it, your identity recovered
// from what they keep (0753: RecoveryPanel, the keys to keep shown first), your workspaces offered from them.
import { computed, onBeforeUnmount, ref, shallowRef, useId } from 'vue';
import type { HubApi, YourWorkspace } from './hubApi.js';
import type { PersonShell } from './shell.js';
import type { Settings } from './settings.js';
import { suggestDeviceName } from './deviceName.js';
import PairingCode from './PairingCode.vue';
import RecoveryPanel from './RecoveryPanel.vue';
import type { FoundShown } from './hubPeople.js';
import ServerAccount from './ServerAccount.vue';
import { S } from './strings.js';
import { vFocus } from './vue.js';

/**
 * `way`: from another device of yours, or by a server's account (0640), as the welcome's link chosen said. `at`: a
 * server a sign-in link names (0642, 0643), its account's sign-in open there.
 */
const props = defineProps<{ person: PersonShell; hub: HubApi; initial: Settings; askDevice: boolean; way: 'device' | 'account' | 'recovery'; at?: string | null }>();
/** `workspaces`: those of yours ticked, to copy here once the welcome is done (0387). */
const emit = defineEmits<{ save: [settings: Settings, deviceName?: string, workspaces?: YourWorkspace[]]; back: [] }>();

const id = useId();
const error = ref<string | null>(null);
/** Signed in: the identity's name, and the email and colour your settings brought, as they arrive. */
const signedIn = shallowRef<{ name: string; email?: string; color?: string } | null>(null);
/** Your settings still on their way from the other device. */
const bringing = ref(false);
/** Your workspaces your other devices hold (0376), as your settings brought them; those ticked, by id. */
const yours = shallowRef<YourWorkspace[]>([]);
const ticked = ref<string[]>([]);

/** This device's name as typed; null while it is the suggestion. */
const typedDevice = ref<string | null>(null);
const deviceName = computed({
  get: () => typedDevice.value ?? suggestDeviceName(signedIn.value?.name ?? ''),
  set: (v: string) => (typedDevice.value = v),
});

let stopped = false;
onBeforeUnmount(() => (stopped = true));

/** One of your servers by its address, where none answers by itself (0806, step 3). */
const address = ref('');
/** What your servers keep of yours, as found with your recovery key. */
const found = shallowRef<FoundShown | null>(null);

async function findYours(line: string): Promise<FoundShown | string> {
  found.value = null;
  try {
    found.value = await props.hub.peopleHere.findByRecoveryKey(line, address.value.trim() || undefined);
    return found.value;
  } catch (e) {
    return (e as Error).message;
  }
}

async function recoverYours(line: string, keep: string[], undo: string[]): Promise<string | null> {
  try {
    await props.hub.peopleHere.recoverFound(line, keep, undo);
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}

/** Your identity here, by words: who you are, and your settings brought. */
async function arrivedHere() {
  const me = await props.person.get();
  if (!me.identity) {
    error.value = S.settings.signInNone;
    return;
  }
  signedIn.value = { name: me.identity.name };
  void bringSettings();
}

/**
 * Your settings, taken from the other device in the background as the identity arrived (0205): asked for until they
 * are here, for a while, so the email and colour are yours when you start. Not here by then (the other device has no
 * store of them, or is slow), they still come, applied as they arrive.
 */
async function bringSettings() {
  bringing.value = true;
  const until = Date.now() + 10_000;
  try {
    while (!stopped && Date.now() < until) {
      const s = await props.hub.yourSettings.you().catch(() => null);
      if (s?.name) {
        signedIn.value = { name: signedIn.value!.name, email: s.email, color: s.color };
        // Your workspaces are listed in the same store (0376): here now with your settings.
        yours.value = (await props.hub.yourSettings.yours().catch(() => null)) ?? [];
        return;
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    // Your settings not here yet: your workspaces your servers keep offered all the same (0806, step 3).
    if (!stopped && !yours.value.length) yours.value = (await props.hub.yourSettings.yours().catch(() => null)) ?? [];
  } finally {
    bringing.value = false;
  }
}

function start() {
  const me = signedIn.value!;
  const settings: Settings = { ...props.initial, name: me.name, email: me.email ?? props.initial.email, color: me.color ?? props.initial.color };
  const copy = yours.value.filter((w) => ticked.value.includes(w.id));
  emit('save', settings, props.askDevice ? deviceName.value.trim() || suggestDeviceName(me.name) : undefined, copy);
}
</script>

<template>
  <div class="welcome-sign-in" data-testid="welcome-sign-in">
    <div v-if="!signedIn" class="settings-form">
      <!-- From a device of yours (0386), or a server's account (0611, 0643): whichever the welcome's link chose (0640). -->
      <template v-if="way === 'device'">
        <p class="welcome-question">{{ S.settings.signInQuestion }}</p>
        <!-- This device's words (0454), for the device holding your identity to type. -->
        <PairingCode :source="person.pairing" :about="S.settings.signInAbout" @paired="arrivedHere" />
      </template>
      <template v-else-if="way === 'recovery'">
        <p class="welcome-question">{{ S.settings.recoverQuestion }}</p>
        <p class="menu-facts">{{ S.settings.recoverHow }}</p>
        <div class="field">
          <div class="field-head">
            <label :for="`${id}-address`">{{ S.settings.recoverAddressLabel }}</label>
          </div>
          <input :id="`${id}-address`" v-model="address" name="address" autocomplete="off" spellcheck="false" autocapitalize="off" maxlength="500" data-testid="welcome-recover-address" @input="found = null">
          <p class="menu-facts">{{ S.settings.recoverAddressAbout }}</p>
        </div>
        <p v-if="found" class="menu-facts" role="status" data-testid="welcome-recover-found">{{ S.settings.recoverFound(found.servers, found.members ?? [], found.workspaces.length) }}</p>
        <!-- Found, with no settings among it (0862): a member's device keeps none, only a server of yours does (0828, 0830). -->
        <p v-if="found && !found.settings" class="menu-facts" data-testid="welcome-recover-no-settings">{{ S.settings.recoverNoSettings }}</p>
        <RecoveryPanel :preview="findYours" :recover="recoverYours" :action="S.settings.recoverAction" tid="welcome-recover" @recovered="arrivedHere" />
      </template>
      <template v-else-if="person.account">
        <p class="welcome-question">{{ S.settings.useServer }}</p>
        <p class="menu-facts">{{ S.settings.useServerHow }}</p>
        <div data-testid="welcome-account">
          <ServerAccount :key="at ?? ''" :account="person.account" mode="sign-in" :at="at ?? null" @done="arrivedHere" />
        </div>
      </template>
      <p v-if="error" class="menu-facts person-error" role="status" data-testid="welcome-sign-in-error">{{ error }}</p>
      <div class="modal-actions">
        <!-- Back to the ways in (0854), where I am new to Kuraa leads back to making an identity here. -->
        <button type="button" data-testid="welcome-back" @click="emit('back')">{{ S.common.back }}</button>
      </div>
    </div>
    <form v-else class="settings-form" @submit.prevent="start">
      <p class="welcome-question" data-testid="welcome-signed-in">{{ S.settings.signedInAs(signedIn.name) }}</p>
      <p class="menu-facts" role="status">{{ bringing ? S.settings.bringing : S.settings.broughtAbout }}</p>
      <div v-if="askDevice" class="field">
        <div class="field-head">
          <label :for="`${id}-device`">{{ S.device.label }}</label>
        </div>
        <input :id="`${id}-device`" v-model="deviceName" v-focus="true" name="deviceName" autocomplete="off" maxlength="60" data-testid="device-name">
      </div>
      <!-- Your workspaces on your other devices (0376): each copied here only if ticked (0387). -->
      <fieldset v-if="yours.length" class="pref-group welcome-yours" data-testid="welcome-yours">
        <legend>{{ S.settings.yoursLegend }}</legend>
        <p class="menu-facts">{{ S.settings.yoursAbout }}</p>
        <label v-for="w in yours" :key="w.id" class="check">
          <input v-model="ticked" type="checkbox" :value="w.id" :data-testid="`welcome-yours:${w.id}`">
          <span>{{ w.name }} <span class="muted">{{ S.settings.yoursOn(w.on, w.backups) }}</span></span>
        </label>
      </fieldset>
      <div class="modal-actions">
        <button type="submit" class="primary" data-testid="welcome-start">{{ S.settings.start }}</button>
      </div>
    </form>
  </div>
</template>

