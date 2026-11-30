<script setup lang="ts">
// A pairing code shown (0171): three words for another computer to type while
// both have Kuraa open, instead of a line copied and pasted. Made when shown,
// watched until taken, expired or refused, and called off when no longer shown.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import type { PairingOffer, PairingSource, PairingState } from './api.js';
import { S } from './strings.js';
import ErrorBanner from './ErrorBanner.vue';

const props = defineProps<{ source: PairingSource; about: string }>();
const emit = defineEmits<{ close: []; paired: [] }>();

const offer = shallowRef<PairingOffer | null>(null);
const state = ref<PairingState>('waiting');
const error = shallowRef<unknown>(null);
let poll: ReturnType<typeof setInterval> | undefined;

const stop = () => {
  clearInterval(poll);
  poll = undefined;
};

async function start() {
  stop();
  offer.value = null;
  error.value = null;
  state.value = 'waiting';
  try {
    offer.value = await props.source.start();
  } catch (e) {
    error.value = e;
    return;
  }
  const id = offer.value.id;
  poll = setInterval(() => {
    void props.source.state(id).then((s) => {
      if (offer.value?.id !== id) return;
      state.value = s;
      if (s !== 'waiting') stop();
      if (s === 'paired') emit('paired');
    }, (e: unknown) => {
      stop();
      error.value = e;
    });
  }, 1000);
}

onMounted(start);
onBeforeUnmount(() => {
  stop();
  if (offer.value && state.value === 'waiting') void props.source.cancel(offer.value.id).catch(() => undefined);
});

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
    <p class="naming-hint">{{ about }}</p>
    <p v-if="!offer && !error" class="naming-hint">{{ S.pairing.getting }}</p>
    <template v-if="offer">
      <output class="pairing-words" :class="{ done: state !== 'waiting' }" data-testid="pairing-code">{{ offer.code }}</output>
      <p class="naming-hint" role="status" data-testid="pairing-state" :data-state="state">{{ said }}</p>
    </template>
    <ErrorBanner v-if="error" :error="error" inline />
    <div class="menu-actions">
      <button v-if="error || (offer && state !== 'waiting' && state !== 'paired')" type="button" data-testid="pairing-again" @click="start">{{ S.pairing.again }}</button>
      <button v-if="state === 'waiting' && !error" type="button" data-testid="pairing-stop" @click="emit('close')">{{ S.pairing.stop }}</button>
    </div>
  </div>
</template>

