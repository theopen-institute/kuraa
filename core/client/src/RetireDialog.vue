<script setup lang="ts">
// Retiring this identity into another of yours (docs/decisions/1010-an-identity-retired-without-a-new-rule.md): which one
// stays, someone signed in on this device or one on another, by the words it shows; then what happens to each
// workspace and server, said before any of it is done: those that pass now, those an admin is asked about, and those
// that cannot pass on, left behind only once ticked; then what it waits for, this device signing out of it by itself. The other way round too: this device showing words, for another
// identity's device to retire into this one.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import type { PersonHere, RetirePlan, RetiringShown } from '@kuraa-writer/core-routes';
import type { HostApi, PairingSource } from './api.js';
import type { HubApi } from './hubApi.js';
import { notConfirmed } from './errors.js';
import { followRetirement, retireWaits } from './people.js';
import { S } from './strings.js';
import HelpTip from './HelpTip.vue';
import ModalDialog from './ModalDialog.vue';
import PairingCode from './PairingCode.vue';

const props = defineProps<{ api: HostApi; hub: HubApi; people: PersonHere[] }>();
const emit = defineEmits<{ cancel: [] }>();

/** Someone signed in here, by folder; `elsewhere`: by words typed here; `into-this`: by words shown here. */
const choice = ref<string>('elsewhere');
const step = ref<'which' | 'words' | 'show' | 'plan' | 'going'>('which');
const me = ref<string | null>(null);
const words = ref('');
const plan = shallowRef<RetirePlan | null>(null);
const asking = ref<string | null>(null);
const leave = ref<string[]>([]);
const busy = ref(false);
const error = ref<string | null>(null);
const received = ref(false);
const standing = shallowRef<RetiringShown | null>(null);

const others = computed(() => props.people.filter((p) => p.signedIn && p.keys && p.id && p.id !== me.value));
onMounted(async () => {
  me.value = (await props.api.person().catch(() => null))?.identity?.id ?? null;
  if (others.value.length) choice.value = `here:${others.value[0]!.folder}`;
});

const name = computed(() => plan.value?.to.name ?? '');
/** What passes on, each with what becomes of it: now, or once an admin says so (`asks`), which they may leave out. */
const passing = computed(() => {
  const p = plan.value;
  if (!p) return [];
  return [
    ...p.workspaces.filter((w) => !w.stays && !w.asks).map((w) => ({
      id: w.id, name: w.name,
      says: w.place === 'owner' ? (w.there ? S.retire.passesOwner(p.to.name) : S.retire.comesInOwner(p.to.name)) : w.there || !w.place ? S.retire.passes(p.to.name) : S.retire.comesIn(p.to.name),
    })),
    ...p.servers.filter((x) => !x.stays).map((x) => ({ id: x.key, name: x.name, says: S.retire.serverPasses(p.to.name, x.role) })),
  ];
});
const asks = computed(() => plan.value?.workspaces.filter((w) => w.asks) ?? []);
/** What cannot, and why: each left behind only as it is ticked. */
const staying = computed(() => {
  const p = plan.value;
  if (!p) return [];
  const why = { closed: S.retire.whyClosed, 'only-here': S.retire.whyOnlyHere, out: S.retire.whyOut };
  return [
    ...p.workspaces.flatMap((w) => (w.stays ? [{ id: w.id, name: w.name, why: why[w.stays] }] : [])),
    ...p.elsewhere.map((w) => ({ id: w.id, name: w.name, why: S.retire.whyElsewhere(w.on) })),
    ...p.servers.flatMap((x) => (x.stays ? [{ id: x.key, name: x.name, why: S.retire.whyUnreached }] : [])),
  ];
});
const ready = computed(() => staying.value.every((w) => leave.value.includes(w.id)));

async function act(fn: () => Promise<void>) {
  if (busy.value) return;
  busy.value = true;
  error.value = null;
  try {
    await fn();
  } catch (e) {
    error.value = notConfirmed(e) ? S.errors.notConfirmed : (e as Error).message;
  } finally {
    busy.value = false;
  }
}

const folder = computed(() => (choice.value.startsWith('here:') ? choice.value.slice(5) : null));
function next() {
  if (choice.value === 'into-this') return void (step.value = 'show');
  if (folder.value === null) return void (step.value = 'words');
  void act(async () => {
    plan.value = await props.api.retirePlan({ folder: folder.value! });
    step.value = 'plan';
  });
}
function typed() {
  if (!words.value.trim()) return;
  void act(async () => {
    const got = await props.api.retireWords(words.value.trim());
    asking.value = got.asking;
    try {
      plan.value = await props.api.retirePlan({ key: got.key });
    } catch (e) {
      await decline();
      throw e;
    }
    step.value = 'plan';
  });
}
function retire() {
  if (!ready.value) return;
  void act(async () => {
    if (asking.value) {
      const id = asking.value;
      // Answered once, whichever way it goes: tried again from the words.
      asking.value = null;
      try {
        await props.api.answerAsking(id, true, leave.value);
      } catch (e) {
        step.value = 'words';
        throw e;
      }
    } else {
      await props.api.retire(folder.value!, leave.value);
    }
    step.value = 'going';
    followRetirement(props.api, props.hub, (r) => (standing.value = r));
  });
}

/** The other device told no: nothing signed. */
async function decline() {
  const id = asking.value;
  asking.value = null;
  if (id) await props.api.answerAsking(id, false).catch(() => undefined);
}
function cancel() {
  if (!busy.value) emit('cancel');
}
onBeforeUnmount(() => void decline());

const showing: PairingSource = { start: () => props.api.offerPairing('succeed'), state: (id) => props.api.pairingState(id), cancel: (id) => props.api.cancelPairing(id) };
</script>

<template>
  <ModalDialog labelledby="retire-title" @escape="cancel" @backdrop="cancel">
    <form v-if="step === 'which'" class="modal" data-testid="retire-dialog" @submit.prevent="next">
      <h2 id="retire-title">{{ S.retire.title }}</h2>
      <p>{{ S.retire.about }}<HelpTip :text="S.retire.help" :about="S.retire.title" /></p>
      <fieldset class="retire-which">
        <legend class="menu-facts">{{ S.retire.into }}</legend>
        <label v-for="p in others" :key="p.folder" class="check">
          <input v-model="choice" type="radio" :value="`here:${p.folder}`" :data-testid="`retire-into:${p.name}`">
          <span>{{ S.retire.intoHere(p.name ?? '') }}</span>
        </label>
        <label class="check">
          <input v-model="choice" type="radio" value="elsewhere" data-testid="retire-into-elsewhere">
          <span>{{ S.retire.intoElsewhere }}</span>
        </label>
        <label class="check">
          <input v-model="choice" type="radio" value="into-this" data-testid="retire-into-this">
          <span>{{ S.retire.fromElsewhere }}</span>
        </label>
      </fieldset>
      <p v-if="error" class="menu-facts person-error" role="status" data-testid="retire-error">{{ error }}</p>
      <div class="modal-actions">
        <button type="button" :disabled="busy" @click="cancel">{{ S.common.cancel }}</button>
        <button type="submit" class="primary" :disabled="busy" autofocus data-testid="retire-next">{{ S.retire.next }}</button>
      </div>
    </form>

    <form v-else-if="step === 'words'" class="modal" data-testid="retire-words" @submit.prevent="typed">
      <h2 id="retire-title">{{ S.retire.title }}</h2>
      <p>{{ S.retire.words }}</p>
      <input v-model="words" :placeholder="S.account.addDevicePlaceholder" :aria-label="S.retire.wordsLabel" :disabled="busy" spellcheck="false" autocapitalize="off" autocorrect="off" autocomplete="off" data-testid="retire-words-typed">
      <p v-if="error" class="menu-facts person-error" role="status" data-testid="retire-error">{{ error }}</p>
      <div class="modal-actions">
        <button type="button" :disabled="busy" @click="cancel">{{ S.common.cancel }}</button>
        <button type="submit" class="primary" :disabled="busy || !words.trim()" data-testid="retire-words-go">{{ S.retire.next }}</button>
      </div>
    </form>

    <div v-else-if="step === 'show'" class="modal" data-testid="retire-show">
      <h2 id="retire-title">{{ S.retire.title }}</h2>
      <p v-if="received" role="status" data-testid="retire-received">{{ S.retire.received }}</p>
      <PairingCode v-else :source="showing" :about="S.retire.showAbout" @close="cancel" @paired="received = true" />
      <div v-if="received" class="modal-actions">
        <button type="button" class="primary" @click="cancel">{{ S.common.close }}</button>
      </div>
    </div>

    <form v-else-if="step === 'plan' && plan" class="modal" data-testid="retire-plan" @submit.prevent="retire">
      <h2 id="retire-title">{{ S.retire.planTitle(name) }}</h2>
      <p v-if="asking" class="menu-facts">{{ S.retire.asksAbout }}</p>
      <ul v-if="passing.length" class="retire-list">
        <li v-for="w in passing" :key="w.id" :data-testid="`retire-passes:${w.name}`"><strong>{{ w.name }}</strong> <span class="menu-facts">{{ w.says }}</span></li>
      </ul>
      <template v-if="asks.length">
        <p>{{ S.retire.asks(name) }}</p>
        <ul class="retire-list">
          <li v-for="w in asks" :key="w.id" :data-testid="`retire-asks:${w.name}`">
            <strong>{{ w.name }}</strong>
            <label class="check menu-facts"><input v-model="leave" type="checkbox" :value="w.id" :disabled="busy" :data-testid="`retire-leave:${w.name}`"><span>{{ S.retire.leaveInstead }}</span></label>
          </li>
        </ul>
      </template>
      <p class="menu-facts">{{ S.retire.carried }}<template v-if="plan.devices"> {{ S.retire.devices(plan.devices) }}</template></p>
      <fieldset v-if="staying.length" class="retire-which" data-testid="retire-staying">
        <legend>{{ S.retire.left }}</legend>
        <label v-for="w in staying" :key="w.id" class="check">
          <input v-model="leave" type="checkbox" :value="w.id" :disabled="busy" :data-testid="`retire-leave:${w.name}`">
          <span>{{ w.name }} <span class="menu-facts">({{ w.why }})</span></span>
        </label>
      </fieldset>
      <p>{{ S.retire.final }}</p>
      <p v-if="error" class="menu-facts person-error" role="status" data-testid="retire-error">{{ error }}</p>
      <div class="modal-actions">
        <button type="button" :disabled="busy" @click="cancel">{{ S.common.cancel }}</button>
        <button type="submit" class="danger" :disabled="busy || !ready" data-testid="retire-go">{{ busy ? S.retire.going : S.retire.go }}</button>
      </div>
    </form>

    <div v-else class="modal" data-testid="retire-going">
      <h2 id="retire-title">{{ S.retire.going }}</h2>
      <p role="status">{{ S.retire.passing(name) }}</p>
      <p v-for="line in standing ? retireWaits(standing) : []" :key="line" class="menu-facts">{{ line }}</p>
      <p v-if="folder === null" class="menu-facts">{{ S.retire.keepOpen }}</p>
      <div class="modal-actions"><button type="button" data-testid="retire-close" @click="cancel">{{ S.common.close }}</button></div>
    </div>
  </ModalDialog>
</template>

<style scoped>
.check { display: flex; gap: var(--sp-8); align-items: baseline; }
.retire-which { border: 0; padding: 0; margin: 0 0 var(--sp-12); display: grid; gap: var(--sp-8); }
.retire-which legend { padding: 0; margin-bottom: var(--sp-6); }
.retire-list { list-style: none; margin: 0 0 var(--sp-12); padding: 0; display: grid; gap: var(--sp-6); }
</style>
