<script setup lang="ts">
// Your identity in a server's control (docs/decisions/0611-server-held-identities.md, 0643), the page's half: an account
// on a server, signed in to with a passkey on the server's own page (AccountApprove.vue), never a password. By `mode`:
//
// - sign-in: where this device has no identity yet. The server's address first (it says whether it keeps accounts);
//   then its page, where you sign in with your passkey, or make your account (your address proved by a passcode mailed
//   to it, your name, a passkey), or replace a lost passkey the same way;
// - move-in, the bridge from your control to the server's: where this device keeps your identity, it is moved to an
//   account on the server, made for it on its page (your address proved, a passkey made);
// - move-out, the bridge back: where a server keeps it, your passkey on its page, and this device keeps it from then on;
// - email: where a server keeps it, the account's address changed (the new one proved by a passcode, then your passkey);
// - sign-in, `again`: where a server keeps it and this device was removed or added before Kuraa 0.29 (0433, 0727), signed
//   in again at that server, as the identity kept here only: a new key, stated by the server.
//
// What was done comes back (`done`) in words, for Settings › You (or the welcome) to say.
import { computed, ref, shallowRef } from 'vue';
import AccountApprove from './AccountApprove.vue';
import type { AccountGrant, AccountServer, AccountShell, ServerAccountInfo } from './shell.js';
import { S } from './strings.js';
import { vFocus } from './vue.js';

const props = defineProps<{
  account: AccountShell;
  mode: 'sign-in' | 'move-in' | 'move-out' | 'email';
  /** The server keeping your identity (move-out, email). */
  kept?: ServerAccountInfo | null;
  /** A server to start at, as a link gave it: asked as if typed. */
  at?: string | null;
  /** Signing in again on this device (sign-in), at the server keeping your identity (`at`). */
  again?: boolean;
}>();
const emit = defineEmits<{ done: [said: string, recoveryMade?: boolean] }>();
const T = S.serverAccount;

const address = ref(props.at ?? '');
/** The server, for signing in or moving your identity to: asked for first. */
const server = shallowRef<AccountServer | null>(null);
const email = ref('');
const code = ref('');
/** The passcode mailed to a new address, waiting to be typed; then the proof it gave. */
const passcodeId = ref<string | null>(null);
const proof = ref<string | null>(null);
const busy = ref(false);
const error = ref<string | null>(null);
const note = ref<string | null>(null);

/** A server's origin as people say it: its host name. */
const hostOf = (origin: string) => {
  try {
    return new URL(origin).host;
  } catch {
    return origin;
  }
};
/** The server keeping your identity, by its host name. */
const keptName = computed(() => (props.kept ? hostOf(props.kept.server) : ''));

/** Each step, busy while it runs; what failed said. */
async function step(fn: () => Promise<string | null | void>) {
  if (busy.value) return;
  busy.value = true;
  error.value = null;
  try {
    const failed = await fn();
    if (failed) error.value = failed;
  } finally {
    busy.value = false;
  }
}

const findServer = () => step(async () => {
  const got = await props.account.server(address.value.trim());
  if (typeof got === 'string') return got;
  server.value = got;
});
if (props.at) void findServer();

const sendPasscode = () => step(async () => {
  const got = await props.account.passcode(email.value.trim());
  if (typeof got === 'string') return got;
  passcodeId.value = got.id;
  note.value = T.passcodeSent(email.value.trim());
});

const confirm = () => step(async () => {
  const got = await props.account.confirm(passcodeId.value!, code.value);
  if (typeof got === 'string') return got;
  proof.value = got.proof;
  note.value = null;
});

/** Approved on the server's page: what was asked for, done with the grant. */
const granted = (grant: AccountGrant, at: string) => step(async () => {
  const a = props.account;
  const name = server.value?.name ?? keptName.value;
  if (props.mode === 'sign-in') {
    const failed = await a.signIn({ server: at, grant, ...(props.again ? { again: true } : {}) });
    if (failed) return failed;
    return void emit('done', props.again ? S.account.againDone : T.signedIn(name));
  }
  if (props.mode === 'move-in') {
    const failed = await a.moveIn({ server: at, grant });
    if (failed) return failed;
    return void emit('done', T.movedIn(name));
  }
  if (props.mode === 'email') {
    const failed = await a.changeEmail({ proof: proof.value!, grant });
    if (failed) return failed;
    return void emit('done', T.emailChanged(email.value.trim().toLowerCase()));
  }
  const got = await a.moveOut(grant);
  if (typeof got === 'string') return got;
  const said = got.recoveryMade ? T.movedOutRecovery : T.movedOut;
  emit('done', got.leftOnServer ? `${said} ${T.leftOnServer(keptName.value, got.leftOnServer)}` : said, got.recoveryMade);
});
</script>

<template>
  <div class="server-account" data-testid="server-account">
    <!-- The bridge back: your passkey on the server's page, and this device keeps your identity. -->
    <template v-if="mode === 'move-out'">
      <p class="menu-facts">{{ T.moveOutExplain(keptName) }}</p>
      <AccountApprove :ask="account.ask" for="move-out" :name="keptName" @granted="granted" />
    </template>

    <!-- A new address: proved by a passcode, then your passkey on the server's page. -->
    <template v-else-if="mode === 'email'">
      <p class="menu-facts">{{ T.changeEmailExplain(keptName) }}</p>
      <form v-if="!proof" @submit.prevent="passcodeId ? confirm() : sendPasscode()">
        <label class="server-account-field">
          <span>{{ T.newEmail }}</span>
          <input v-model="email" v-focus type="email" autocomplete="email" :disabled="!!passcodeId" data-testid="account-email">
        </label>
        <label v-if="passcodeId" class="server-account-field">
          <span>{{ T.passcode }}</span>
          <input v-model="code" v-focus inputmode="numeric" autocomplete="one-time-code" :placeholder="T.passcodePlaceholder" data-testid="account-passcode">
        </label>
        <div class="menu-actions">
          <button v-if="!passcodeId" type="submit" class="primary" :disabled="!email.trim() || busy" data-testid="account-send-passcode">{{ T.sendPasscode }}</button>
          <button v-else type="submit" class="primary" :disabled="!code.trim() || busy" data-testid="account-confirm">{{ T.confirm }}</button>
        </div>
      </form>
      <AccountApprove v-else :ask="account.ask" for="email" :name="keptName" @granted="granted" />
    </template>

    <!-- Which server first: it says whether it keeps accounts. Moving your identity key in asks only for the server (0875). -->
    <form v-else-if="!server" @submit.prevent="findServer">
      <p v-if="mode !== 'move-in'" class="menu-facts">{{ T.about }}</p>
      <label class="server-account-field">
        <span>{{ T.server }}</span>
        <input v-model="address" v-focus :placeholder="T.serverPlaceholder" spellcheck="false" autocapitalize="off" autocorrect="off" autocomplete="url" data-testid="account-server">
      </label>
      <div class="menu-actions">
        <button type="submit" class="primary" :disabled="!address.trim() || busy" data-testid="account-server-go">{{ T.serverGo }}</button>
      </div>
    </form>

    <!-- Then its page, for your passkey (or your account made there). -->
    <template v-else>
      <p class="menu-facts" data-testid="account-server-name"><strong>{{ server.name }}</strong></p>
      <p v-if="again" class="menu-facts" data-testid="account-again">{{ T.againExplain(server.name) }}</p>
      <template v-else>
        <p v-if="server.accounts.domains?.length" class="menu-facts">{{ T.domains(server.accounts.domains) }}</p>
        <p v-if="server.accounts.byInvitation" class="menu-facts">{{ T.byInvitation }}</p>
        <p class="menu-facts" data-testid="account-trust">{{ T.byServerAbout }}</p>
      </template>
      <AccountApprove :ask="account.ask" :for="mode" :server="server.server" :name="server.name" @granted="granted" />
    </template>

    <p v-if="note" class="menu-facts" role="status" data-testid="account-note">{{ note }}</p>
    <p v-if="error" class="menu-facts person-error" role="alert" data-testid="account-error">{{ error }}</p>
  </div>
</template>

<style scoped>
.server-account-field { display: flex; flex-direction: column; gap: var(--sp-4); margin: var(--sp-8) 0; }
.server-account-field input { max-width: 24em; }
</style>
