<script setup lang="ts">
// The workspace's separate copies (docs/decisions/1074): its forks (1069), each a workspace of its own, and the one they
// were made of, as far as is known here (1070); folded at the foot of People, and nothing at all where there are none.
// Each says who started it and when; one on this device, who is in it (1075), and it opens. A claim of ownership is one of them, said as
// its notice said it.
import { computed, shallowRef, watch } from 'vue';
import type { ForkHere, ForksShown } from '@kuraa-writer/core-routes';
import type { HubApi } from './api.js';
import { claimWords, joinedWords, otherCopyWords } from './claims.js';
import type { Info } from './peopleView.js';
import { S } from './strings.js';

const props = defineProps<{ info: Info; hub: HubApi | undefined; hubWorkspace: string | null }>();
/** One on this device opened, by its id on the hub's list. */
const emit = defineEmits<{ open: [id: string] }>();

const known = shallowRef<ForksShown | null>(null);
const claims = computed(() => props.info.people?.claims ?? []);
const you = computed(() => props.info.people?.people.find((p) => p.you)?.id ?? null);
// Read as the section is shown, and as a claim is heard of; where the hub does not say (a server's), the claims alone.
watch(() => [props.hubWorkspace, claims.value.length] as const, async ([id]) => {
  const said = id && props.hub ? await props.hub.forksOf(id).catch(() => null) : null;
  if (id === props.hubWorkspace) known.value = said;
}, { immediate: true });

const day = (at: number) => new Date(at).toLocaleDateString([], { dateStyle: 'medium' });
/** This one, where it is a copy itself. */
const mine = computed(() => known.value?.forks.find((f) => f.id === known.value?.workspace) ?? null);
const thisOne = computed(() => {
  const f = mine.value;
  if (!f) return null;
  return f.by.id === you.value ? S.copies.thisOneYours(day(f.at)) : S.copies.thisOne(f.by.name ?? S.claim.someone, day(f.at));
});
/** Who is in one here, the first few by name (the rest counted). */
const SHOWN = 6;
function peopleOf(here: ForkHere): string | null {
  const names = (here.people ?? []).map((p) => (p.id === you.value ? S.copies.you : p.name ?? S.claim.someone));
  if (!names.length) return null;
  const shown = names.length > SHOWN + 1 ? names.slice(0, SHOWN) : names;
  return S.copies.people(shown, names.length - shown.length);
}
interface Copy { id: string; here: ForkHere | null; text: string }
const copies = computed<Copy[]>(() => {
  const k = known.value;
  const origin = k?.origin && k.origin.id !== k.workspace ? [{ id: k.origin.id, here: k.origin.here, text: S.copies.original }] : [];
  const forks = (k?.forks ?? []).filter((f) => f.id !== k?.workspace);
  const said = new Map(claims.value.map((c) => [c.fork, `${claimWords(c)} ${joinedWords(c, you.value)}`]));
  const listed = forks.map((f) => ({ id: f.id, here: f.here, text: said.get(f.id) ?? (f.by.id === you.value ? S.copies.startedByYou(day(f.at)) : S.copies.startedBy(f.by.name ?? S.claim.someone, day(f.at))) }));
  // One made before forks had an ID of their own is known by its claim alone.
  const only = claims.value.filter((c) => !forks.some((f) => f.id === c.fork)).map((c) => ({ id: c.fork, here: null, text: said.get(c.fork)! }));
  return [...origin, ...listed, ...only];
});
/** It goes on as two (1050): the other is a copy too, though no device of the other's says so. */
const two = computed(() => (props.info.removed ? null : otherCopyWords(props.info)));
const count = computed(() => copies.value.length + (two.value ? 1 : 0));
</script>

<template>
  <details v-if="count" class="menu-details copies" data-testid="copies">
    <summary>{{ S.copies.title(count) }}</summary>
    <p v-if="thisOne" class="menu-facts" data-testid="copies-this">{{ thisOne }}</p>
    <p v-if="two" class="menu-facts" data-testid="copies-two">{{ two }}</p>
    <ul>
      <li v-for="c in copies" :key="c.id" data-testid="copy">
        <span class="copy-what"><strong v-if="c.here">{{ c.here.name }}</strong><span class="menu-facts">{{ c.text }}</span><span v-if="c.here && peopleOf(c.here)" class="menu-facts" data-testid="copy-people">{{ peopleOf(c.here) }}</span></span>
        <button v-if="c.here" type="button" :aria-label="`${S.copies.open} ${c.here.name}`" data-testid="copy-open" @click="emit('open', c.here.id)">{{ S.copies.open }}</button>
      </li>
    </ul>
    <p v-if="copies.some((c) => !c.here)" class="menu-facts">{{ S.copies.ask }}</p>
  </details>
</template>

<style scoped>
.copies summary { font-size: var(--fs-13); }
.copies ul { list-style: none; margin: var(--sp-4) 0; padding: 0; display: grid; gap: var(--sp-8); }
.copies li { display: flex; gap: var(--sp-8); align-items: center; justify-content: space-between; }
.copy-what { display: grid; }
</style>
