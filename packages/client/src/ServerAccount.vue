<script setup lang="ts">
// Your identity in a server's control (docs/decisions/0611-server-held-identities.md), the page's half: an account on a
// server by an email address and a password. Three ways in, by `mode`:
//
// - sign-in: where this device has no identity yet. The server's address first (it says whether it keeps accounts, and
//   the shortest password), then Sign in, Make an account (the address proved by a passcode mailed to it), or a
//   password forgotten (a passcode, and a new one at once);
// - move-in, the bridge from your control to the server's: where this device keeps your identity, it is moved to an
//   account on the server, made for it (the address proved the same way);
// - move-out, the bridge back: where a server keeps it, the password, and this device keeps it from then on;
// - email: where a server keeps it, the account's address changed (the new one proved by a passcode, then the password).
//
// What was done comes back (`done`) in words, for Settings › You (or the welcome) to say.
import { computed, ref, shallowRef } from 'vue';
import type { AccountServer, AccountShell, ServerAccountInfo } from './shell.js';
import { S } from './strings.js';
import { vFocus } from './vue.js';

const props = defineProps<{
  account: AccountShell;
  mode: 'sign-in' | 'move-in' | 'move-out' | 'email';
  /** The server keeping your identity (move-out). */
  kept?: ServerAccountInfo | null;
  /** Your name as set here, for an account made. */
  name?: string;
}>();
const emit = defineEmits<{ done: [said: string, recoveryMade?: boolean] }>();
const T = S.serverAccount;

const address = ref('');
/** The server: asked for first; for a change of address, the one keeping your identity. */
const server = shallowRef<AccountServer | null>(props.mode === 'email' && props.kept ? { server: props.kept.server, name: '', accounts: { domains: null, passwordLeast: 0 } } : null);
/** In sign-in: signing in, making an account, or choosing a password anew. */
const kind = ref<'sign-in' | 'make' | 'reset'>(props.mode === 'move-in' ? 'make' : 'sign-in');
const email = ref('');
const password = ref('');
const yourName = ref(props.name ?? '');
const code = ref('');
/** The passcode mailed, waiting to be typed; then the proof it gave. */
const passcodeId = ref<string | null>(null);
const proof = ref<string | null>(null);
const busy = ref(false);
const error = ref<string | null>(null);
const note = ref<string | null>(null);

/** A passcode is asked for: making an account, moving your identity into one, or choosing a password anew. */
const needsProof = computed(() => props.mode === 'move-in' || props.mode === 'email' || kind.value !== 'sign-in');
/** A new password is chosen (not for a change of address, which asks the one you have). */
const choosing = computed(() => needsProof.value && props.mode !== 'email');
/** The server keeping your identity, by its host name. */
const keptName = computed(() => {
  try {
    return props.kept ? new URL(props.kept.server).host : '';
  } catch {
    return props.kept?.server ?? '';
  }
});
const least = computed(() => server.value?.accounts.passwordLeast ?? 10);

function choose(k: typeof kind.value) {
  kind.value = k;
  passcodeId.value = null;
  proof.value = null;
  code.value = '';
  error.value = null;
  note.value = null;
}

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

const sendPasscode = () => step(async () => {
  const got = await props.account.passcode(server.value!.server, email.value.trim(), kind.value === 'reset');
  if (typeof got === 'string') return got;
  passcodeId.value = got.id;
  note.value = T.passcodeSent(email.value.trim());
});

const confirm = () => step(async () => {
  const got = await props.account.confirm(server.value!.server, passcodeId.value!, code.value);
  if (typeof got === 'string') return got;
  proof.value = got.proof;
  note.value = null;
});

const finish = () => step(async () => {
  const a = props.account;
  const at = server.value!;
  const o = { server: at.server, email: email.value.trim(), password: password.value };
  if (props.mode === 'email') {
    const failed = await a.changeEmail({ proof: proof.value!, password: password.value });
    if (failed) return failed;
    return void emit('done', T.emailChanged(email.value.trim().toLowerCase()));
  }
  if (props.mode === 'move-in') {
    const failed = await a.moveIn({ ...o, proof: proof.value! });
    if (failed) return failed;
    return void emit('done', T.movedIn(at.name));
  }
  if (kind.value === 'sign-in') {
    const failed = await a.signIn(o);
    if (failed) return failed;
    return void emit('done', T.signedIn(at.name));
  }
  if (kind.value === 'make') {
    const failed = await a.create({ ...o, proof: proof.value!, name: yourName.value.trim() });
    if (failed) return failed;
    return void emit('done', T.made(at.name));
  }
  const failed = await a.reset({ server: at.server, proof: proof.value!, password: password.value });
  if (failed) return failed;
  choose('sign-in');
  password.value = '';
  note.value = T.reset;
});

const takeBack = () => step(async () => {
  const got = await props.account.moveOut(password.value);
  if (typeof got === 'string') return got;
  const said = got.recoveryMade ? T.movedOutRecovery : T.movedOut;
  emit('done', got.leftOnServer ? `${said} ${T.leftOnServer(keptName.value, got.leftOnServer)}` : said, got.recoveryMade);
});
</script>

<template>
  <div class="server-account" data-testid="server-account">
    <!-- The bridge back: the password, and this device keeps your identity. -->
    <form v-if="mode === 'move-out'" @submit.prevent="takeBack">
      <p class="menu-facts">{{ T.moveOutExplain(keptName) }}</p>
      <label class="server-account-field">
        <span>{{ T.password }}</span>
        <input v-model="password" v-focus type="password" autocomplete="current-password" data-testid="account-password">
      </label>
      <div class="menu-actions">
        <button type="submit" class="primary" :disabled="!password || busy" data-testid="account-move-out">{{ T.moveOutGo }}</button>
      </div>
    </form>

    <!-- Which server first: it says whether it keeps accounts. -->
    <form v-else-if="!server" @submit.prevent="findServer">
      <p class="menu-facts">{{ mode === 'move-in' ? T.moveInExplain : T.about }}</p>
      <label class="server-account-field">
        <span>{{ T.server }}</span>
        <input v-model="address" v-focus :placeholder="T.serverPlaceholder" spellcheck="false" autocapitalize="off" autocorrect="off" autocomplete="url" data-testid="account-server">
      </label>
      <div class="menu-actions">
        <button type="submit" class="primary" :disabled="!address.trim() || busy" data-testid="account-server-go">{{ T.serverGo }}</button>
      </div>
    </form>

    <template v-else>
      <p v-if="mode === 'email'" class="menu-facts">{{ T.changeEmailExplain(keptName) }}</p>
      <p v-else class="menu-facts" data-testid="account-server-name"><strong>{{ server.name }}</strong></p>
      <p v-if="server.accounts.domains?.length" class="menu-facts">{{ T.domains(server.accounts.domains) }}</p>

      <!-- An address proved first, where an account is made, a password chosen anew, or your identity moved here. -->
      <form v-if="needsProof && !proof" @submit.prevent="passcodeId ? confirm() : sendPasscode()">
        <label class="server-account-field">
          <span>{{ mode === 'email' ? T.newEmail : T.email }}</span>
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

      <form v-else @submit.prevent="finish">
        <label v-if="!needsProof" class="server-account-field">
          <span>{{ T.email }}</span>
          <input v-model="email" v-focus type="email" autocomplete="username" data-testid="account-email">
        </label>
        <label v-if="mode === 'sign-in' && kind === 'make'" class="server-account-field">
          <span>{{ T.name }}</span>
          <input v-model="yourName" autocomplete="name" data-testid="account-name">
        </label>
        <label class="server-account-field">
          <span>{{ kind === 'reset' ? T.newPassword : T.password }}</span>
          <input v-model="password" type="password" :autocomplete="choosing ? 'new-password' : 'current-password'" data-testid="account-password">
        </label>
        <p v-if="choosing" class="menu-facts">{{ T.passwordAbout(least) }}</p>
        <div class="menu-actions">
          <button type="submit" class="primary" :disabled="!password || (!needsProof && !email.trim()) || (kind === 'make' && mode === 'sign-in' && !yourName.trim()) || busy" data-testid="account-go">
            {{ mode === 'email' ? T.changeEmailGo : mode === 'move-in' ? T.moveInGo : kind === 'sign-in' ? T.signIn : kind === 'make' ? T.makeGo : T.resetGo }}
          </button>
        </div>
      </form>

      <!-- Sign in, make an account, or a password forgotten. -->
      <p v-if="mode === 'sign-in'" class="menu-facts server-account-kinds">
        <button v-if="kind !== 'make'" type="button" class="link" data-testid="account-to-make" @click="choose('make')">{{ T.toMake }}</button>
        <button v-if="kind !== 'sign-in'" type="button" class="link" data-testid="account-to-sign-in" @click="choose('sign-in')">{{ T.toSignIn }}</button>
        <button v-if="kind === 'sign-in'" type="button" class="link" data-testid="account-forgot" @click="choose('reset')">{{ T.forgot }}</button>
      </p>
    </template>

    <p v-if="note" class="menu-facts" role="status" data-testid="account-note">{{ note }}</p>
    <p v-if="error" class="menu-facts person-error" role="alert" data-testid="account-error">{{ error }}</p>
  </div>
</template>

<style scoped>
.server-account-field { display: flex; flex-direction: column; gap: var(--sp-4); margin: var(--sp-8) 0; }
.server-account-field input { max-width: 24em; }
.server-account-kinds { display: flex; flex-wrap: wrap; gap: var(--sp-16); }
</style>
