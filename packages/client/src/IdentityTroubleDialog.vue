<script setup lang="ts">
// Something wrong with your identity? (0753 §4, in a dialog since 0759): opened from Settings › You, so the page says
// only who you are and your recovery key's state. It asks first what happened, as one choice among three, each saying
// when it is yours; then one step that does it, with Back and Cancel:
//
// - a device lost or stolen: your other devices, each with Remove… (RemoveDeviceDialog, which blocks one that kept your
//   identity and recovers it in one go);
// - someone else may have your identity: the recovery panel (RecoveryPanel), with your recovery key;
// - lost for good (no device or server keeps it, no recovery key): a new identity made in its place (0752), the button
//   itself the confirmation, saying first where your identity works here.
//
// Opened at the recovery (`start`) by Renew… and the removed banner's I have my recovery key, without a way back.
import { ref } from 'vue';
import type { DeviceRow } from './yourDevices.js';
import { S } from './strings.js';
import ModalDialog from './ModalDialog.vue';
import RecoveryPanel, { type RecoveryChoiceShown } from './RecoveryPanel.vue';

type Step = 'what' | 'device' | 'recover' | 'lost';

const props = defineProps<{
  /** Your devices other than this one, removable. */
  devices: DeviceRow[];
  /** What is known of a device (a server's, when it was last seen), as its row in Your devices says it. */
  facts: (d: DeviceRow) => string;
  /** The recovery, as RecoveryPanel takes it. */
  preview: (line: string) => Promise<RecoveryChoiceShown | string>;
  recover: (line: string, keep: string[], undo: string[]) => Promise<string | null>;
  keyName: (key: string) => string | null;
  identity: string | null;
  /** The recovery key, where it is on this device still (renewing). */
  line?: string | null;
  /** Your identity's name, signed out of to make a new one. */
  name: string;
  /** Your identity's key on this device, and working: a new one is made only if someone else may have it. */
  worksHere: boolean;
  /** Whether a new identity can be made here (the device keeps people, so that one can sign out). */
  mayMakeNew: boolean;
  /** Where to open: at the recovery, from Renew… or the removed banner. */
  start?: 'recover';
}>();
const emit = defineEmits<{ cancel: []; remove: [device: DeviceRow]; recovered: []; makeNew: [] }>();

const step = ref<Step>(props.start ?? 'what');
const picked = ref<Exclude<Step, 'what'> | null>(null);

const titles: Record<Step, string> = {
  what: S.trouble.title,
  device: S.trouble.deviceTitle,
  recover: S.person.recoverHeading,
  lost: S.trouble.lostTitle,
};
const choices = [
  { id: 'device', label: S.trouble.device, about: S.trouble.deviceAbout },
  { id: 'recover', label: S.trouble.key, about: S.trouble.keyAbout },
  { id: 'lost', label: S.trouble.lost, about: S.trouble.lostAbout },
] as const;

function next() {
  if (picked.value) step.value = picked.value;
}
</script>

<template>
  <ModalDialog labelledby="trouble-title" @escape="emit('cancel')" @backdrop="emit('cancel')">
    <div class="modal trouble" data-testid="trouble-dialog">
      <h2 id="trouble-title">{{ titles[step] }}</h2>

      <form v-if="step === 'what'" id="trouble-what" data-testid="trouble-step-what" @submit.prevent="next">
        <p>{{ S.trouble.whatAsk }}</p>
        <label v-for="c in choices" :key="c.id" class="check">
          <input v-model="picked" type="radio" name="trouble-what" :value="c.id" :data-testid="`trouble-${c.id}`">
          <span>{{ c.label }}<span class="menu-facts trouble-about">{{ c.about }}</span></span>
        </label>
      </form>

      <section v-else-if="step === 'device'" data-testid="trouble-step-device">
        <p>{{ S.trouble.deviceWhat }}</p>
        <ul v-if="devices.length" class="trouble-devices">
          <li v-for="d in devices" :key="d.key" :data-testid="`trouble-device:${d.name}`">
            <span class="trouble-device-name">{{ d.name }}</span>
            <span v-if="facts(d)" class="menu-facts">{{ facts(d) }}</span>
            <button type="button" :title="S.account.removeTitle(d.name)" :data-testid="`trouble-remove:${d.name}`" @click="emit('remove', d)">{{ S.account.remove }}</button>
          </li>
        </ul>
        <p v-else class="menu-facts" data-testid="trouble-no-devices">{{ S.trouble.noDevices }}</p>
      </section>

      <section v-else-if="step === 'recover'" data-testid="trouble-step-recover">
        <p class="menu-facts">{{ S.account.lostAbout }}</p>
        <RecoveryPanel :preview="preview" :recover="recover" :line="line ?? null" :key-name="keyName" :identity="identity" @recovered="emit('recovered')" />
      </section>

      <!-- Lost for good (0738, 0752): a new identity, made here in its place, takes what is yours from it; it claims what
           you owned and is invited back to the rest. -->
      <section v-else data-testid="account-lost-for-good">
        <p v-if="worksHere" class="trouble-warning" role="status" data-testid="trouble-works-here">{{ S.account.worksHere }}</p>
        <p>{{ S.account.lostForGoodAbout }}</p>
        <p v-if="mayMakeNew" class="menu-facts">{{ S.trouble.stays(name) }}</p>
      </section>

      <div class="modal-actions">
        <button type="button" data-testid="trouble-cancel" @click="emit('cancel')">{{ S.common.cancel }}</button>
        <button v-if="step !== 'what' && !start" type="button" data-back data-testid="trouble-back" @click="step = 'what'">{{ S.claim.back }}</button>
        <button v-if="step === 'what'" type="submit" form="trouble-what" class="primary" :disabled="!picked" data-testid="trouble-next">{{ S.claim.next }}</button>
        <button v-else-if="step === 'lost' && mayMakeNew" type="button" class="danger" data-testid="make-new-in-place" @click="emit('makeNew')">{{ S.account.makeNewInPlaceButton }}</button>
      </div>
    </div>
  </ModalDialog>
</template>

<style scoped>
.trouble section, .trouble form { display: grid; gap: var(--sp-8); }
.trouble section > *, .trouble form > * { margin: 0; }
.trouble .check { display: flex; gap: var(--sp-8); align-items: baseline; }
.trouble-about { display: block; margin-top: 2px; }
.trouble-devices { list-style: none; margin: 0; padding: 0; }
.trouble-devices li { display: flex; align-items: baseline; gap: var(--sp-8); flex-wrap: wrap; padding: var(--sp-6) 0; border-bottom: 1px solid var(--border); }
.trouble-devices li:last-child { border-bottom: none; }
.trouble-devices li > .menu-facts { flex: 1 1 12ch; min-width: 0; }
.trouble-devices button { margin-left: auto; }
.trouble-device-name { font-weight: 600; }
.trouble-warning { border-left: 3px solid var(--warn); padding-left: 0.75rem; }
</style>
