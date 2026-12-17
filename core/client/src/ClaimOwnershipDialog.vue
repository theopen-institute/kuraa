<script setup lang="ts">
// Claiming ownership of a workspace (0753): a fork, this copy going its own way with you its owner, which the others
// join or not. A big deal, so a dialog of steps, each saying one thing, gone through in order, Back and Cancel on each,
// nothing done before the last:
//
// 1. What a claim is: it changes nothing here; your copy leaves for good; everyone else stays unless they join. With
//    what this copy knows: who owns it and when their devices were last seen, who else is in it, claims made already.
// 2. Who you are: its owner under a new identity (a reclaim), or not (a contest, said as such). Skipped where there is
//    no one else to be: no owner to name, or you own it.
// 3. What comes along, and what doesn't: the places offered back as each joins (ticked), sealed spaces that come along
//    only once one of their readers joins, invite links that stop, servers to add again.
// 4. Confirm: the workspace's name typed.
//
// After it: the claim made, and where to invite people to it (People); a claim made in the owner's place, for them,
// handed back to their new identity by a link (0862), here or later in People.
import { computed, onMounted, ref, shallowRef } from 'vue';
import type { ClaimPlan } from '@kuraa-writer/core-routes';
import type { HostApi } from './hostApi.js';
import { claimWords, joinedWords } from './claims.js';
import { ago } from './labels.js';
import { S } from './strings.js';
import { either } from './strings/wording.js';
import HandBackOwner from './HandBackOwner.vue';
import ModalDialog from './ModalDialog.vue';

const props = defineProps<{
  api: HostApi;
  /** The workspace's name, typed to confirm. */
  workspace: string;
  /** Preset: you are its owner under a new identity (the list of a lost identity's workspaces, 0752). */
  reclaim?: boolean;
}>();
const emit = defineEmits<{ cancel: []; claimed: [] }>();

const plan = shallowRef<ClaimPlan | null>(null);
/** When the owner's devices were last seen here (ms), null where never; online, a device of theirs is now. */
const ownerSeen = ref<number | null>(null);
const ownerOnline = ref(false);
const step = ref(1);
const reclaims = ref<boolean | null>(props.reclaim ? true : null);
const offer = ref(true);
const typed = ref('');
const busy = ref(false);
const error = ref<string | null>(null);
const done = ref(false);

onMounted(async () => {
  try {
    const [p, peers] = await Promise.all([props.api.claimPlan(), props.api.peers().catch(() => null)]);
    plan.value = p;
    const devices = peers?.enabled ? peers.devices : [];
    const theirs = p.owner ? devices.filter((d) => d.person === p.owner!.id) : [];
    ownerOnline.value = theirs.some((d) => d.online);
    const seen = theirs.map((d) => d.lastSeen ?? 0).filter(Boolean);
    ownerSeen.value = seen.length ? Math.max(...seen) : null;
  } catch (e) {
    error.value = (e as Error).message;
  }
});

const ownerName = computed(() => plan.value?.owner?.name || S.claim.someone);
/** Whether there is anyone to be: an owner, not you. */
const asks = computed(() => !!plan.value?.owner && plan.value.owner.id !== plan.value.you);
/** The steps gone through: 2 only where it asks. */
const steps = computed(() => (asks.value ? [1, 2, 3, 4] : [1, 3, 4]));
const at = computed(() => steps.value.indexOf(step.value) + 1);
const places = computed(() => (plan.value ? (reclaims.value ? plan.value.places.reclaiming : plan.value.places.contesting) : 0));
const others = computed(() => (plan.value?.people ?? []).filter((p) => p.id !== plan.value?.owner?.id).map((p) => p.name || S.claim.someone));
const named = computed(() => typed.value.trim() === props.workspace.trim());
const mayNext = computed(() => !!plan.value && (step.value !== 2 || reclaims.value !== null));

function next() {
  if (!mayNext.value) return;
  const i = steps.value.indexOf(step.value);
  step.value = steps.value[i + 1] ?? step.value;
}
function back() {
  const i = steps.value.indexOf(step.value);
  if (i > 0) step.value = steps.value[i - 1]!;
}

async function claim() {
  if (!named.value || busy.value) return;
  busy.value = true;
  error.value = null;
  try {
    await props.api.fork({ reclaims: asks.value && reclaims.value === true, offer: offer.value });
    done.value = true;
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}

function cancel() {
  if (busy.value) return;
  if (done.value) emit('claimed');
  else emit('cancel');
}
</script>

<template>
  <ModalDialog labelledby="claim-title" @escape="cancel" @backdrop="cancel">
    <div v-if="done" class="modal" data-testid="claim-done">
      <h2 id="claim-title">{{ S.claim.title(workspace) }}</h2>
      <p>{{ S.claim.done }}</p>
      <HandBackOwner v-if="asks && reclaims === false" :api="api" :owner="ownerName" />
      <div class="modal-actions">
        <button type="button" class="primary" data-testid="claim-close" @click="cancel">{{ S.common.done }}</button>
      </div>
    </div>
    <form v-else class="modal claim" data-testid="claim-dialog" @submit.prevent="step === 4 ? claim() : next()">
      <h2 id="claim-title">{{ S.claim.title(workspace) }}</h2>
      <p class="menu-facts">{{ S.claim.stepOf(at, steps.length) }}</p>

      <section v-if="step === 1" data-testid="claim-step-what">
        <h3>{{ S.claim.whatTitle }}</h3>
        <template v-if="plan">
          <p v-if="!plan.owner">{{ S.claim.waiting }}</p>
          <p v-else-if="plan.inIt">{{ S.claim.what }}</p>
          <p v-else>{{ S.claim.notIn }}</p>
          <p v-if="plan.owner && plan.owner.id === plan.you" class="menu-facts">{{ S.claim.youOwn }}</p>
          <p v-else-if="plan.owner" class="menu-facts" data-testid="claim-owner">
            {{ ownerOnline ? S.claim.ownerOnline(ownerName) : ownerSeen ? S.claim.ownerSeen(ownerName, ago(ownerSeen)) : S.claim.ownerNotSeen(ownerName) }}
          </p>
          <p v-if="others.length" class="menu-facts">{{ S.claim.alsoIn(others) }}</p>
          <template v-if="plan.claims.length">
            <p class="menu-facts">{{ S.claim.claimsBefore }}</p>
            <ul class="claim-list" data-testid="claim-claims">
              <li v-for="c in plan.claims" :key="c.genesis">{{ claimWords(c) }} {{ joinedWords(c, plan.you) }}</li>
            </ul>
          </template>
        </template>
      </section>

      <section v-else-if="step === 2" data-testid="claim-step-who">
        <h3>{{ S.claim.whoTitle }}</h3>
        <p>{{ S.claim.whoAsk(ownerName) }}</p>
        <label class="check">
          <input v-model="reclaims" type="radio" name="claim-who" :value="true" data-testid="claim-reclaim">
          <span>{{ S.claim.yesOwner(ownerName) }}<span class="menu-facts"> · {{ S.claim.yesOwnerAbout }}</span></span>
        </label>
        <label class="check">
          <input v-model="reclaims" type="radio" name="claim-who" :value="false" data-testid="claim-contest">
          <span>{{ S.claim.notOwner }}</span>
        </label>
        <p v-if="reclaims === false" class="claim-warning" role="alert" data-testid="claim-contest-what">{{ S.claim.notOwnerAbout(ownerName) }}</p>
      </section>

      <section v-else-if="step === 3 && plan" data-testid="claim-step-comes">
        <h3>{{ S.claim.comesTitle }}</h3>
        <p>{{ S.claim.filesStay }}</p>
        <label v-if="places" class="check">
          <input v-model="offer" type="checkbox" data-testid="claim-offer">
          <span>{{ S.claim.offer(places) }}</span>
        </label>
        <p v-else class="menu-facts">{{ S.claim.offerNone }}</p>
        <p v-if="places && !offer" class="menu-facts" role="status">{{ S.claim.notOffered }}</p>
        <ul v-if="plan.sealed.length" class="claim-list" data-testid="claim-sealed">
          <li v-for="(sp, i) in plan.sealed" :key="i">
            {{ sp.readers.length ? S.claim.sealedWaits(sp.path ?? S.claim.sealedSpace, either(sp.readers.map((r) => r.name || S.claim.someone))) : S.claim.sealedNoReader(sp.path ?? S.claim.sealedSpace) }}
          </li>
        </ul>
        <p v-if="plan.links" class="menu-facts" data-testid="claim-links">{{ S.claim.linksStop(plan.links) }}</p>
        <p v-if="plan.servers.length" class="menu-facts" data-testid="claim-servers">{{ S.claim.serversAgain(plan.servers.map((sv) => sv.name)) }}</p>
      </section>

      <section v-else-if="step === 4" data-testid="claim-step-confirm">
        <h3>{{ S.claim.confirmTitle }}</h3>
        <label for="claim-name">{{ S.claim.confirmAsk(workspace) }}</label>
        <input id="claim-name" v-model="typed" :aria-label="S.claim.confirmLabel" :disabled="busy" :data-name="workspace" spellcheck="false" autocomplete="off" data-testid="claim-name">
      </section>

      <p v-if="error" class="menu-facts person-error" role="status" data-testid="claim-error">{{ error }}</p>
      <div class="modal-actions">
        <button type="button" :disabled="busy" data-testid="claim-cancel" @click="cancel">{{ S.common.cancel }}</button>
        <button v-if="at > 1" type="button" :disabled="busy" data-back data-testid="claim-back" @click="back">{{ S.claim.back }}</button>
        <button v-if="step !== 4" type="submit" class="primary" :disabled="!mayNext" data-testid="claim-next">{{ S.claim.next }}</button>
        <button v-else type="submit" class="danger" :disabled="busy || !named" data-testid="claim-confirm">{{ busy ? S.claim.claiming : S.claim.confirm }}</button>
      </div>
    </form>
  </ModalDialog>
</template>

<style scoped>
.claim section { display: grid; gap: var(--sp-8); }
.claim section > * { margin: 0; }
.claim h3 { font-size: 1em; }
.claim .check { display: flex; gap: var(--sp-8); align-items: baseline; }
.claim-list { margin: 0; padding-left: 1.25rem; }
.claim-warning { border-left: 3px solid var(--tok-deleted); padding-left: 0.75rem; }
</style>
