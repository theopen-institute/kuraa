<script setup lang="ts">
// Your identity's line, asked for one act (0454, identityLine.ts): pasted, used for that request, and forgotten.
import { onBeforeUnmount, ref } from 'vue';
import { S } from './strings.js';
import ModalDialog from './ModalDialog.vue';
import { askIdentityLineWith } from './identityLine.js';

const asked = ref<{ why: string; done: (line: string | null) => void } | null>(null);
const line = ref('');

askIdentityLineWith((why) => new Promise((done) => {
  // One at a time: an ask while one is open is answered with nothing.
  if (asked.value) return done(null);
  line.value = '';
  asked.value = { why, done };
}));
onBeforeUnmount(() => {
  askIdentityLineWith(null);
  answer(null);
});

function answer(with_: string | null): void {
  const a = asked.value;
  asked.value = null;
  line.value = '';
  a?.done(with_);
}
</script>

<template>
  <ModalDialog v-if="asked" labelledby="identity-line-title" @escape="answer(null)" @backdrop="answer(null)">
    <form class="modal naming" data-testid="identity-line-ask" @submit.prevent="answer(line.trim() || null)">
      <h2 id="identity-line-title">{{ S.identityLine.title }}</h2>
      <p class="naming-hint">{{ S.identityLine.about }}</p>
      <label class="field">
        <span>{{ S.identityLine.label }}</span>
        <textarea v-model="line" rows="3" autocomplete="off" spellcheck="false" :placeholder="S.identityLine.placeholder" data-testid="identity-line-input" />
      </label>
      <div class="modal-actions">
        <button type="button" @click="answer(null)">{{ S.common.cancel }}</button>
        <button type="submit" class="primary" :disabled="!line.trim()" data-testid="identity-line-use">{{ S.identityLine.use }}</button>
      </div>
    </form>
  </ModalDialog>
</template>
