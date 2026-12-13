<script setup lang="ts">
// Removing one of your devices (decision 0433): the one dialog for it, from Settings › You › Your devices and from
// your own device in a workspace's People. It names the device and when it was last seen, says what follows (it stops
// syncing all your workspaces, keeps its copies, and comes back by signing in again on it), asks plainly where it was
// in use within the hour, and offers, in red, "This device is lost or stolen…", which gives each workspace a new
// secret. The button says the device's name.
//
// Lost or stolen, where your identity is on this device (0435): the device still holds your identity, so it is
// recovered at once, in the same dialog: the recovery key used where it is still here, else pasted (checked to be
// yours before anything is done); your other devices listed by name, kept unless unticked; the device blocked, then
// your identity recovered with its key and the unticked ones dropped. It ends with the new recovery key, to save, and
// your other devices, which keep syncing and sign in again to vouch or recover. Without a recovery key it blocks
// alone, warning plainly that whoever has the device can still act as you. Where your identity is not here, the
// warning says to recover it from Settings › You.
//
// Since 0454 one device keeps your identity (0473, W2): a lost device that does not (`holds` false, or this one keeps
// it alone) held only its own key, and removing it is enough: no recovery is offered. One that does is recovered from
// here even where this device has not the identity's key: recovered first (this device then keeps it), then removed.
//
// A server's place (0533) goes with the browsers signing in through it, named here, as they are signed out with it.
import { computed, onMounted, ref, shallowRef } from 'vue';
import { ago } from './labels.js';
import type { PersonInfo, PersonShell } from './shell.js';
import { S } from './strings.js';
import ModalDialog from './ModalDialog.vue';
import LostCredentials from './LostCredentials.vue';

const props = defineProps<{
  /** What the device is called. */
  name: string;
  /** When it was last seen (ms since 1970), if known. */
  seen: number | null;
  /** Remove it: `elsewhere`, it may be in someone else's hands. An error message, or null. */
  remove: (elsewhere: boolean) => Promise<string | null>;
  /** Its signing key, and you on this device: lost or stolen, your identity is recovered here (0435). */
  deviceKey?: string;
  person?: PersonShell | null;
  /** Whether the device keeps your identity, as your settings say (0454); null or absent: not known. */
  holds?: boolean | null;
  /** A server's place: the browsers signing in through it, removed with it (0533). */
  browsers?: string[];
}>();
/** `recovered`: lost or stolen, and your identity recovered too. */
const emit = defineEmits<{ cancel: []; removed: [elsewhere: boolean, recovered: boolean] }>();

const HOUR = 60 * 60_000;
const elsewhere = ref(false);
const busy = ref(false);
const error = ref<string | null>(null);
const seenAgo = computed(() => (props.seen ? ago(props.seen) : null));
/** In use within the hour: asked plainly whether it is really gone. */
const recent = computed(() => !!props.seen && Date.now() - props.seen < HOUR);

// Recovering your identity, lost or stolen (0435) ------------------------------------

const me = shallowRef<PersonInfo | null>(null);
/** The recovery key still on this device, if it is. */
const keyHere = ref<string | null>(null);
const pasted = ref('');
onMounted(async () => {
  if (!props.person || !props.deviceKey) return;
  me.value = await props.person.get().catch(() => null);
  if (me.value?.identity?.recovery === 'here') keyHere.value = await props.person.recoveryLine();
});
/**
 * Whether the device may hold your identity's key (0473, W2): not where this device keeps it alone, nor where your
 * settings say another keeps it; otherwise (it does, or a copy from before 0454 may be anywhere) it may.
 */
const mayHold = computed(() => {
  const id = me.value?.identity;
  if (id?.keyHere && id.only === true) return false;
  return props.holds !== false;
});
/** Your identity known here, and the device may hold it: recovered here. */
const canRecover = computed(() => !!props.person && !!props.deviceKey && !!me.value?.identity && mayHold.value);
/** Removing it is enough: it held only its own key. */
const keyOnly = computed(() => !!me.value?.identity && !mayHold.value);
/** Recovered already, where it is recovered first (the identity's key not here), its removal still to do. */
const recoveredFirst = ref(false);
const recoveryKey = computed(() => keyHere.value ?? pasted.value.trim());
const short = (k: string) => `${k.slice(0, 8)}…`;
/** Your other devices: neither this one nor the one lost; each kept unless unticked. */
const others = computed(() =>
  (me.value?.keys ?? [])
    .filter((k) => !k.thisComputer && k.key !== props.deviceKey)
    .map((k) => ({ key: k.key, name: k.names?.[0] ?? S.account.unnamed(short(k.key)), serverDevice: !!k.held })),
);
const dropped = ref<string[]>([]);
const keep = (key: string, kept: boolean) => {
  dropped.value = kept ? dropped.value.filter((k) => k !== key) : [...dropped.value, key];
};
/** The keys the recovery keeps: your other devices ticked, and those alone (0708); the lost one never. */
const kept = () => others.value.map((d) => d.key).filter((k) => !dropped.value.includes(k));
/** Whether the host's suggestion was looked at (0708): devices it does not suggest unticked, once, and said. */
const suggestedSeen = ref(false);
const unticked = ref<string[]>([]);
/** Blocked already (the recovery that followed failed): only the recovery is tried again. */
const blocked = ref(false);
/** Recovered: the last step, the new recovery key to save. */
const recovered = ref(false);
const saved = ref(false);
const copiedNote = ref(false);

const confirmLabel = computed(() => {
  if (busy.value) return elsewhere.value && canRecover.value && recoveryKey.value ? S.account.recovering : S.account.removing;
  if (!elsewhere.value) return S.account.removeButton(props.name);
  if (!canRecover.value || recoveredFirst.value) return S.account.removeButton(props.name);
  if (blocked.value) return S.account.recoverAgain;
  return recoveryKey.value ? S.account.blockRecover(props.name) : S.account.blockOnly(props.name);
});

async function confirm() {
  if (busy.value) return;
  busy.value = true;
  error.value = null;
  try {
    const line = elsewhere.value && canRecover.value ? recoveryKey.value : '';
    // The recovery key checked to be yours before anything is done, so a wrong one leaves the device as it was.
    if (line) {
      const who = await props.person!.previewRecovery(line);
      if (typeof who === 'string') return void (error.value = who);
      if (who.id !== me.value!.identity!.id) return void (error.value = S.account.recoverNotYours);
      // Devices your identity vouched for by a key this device never knew as yours (0708): whoever has the lost device
      // may have added them. Unticked once, and said, for the person to tick those that are theirs and confirm again.
      if (!suggestedSeen.value && who.suggested) {
        suggestedSeen.value = true;
        const doubted = others.value.filter((d) => !dropped.value.includes(d.key) && !who.suggested!.includes(d.key));
        if (doubted.length) {
          dropped.value = [...dropped.value, ...doubted.map((d) => d.key)];
          unticked.value = doubted.map((d) => d.name);
          return;
        }
      }
    }
    // The identity's key not here (0454: another device keeps it, the one lost): recovered first, which needs no key
    // but the recovery key and leaves it kept here, then the device removed with it (0473, W2).
    // (null: nowhere here; absent, an older host, which kept it here.)
    if (line && me.value?.identity?.keyHere === null) {
      if (!recoveredFirst.value) {
        const why = await props.person!.recover(line, kept());
        if (why) return void (error.value = why);
        recoveredFirst.value = true;
      }
      const why = await props.remove(true);
      if (why) return void (error.value = S.account.recoveredNotRemoved(props.name, why));
      recovered.value = true;
      return;
    }
    if (!blocked.value) {
      const why = await props.remove(elsewhere.value);
      if (why) return void (error.value = why);
      if (!line) return emit('removed', elsewhere.value, false);
      blocked.value = true;
    }
    const why = await props.person!.recover(line, kept());
    if (why) return void (error.value = S.account.blockedNotRecovered(props.name, why));
    recovered.value = true;
  } finally {
    busy.value = false;
  }
}

async function copyNew() {
  copiedNote.value = !!(await props.person?.copyRecovery());
}
async function savedNew() {
  const why = await props.person?.recoverySaved();
  if (why) error.value = why;
  else saved.value = true;
}
/** Your devices kept, named in the last step. */
const keptNames = computed(() => others.value.filter((d) => !dropped.value.includes(d.key)).map((d) => d.name));

function cancel() {
  if (busy.value) return;
  // Blocked already, though not recovered (or recovered, not yet removed): closing says so to the page beneath.
  if (recovered.value || blocked.value || recoveredFirst.value) emit('removed', true, recovered.value || recoveredFirst.value);
  else emit('cancel');
}
</script>

<template>
  <ModalDialog labelledby="remove-device-title" @escape="cancel" @backdrop="cancel">
    <div v-if="recovered" class="modal" data-testid="remove-device-recovered">
      <h2 id="remove-device-title">{{ S.account.recoveredTitle(name) }}</h2>
      <p>{{ S.account.recoveredWhat }}</p>
      <div v-if="!saved" class="menu-actions">
        <button type="button" data-testid="remove-device-copy-recovery" @click="copyNew">{{ S.person.copyRecovery }}</button>
        <button type="button" data-testid="remove-device-recovery-saved" @click="savedNew">{{ S.person.recoverySaved }}</button>
      </div>
      <p v-if="copiedNote && !saved" class="menu-facts" role="status">{{ S.person.recoveryCopied }}</p>
      <p v-if="saved" class="menu-facts" role="status" data-testid="remove-device-recovery-removed">{{ S.person.recoveryRemoved }}</p>
      <p v-if="keptNames.length" class="menu-facts" data-testid="remove-device-others">{{ S.account.recoveredOthers(keptNames) }}</p>
      <!-- The list to end with (0454): what the lost device had, to change where it was made. -->
      <LostCredentials v-if="person" :person="person" />
      <p v-if="error" class="menu-facts person-error" role="status" data-testid="remove-device-error">{{ error }}</p>
      <div class="modal-actions">
        <button type="button" class="primary" data-testid="remove-device-done" @click="cancel">{{ S.common.done }}</button>
      </div>
    </div>
    <form v-else class="modal" data-testid="remove-device-dialog" @submit.prevent="confirm">
      <h2 id="remove-device-title">{{ S.account.removeAsk(name, seenAgo) }}</h2>
      <p>{{ S.account.removeWhat }}</p>
      <p v-if="browsers?.length" data-testid="remove-device-browsers">{{ S.account.removeBrowsers(browsers) }}</p>
      <p v-if="recent && seenAgo" role="alert" data-testid="remove-device-recent">{{ S.account.recentlySeen(seenAgo) }}</p>
      <label class="check remove-device-lost">
        <input v-model="elsewhere" type="checkbox" :disabled="busy || blocked" data-testid="remove-device-elsewhere">
        <span>{{ S.account.elsewhere }}</span>
      </label>
      <!-- Your identity here: recovered at once. -->
      <div v-if="elsewhere && canRecover" class="remove-device-recover" data-testid="remove-device-recover">
        <p class="menu-facts">{{ S.account.recoverWhat(name) }}</p>
        <p v-if="keyHere" class="menu-facts" data-testid="remove-device-key-here">{{ S.account.recoverKeyHere }}</p>
        <template v-else>
          <label class="menu-facts" for="remove-device-key">{{ S.account.recoverKeyAsk }}</label>
          <input id="remove-device-key" v-model="pasted" :placeholder="S.person.recoverPlaceholder" :aria-label="S.account.recoverKeyLabel" :disabled="busy" spellcheck="false" autocapitalize="off" autocorrect="off" data-testid="remove-device-key">
          <p v-if="!pasted.trim()" class="remove-device-warning" role="alert" data-testid="remove-device-no-key">{{ S.account.recoverNoKey(name) }}</p>
        </template>
        <template v-if="others.length && recoveryKey">
          <p class="menu-facts">{{ S.account.keepAsk }}</p>
          <label v-for="d in others" :key="d.key" class="check" :data-testid="`remove-device-keep:${d.name}`">
            <input type="checkbox" :checked="!dropped.includes(d.key)" :disabled="busy || blocked" @change="keep(d.key, ($event.target as HTMLInputElement).checked)">
            <span>{{ d.name }}<span v-if="d.serverDevice" class="menu-facts"> · {{ S.account.serverDevice }}</span></span>
          </label>
          <p v-if="unticked.length" class="menu-facts" role="status" data-testid="remove-device-unticked">{{ S.account.notSuggested(unticked) }}</p>
        </template>
      </div>
      <!-- It held only its own key (0473, W2): removed, it is out; its workspaces get new secrets. -->
      <p v-else-if="elsewhere && keyOnly" class="menu-facts" data-testid="remove-device-key-only">{{ S.account.keyOnlyWhat(name) }}</p>
      <!-- Your identity elsewhere: what is left to do, from Settings › You. -->
      <p v-else-if="elsewhere" class="menu-facts remove-device-warning" role="alert" data-testid="remove-device-elsewhere-what"><strong>{{ S.account.elsewhereWarning }}</strong> {{ S.account.elsewhereWhat }}</p>
      <p v-if="error" class="menu-facts person-error" role="status" data-testid="remove-device-error">{{ error }}</p>
      <div class="modal-actions">
        <button type="button" :disabled="busy" @click="cancel">{{ S.common.cancel }}</button>
        <button type="submit" class="danger" :disabled="busy" data-testid="remove-device-confirm">{{ confirmLabel }}</button>
      </div>
    </form>
  </ModalDialog>
</template>

<style scoped>
/* Lost or stolen, in red: the theme's red (the one for deleted text), not --warn's orange, which every Remove button wears. */
.remove-device-lost { color: var(--tok-deleted); font-weight: 600; }
.remove-device-recover { display: grid; gap: var(--sp-8); margin: 0.25rem 0 0.75rem; padding-left: 0.75rem; border-left: 3px solid var(--tok-deleted); }
.remove-device-recover p { margin: 0; }
.remove-device-recover .check { display: flex; gap: var(--sp-8); align-items: baseline; }
.remove-device-warning { border-left: 3px solid var(--tok-deleted); padding-left: 0.75rem; margin: 0.25rem 0 0.75rem; color: var(--text); }
.remove-device-recover .remove-device-warning { border: 0; padding: 0; margin: 0; color: var(--tok-deleted); font-weight: 600; }
.remove-device-warning strong { color: var(--tok-deleted); }
</style>
