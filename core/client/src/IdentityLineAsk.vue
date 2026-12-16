<script setup lang="ts">
// Where a server keeps your identity (0611), your passkey on its page (0643, AccountApprove.vue), asked for one act the
// server signs (0702, identityLine.ts). There is no line to paste any more: its key is never copied.
import { onBeforeUnmount, ref } from 'vue';
import { S } from './strings.js';
import AccountApprove from './AccountApprove.vue';
import ModalDialog from './ModalDialog.vue';
import { grantLine } from './accountAsk.js';
import { askIdentityLineWith } from './identityLine.js';
import type { AccountGrant, AccountShell, ServerAccountInfo } from './shell.js';

const asked = ref<{ why: string; account: ServerAccountInfo; ask: AccountShell['ask']; done: (line: string | null) => void } | null>(null);

askIdentityLineWith((why, account, ask) => new Promise((done) => {
  // One at a time: an ask while one is open is answered with nothing.
  if (asked.value) return done(null);
  asked.value = { why, account, ask, done };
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
  a?.done(with_);
}

const granted = (grant: AccountGrant) => answer(grantLine(grant));
</script>

<template>
  <ModalDialog v-if="asked" labelledby="identity-line-title" @escape="answer(null)" @backdrop="answer(null)">
    <!-- Your passkey on the server's page, where a server keeps your identity (0611, 0643). -->
    <div class="modal naming" data-testid="account-passkey-ask">
      <h2 id="identity-line-title">{{ S.identityLine.accountTitle }}</h2>
      <p class="naming-hint">{{ S.identityLine.accountAbout(hostOf(asked.account.server), asked.account.email) }}</p>
      <AccountApprove :ask="asked.ask" for="act" :name="hostOf(asked.account.server)" @granted="granted" />
      <div class="modal-actions">
        <button type="button" @click="answer(null)">{{ S.common.cancel }}</button>
      </div>
    </div>
  </ModalDialog>
</template>
