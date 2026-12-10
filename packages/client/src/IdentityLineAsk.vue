<script setup lang="ts">
// Your identity's line, asked for one act (0454, identityLine.ts): pasted, used for that request, and forgotten. Where a
// server keeps your identity (0611), your account's password, for the server to lend its key for that request alone.
import { onBeforeUnmount, ref } from 'vue';
import { S } from './strings.js';
import { vFocus } from './vue.js';
import ModalDialog from './ModalDialog.vue';
import { askIdentityLineWith } from './identityLine.js';
import type { ServerAccountInfo } from './shell.js';

const asked = ref<{ why: string; account: ServerAccountInfo | null; done: (line: string | null) => void } | null>(null);
const line = ref('');

askIdentityLineWith((why, account) => new Promise((done) => {
  // One at a time: an ask while one is open is answered with nothing.
  if (asked.value) return done(null);
  line.value = '';
  asked.value = { why, account, done };
}));
/** A server's origin as people say it: its host name. */
const hostOf = (origin: string) => {
  try {
    return new URL(origin).host;
  } catch {
    return origin;
  }
};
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
    <!-- Your account's password, where a server keeps your identity (0611). -->
    <form v-if="asked.account" class="modal naming" data-testid="account-password-ask" @submit.prevent="answer(line || null)">
      <h2 id="identity-line-title">{{ asked.account.vault ? S.identityLine.vaultTitle : S.identityLine.accountTitle }}</h2>
      <p class="naming-hint">{{ (asked.account.vault ? S.identityLine.vaultAbout : S.identityLine.accountAbout)(hostOf(asked.account.server), asked.account.email) }}</p>
      <label class="field">
        <span>{{ S.serverAccount.password }}</span>
        <input v-model="line" v-focus type="password" autocomplete="current-password" data-testid="account-password-input">
      </label>
      <div class="modal-actions">
        <button type="button" @click="answer(null)">{{ S.common.cancel }}</button>
        <button type="submit" class="primary" :disabled="!line" data-testid="account-password-use">{{ S.identityLine.use }}</button>
      </div>
    </form>
    <form v-else class="modal naming" data-testid="identity-line-ask" @submit.prevent="answer(line.trim() || null)">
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
