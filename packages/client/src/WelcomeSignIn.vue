<script setup lang="ts">
// Welcome to Kuraa, for someone who already uses it on another device (0386): signed in here from the start, in place
// of being asked a name and made a new identity. This device shows three words (0454), typed on the device holding
// your identity, which vouches for this one: your identity stays there. Or the identity's line pasted, which holds it
// here (0038). The name is the identity's (0292), and the email and colour come with your settings (0205), taken
// from the other device as it answers; this device's name is still asked (0332), suggested from the name. Your
// workspaces on your other devices are offered too (0376, 0387), each copied here only if ticked. Or, by the welcome's
// other link (0640), a server's account (0611, 0620), signed in to or made: the device vouched for by the server.
import { computed, onBeforeUnmount, ref, shallowRef, useId } from 'vue';
import type { HubApi, YourWorkspace } from './hubApi.js';
import type { PersonShell } from './shell.js';
import type { Settings } from './settings.js';
import { suggestDeviceName } from './deviceName.js';
import PairingCode from './PairingCode.vue';
import ServerAccount from './ServerAccount.vue';
import { S } from './strings.js';
import { vFocus } from './vue.js';

/**
 * `way`: from another device of yours, or by a server's account (0640), as the welcome's link chosen said. `at`: a
 * server a sign-in link names (0642, 0643), its account's sign-in open there.
 */
const props = defineProps<{ person: PersonShell; hub: HubApi; initial: Settings; askDevice: boolean; way: 'device' | 'account'; at?: string | null }>();
/** `workspaces`: those of yours ticked, to copy here once the welcome is done (0387). */
const emit = defineEmits<{ save: [settings: Settings, deviceName?: string, workspaces?: YourWorkspace[]]; back: [] }>();

const id = useId();
const line = ref('');
const importing = ref(false);
const error = ref<string | null>(null);
/** The line pasted instead of words (0454: your identity held here then). */
const pasting = ref(false);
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

/** Your identity's line, pasted: kept here, held on this device. */
async function signIn() {
  const typed = line.value.trim();
  if (!typed || importing.value) return;
  importing.value = true;
  error.value = null;
  try {
    // Words are shown here now, not typed (0454).
    if (!/^kuraa-/i.test(typed)) error.value = S.settings.signInAbout;
    else {
      const failed = await props.person.import(typed);
      if (failed) error.value = failed;
      else await arrivedHere();
    }
  } finally {
    importing.value = false;
  }
}

/** Your identity here, by words or a line: who you are, and your settings brought. */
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
      const s = await props.hub.you().catch(() => null);
      if (s?.name) {
        signedIn.value = { name: signedIn.value!.name, email: s.email, color: s.color };
        // Your workspaces are listed in the same store (0376): here now with your settings.
        yours.value = (await props.hub.yours().catch(() => null)) ?? [];
        return;
      }
      await new Promise((r) => setTimeout(r, 500));
    }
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
        <details :open="pasting" data-testid="welcome-paste" @toggle="pasting = ($event.target as HTMLDetailsElement).open">
          <summary>{{ S.settings.signInPaste }}</summary>
          <form v-if="pasting" class="person-row" @submit.prevent="signIn">
            <input
              v-model="line"
              v-focus
              :placeholder="S.person.linePlaceholder"
              :aria-label="S.person.lineLabel"
              :disabled="importing"
              spellcheck="false"
              autocapitalize="off"
              autocorrect="off"
              autocomplete="off"
              data-testid="welcome-line"
            >
            <button type="submit" class="primary" :disabled="!line.trim() || importing" data-testid="welcome-sign-in-button">{{ importing ? S.settings.signingIn : S.person.import }}</button>
          </form>
        </details>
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
        <!-- Back to the welcome: "I am new" only beside the words, as someone making a server's account is new too. -->
        <button type="button" data-testid="welcome-new" @click="emit('back')">{{ way === 'device' ? S.settings.newHere : S.common.back }}</button>
      </div>
    </div>
    <form v-else class="settings-form" @submit.prevent="start">
      <p class="welcome-question" data-testid="welcome-signed-in">{{ S.settings.signedInAs(signedIn.name) }}</p>
      <p class="menu-facts" role="status">{{ bringing ? S.settings.bringing : S.settings.broughtAbout }}</p>
      <div v-if="askDevice" class="field">
        <div class="field-head">
          <label :for="`${id}-device`">{{ S.device.label }}</label>
        </div>
        <input :id="`${id}-device`" v-model="deviceName" v-focus="true" name="deviceName" autocomplete="off" maxlength="60" :aria-describedby="`${id}-device-about`" data-testid="device-name">
        <p :id="`${id}-device-about`" class="field-about">{{ S.device.about }}</p>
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

