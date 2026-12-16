<script setup lang="ts">
// The project's codes (0570 step 2), where its Concepts line begins: those under its code in the workspace's codebook,
// each in its colour, under its parent, with its passages (pressed: Retrieve) and its concept maps; ＋ a code under the
// project's; Manage codes, their own page (0609). With no code of its own yet: one made, or chosen at the codebook's top.
import { nextTick, ref } from 'vue';
import type { ProjectView } from './project.js';
import { S } from './strings.js';

const props = defineProps<{ p: ProjectView }>();
const adding = ref(false);
const draft = ref('');
const input = ref<HTMLInputElement | null>(null);
async function start() {
  adding.value = true;
  draft.value = '';
  await nextTick();
  input.value?.focus();
}
async function add() {
  const label = draft.value.trim();
  draft.value = '';
  adding.value = false;
  await props.p.addCode(label);
}
</script>

<template>
  <div class="khaani-kind khaani-codes" data-testid="khaani-codes">
    <header class="khaani-kind-head">
      <h4>{{ S.codes }} <span v-if="p.root.value" class="khaani-count">{{ p.codes.value.length }}</span></h4>
      <button v-if="p.root.value" type="button" class="khaani-link khaani-quiet" :title="S.manageCodesAbout" data-testid="khaani-manage-codes" @click="p.showCodes($event)">{{ S.manageCodes }}</button>
      <button v-if="p.root.value" type="button" class="khaani-add" :title="S.addCode(p.root.value.label)" :aria-label="S.addCode(p.root.value.label)" @click="start">＋</button>
    </header>
    <p v-if="!p.codebook" class="khaani-muted">{{ S.codingOff }}</p>
    <template v-else-if="!p.root.value">
      <p class="khaani-muted">{{ p.data.value?.project?.code ? S.codeGone : S.noCode }}</p>
      <div class="khaani-code-choice">
        <button type="button" class="khaani-step-do" :disabled="p.codeBusy.value" data-testid="khaani-make-code" @click="p.makeOwnCode">{{ S.makeCode(p.name) }}</button>
        <select v-if="p.topCodes.value.length" class="khaani-kind-choice" :aria-label="S.useCode" @change="p.chooseProjectCode(($event.target as HTMLSelectElement).value)">
          <option value="">{{ S.useCode }}</option>
          <option v-for="c in p.topCodes.value" :key="c.id" :value="c.id">{{ c.label }}</option>
        </select>
      </div>
    </template>
    <template v-else>
      <p class="khaani-muted">{{ S.codesUnder(p.root.value.label) }}</p>
      <input v-if="adding" ref="input" v-model="draft" class="khaani-new" :placeholder="S.codePlaceholder" @keydown.enter.prevent="add" @keydown.escape.prevent="adding = false" @blur="add" />
      <p v-if="!p.codes.value.length && !adding" class="khaani-muted">{{ S.noCodes }}</p>
      <ul class="khaani-code-list">
        <li v-for="c in p.codes.value" :key="c.id" class="khaani-code" :style="{ paddingLeft: `${c.depth * 14}px` }" :data-testid="`khaani-code:${c.label}`">
          <span class="khaani-code-swatch" :style="{ backgroundColor: c.color ?? 'var(--muted)' }" />
          <span class="khaani-code-label">{{ c.label }}</span>
          <button type="button" class="khaani-link khaani-code-count" :title="S.retrieve(c.label)" @click="p.codebook.retrieve(c.id)">{{ S.passages(p.counts.value[c.id] ?? 0) }}</button>
          <button v-for="m in p.mapsOf(c.id)" :key="m.path" type="button" class="khaani-link" @click="p.open(m.path, $event)">{{ m.title }}</button>
        </li>
      </ul>
    </template>
  </div>
</template>
