<script setup lang="ts">
// A pairing code shown (0171): four words for another computer to type while
// both have Kuraa open, instead of a line copied and pasted. Made when shown,
// watched until taken, expired or refused, and called off when no longer shown. Watched through the page's query
// cache (0363, 0497): asked every second, once at a time, each code's answers kept under it. While it is made, its box is
// shown already, the words forming in it (0837).
import { computed, onBeforeUnmount, onMounted, shallowRef, watch } from 'vue';
import type { PairingOffer, PairingSource, PairingState } from './api.js';
import { useForApi } from './forApi.js';
import { S } from './strings.js';
import ErrorBanner from './ErrorBanner.vue';

/** `about`: a line over the words, where the heading does not say it all; `expiredAbout`: what to do once they expire unused (0875). */
const props = defineProps<{ source: PairingSource; about?: string; expiredAbout?: string }>();
const emit = defineEmits<{ close: []; paired: [] }>();

const offer = shallowRef<PairingOffer | null>(null);
const error = shallowRef<unknown>(null);
/** Closed: a code asked for meanwhile is let go of, and nothing is asked again. */
let gone = false;

// How the code shown stands: waiting until it is taken, expired or refused, and no longer asked once it is (or once
// asking failed).
const settled = shallowRef(false);
const { value: answered, error: asking } = useForApi<PairingState | null, PairingSource>(
  () => `pairing:${offer.value?.id ?? ''}`,
  () => (offer.value ? props.source : null),
  (source) => source.state(offer.value!.id),
  () => null,
  { pollMs: 1000, enabled: () => !error.value && !settled.value },
);
const state = computed<PairingState>(() => answered.value ?? 'waiting');
watch(asking, (e) => {
  if (e) error.value = e;
});
watch(state, (s) => {
  settled.value = s !== 'waiting';
  if (s === 'paired') emit('paired');
});

async function start() {
  offer.value = null;
  error.value = null;
  let made: PairingOffer;
  try {
    made = await props.source.start();
  } catch (e) {
    if (!gone) error.value = e;
    return;
  }
  if (gone) return void props.source.cancel(made.id).catch(() => undefined);
  offer.value = made;
}

onMounted(start);
onBeforeUnmount(() => {
  gone = true;
  if (offer.value && state.value === 'waiting') void props.source.cancel(offer.value.id).catch(() => undefined);
});

/** The words' places while they are made: four, of a word's widths. */
const PLACEHOLDERS = ['6ch', '4ch', '3ch', '5ch'].map((ch, i) => ({ i, ch }));

const minutes = computed(() => (offer.value ? Math.max(1, Math.round((offer.value.expires - Date.now()) / 60_000)) : 10));
const said = computed(() => {
  switch (state.value) {
    case 'paired': return S.pairing.paired;
    case 'expired': return S.pairing.expired;
    case 'refused': return S.pairing.refused;
    case 'cancelled': return S.pairing.cancelled;
    default: return S.pairing.waiting(minutes.value);
  }
});
</script>

<template>
  <div class="pairing-code" data-testid="pairing">
    <p v-if="about" class="naming-hint">{{ about }}</p>
    <!-- Being made (0837): the words' box at once, four words forming in it, so nothing is mistaken for done. -->
    <template v-if="!offer && !error">
      <output class="pairing-words making" aria-busy="true" data-testid="pairing-making">
        <span v-for="w in PLACEHOLDERS" :key="w.i" class="pairing-word-forming" :style="{ '--i': w.i, width: w.ch }" aria-hidden="true" />
      </output>
      <p class="naming-hint" role="status">{{ S.pairing.getting }}</p>
    </template>
    <template v-if="offer">
      <output class="pairing-words" :class="{ done: state !== 'waiting' }" data-testid="pairing-code">{{ offer.code }}</output>
      <p class="naming-hint" role="status" data-testid="pairing-state" :data-state="state">{{ said }}</p>
      <p v-if="state === 'expired' && expiredAbout" class="naming-hint" data-testid="pairing-expired-about">{{ expiredAbout }}</p>
    </template>
    <ErrorBanner v-if="error" :error="error" inline />
    <div class="menu-actions">
      <button v-if="error || (offer && state !== 'waiting' && state !== 'paired')" type="button" data-testid="pairing-again" @click="start">{{ S.pairing.again }}</button>
      <button v-if="state === 'waiting' && !error" type="button" data-testid="pairing-stop" @click="emit('close')">{{ S.pairing.stop }}</button>
    </div>
  </div>
</template>

