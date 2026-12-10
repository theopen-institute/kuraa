<script setup lang="ts">
// A kind's heading (0570): its name and how many (pressed: the kind's own page, unless it is that page), and ＋, a new
// document of the kind by a title typed here; where its shape requires what it is written from (a field memo's
// observation, 0586), that chosen next.
import { nextTick, ref } from 'vue';
import { KIND, type Kind } from './method.js';
import type { ProjectView } from './project.js';
import { S } from './strings.js';

const props = defineProps<{ p: ProjectView; kind: Kind; link?: boolean }>();
const adding = ref(false);
const draft = ref('');
const input = ref<HTMLInputElement | null>(null);
const plus = ref<HTMLButtonElement | null>(null);
async function start() {
  adding.value = true;
  draft.value = '';
  await nextTick();
  input.value?.focus();
}
async function add() {
  const t = draft.value.trim();
  draft.value = '';
  adding.value = false;
  if (!t) return;
  const from = await props.p.chooseFrom(props.kind, plus.value);
  if (from === false) return;
  await props.p.make(props.kind, t, { from: from ?? undefined });
}
</script>

<template>
  <header class="khaani-kind-head">
    <!-- One line, so the space before the count is kept. -->
    <h4><button v-if="link" type="button" class="khaani-head-link" :title="S.showKind(KIND[kind].many)" :data-testid="`khaani-show-kind:${kind}`" @click="p.showKind(kind, $event)">{{ KIND[kind].many }}</button><template v-else>{{ KIND[kind].many }}</template> <span class="khaani-count">{{ p.ofKind(kind).length }}</span></h4>
    <button ref="plus" type="button" class="khaani-add" :title="S.add(KIND[kind].one)" :aria-label="S.add(KIND[kind].one)" @click="start">＋</button>
  </header>
  <input v-if="adding" ref="input" v-model="draft" class="khaani-new" :placeholder="S.titlePlaceholder(KIND[kind].one)" @keydown.enter.prevent="add" @keydown.escape.prevent="adding = false" @blur="add" />
</template>
