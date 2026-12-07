<script setup lang="ts">
// Welcome to Kuraa, for someone who already uses it on another device (0386): signed in here from the start, by the
// three words that device shows (0171) or the identity copied there (0038), in place of being asked a name and made a
// new identity, then replaced in Settings › You. The name is the identity's (0292), and the email and colour come
// with your settings (0205), taken from the other device as the identity arrives; this device's name is still asked
// (0332), suggested from the name. Your workspaces on your other devices are offered too (0376, 0387), each copied
// here only if ticked. An identity brought by words is shown, whose it is, before it is kept (0453, L2).
import { computed, onBeforeUnmount, ref, shallowRef, useId } from 'vue';
import type { HubApi, YourWorkspace } from './hubApi.js';
import type { IdentityArrived, PersonShell } from './shell.js';
import type { Settings } from './settings.js';
import { suggestDeviceName } from './deviceName.js';
import { S } from './strings.js';
import { vFocus } from './vue.js';

const props = defineProps<{ person: PersonShell; hub: HubApi; initial: Settings; askDevice: boolean }>();
/** `workspaces`: those of yours ticked, to copy here once the welcome is done (0387). */
const emit = defineEmits<{ save: [settings: Settings, deviceName?: string, workspaces?: YourWorkspace[]]; back: [] }>();

const id = useId();
const line = ref('');
const importing = ref(false);
const error = ref<string | null>(null);
/** The identity the words carried, shown before it is kept (0453, L2). */
const arrived = shallowRef<IdentityArrived | null>(null);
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

async function signIn() {
  const typed = line.value.trim();
  if (!typed || importing.value) return;
  importing.value = true;
  error.value = null;
  arrived.value = null;
  try {
    // A line pasted is kept as it is; words are first read, and whose identity they carried shown.
    if (/^kuraa-/i.test(typed)) return await keep(typed);
    const got = await props.person.arrived(typed);
    if (typeof got === 'string') error.value = got;
    else arrived.value = got;
  } finally {
    importing.value = false;
  }
}

/** The identity the words carried, kept once it is said to be yours. */
async function keepArrived() {
  const a = arrived.value;
  if (!a || importing.value) return;
  importing.value = true;
  error.value = null;
  try {
    arrived.value = null;
    await keep(a.line);
  } finally {
    importing.value = false;
  }
}

async function keep(identity: string) {
  const failed = await props.person.import(identity);
  if (failed) {
    error.value = failed;
    return;
  }
  const me = await props.person.get();
  if (!me.identity) {
    error.value = S.settings.signInNone;
    return;
  }
  signedIn.value = { name: me.identity.name };
  void bringSettings();
}

function notMine() {
  arrived.value = null;
  line.value = '';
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
    <form v-if="!signedIn" class="settings-form" @submit.prevent="signIn">
      <p class="welcome-question">{{ S.settings.signInQuestion }}</p>
      <p class="menu-facts">{{ S.settings.signInAbout }}</p>
      <div class="person-row">
        <input
          v-model="line"
          v-focus="true"
          :placeholder="S.person.linePlaceholder"
          :aria-label="S.person.lineLabel"
          :disabled="importing"
          spellcheck="false"
          autocapitalize="off"
          autocorrect="off"
          autocomplete="off"
          data-testid="welcome-line"
          @input="arrived = null"
        >
        <button type="submit" class="primary" :disabled="!line.trim() || importing" data-testid="welcome-sign-in-button">{{ importing ? S.settings.signingIn : S.person.import }}</button>
      </div>
      <p v-if="error" class="menu-facts person-error" role="status" data-testid="welcome-sign-in-error">{{ error }}</p>
      <div v-if="arrived" class="welcome-arrived" role="alert" data-testid="welcome-arrived">
        <p class="menu-facts">{{ S.person.arrived(arrived.name, arrived.id) }}</p>
        <div class="menu-actions">
          <button type="button" data-testid="welcome-arrived-not" @click="notMine">{{ S.person.arrivedNot }}</button>
          <button type="button" class="primary" :disabled="importing" data-testid="welcome-arrived-keep" @click="keepArrived">{{ S.person.arrivedKeep(arrived.name) }}</button>
        </div>
      </div>
      <div class="modal-actions">
        <button type="button" data-testid="welcome-new" @click="emit('back')">{{ S.settings.newHere }}</button>
      </div>
    </form>
    <form v-else class="settings-form" @submit.prevent="start">
      <p class="welcome-question" data-testid="welcome-signed-in">{{ S.settings.signedInAs(signedIn.name) }}</p>
      <p class="menu-facts" role="status">{{ bringing ? S.settings.bringing : S.settings.broughtAbout }}</p>
      <div v-if="askDevice" class="field">
        <div class="field-head">
          <label :for="`${id}-device`">{{ S.device.label }}</label>
        </div>
        <input :id="`${id}-device`" v-model="deviceName" v-focus="true" name="deviceName" autocomplete="off" maxlength="60" data-testid="device-name">
        <p class="menu-facts">{{ S.device.about }}</p>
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

<style scoped>
.welcome-arrived { border-left: 3px solid var(--warn); padding-left: 0.75rem; margin: 0.25rem 0 0.75rem; }
</style>
