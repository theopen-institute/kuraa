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
// - email: where a server keeps it, the account's address changed (the new one proved by a passcode, then the password);
// - password: where a vault keeps it (0620), its password changed, by the one it has.
//
// Where the server offers vaults it cannot open (0620), making an account or moving your identity to one asks who can
// open it: the server (an account, 0611), or only you (a vault, your password never leaving your devices).
//
// Opened by a link from the server's mail (0639: `given`), the server, the address and its invitation or passcode are
// filled in, the server asked as if typed: the person checks them, chooses a password and says go.
//
// What was done comes back (`done`) in words, for Settings › You (or the welcome) to say.
import { computed, onMounted, ref, shallowRef } from 'vue';
import type { AccountGiven } from './appLinks.js';
import type { AccountServer, AccountShell, ServerAccountInfo } from './shell.js';
import { S } from './strings.js';
import { vFocus } from './vue.js';

const props = defineProps<{
  account: AccountShell;
  mode: 'sign-in' | 'move-in' | 'move-out' | 'email' | 'password';
  /** The server keeping your identity (move-out). */
  kept?: ServerAccountInfo | null;
  /** Your name as set here, for an account made. */
  name?: string;
  /** Filled in by a link from the server's mail (0639): the server, and the account. */
  given?: { server: string; account: AccountGiven } | null;
}>();
const emit = defineEmits<{ done: [said: string, recoveryMade?: boolean] }>();
const T = S.serverAccount;

const address = ref('');
/** The server: asked for first; for a change of address, the one keeping your identity. */
const server = shallowRef<AccountServer | null>((props.mode === 'email' || props.mode === 'password') && props.kept ? { server: props.kept.server, name: '', accounts: { domains: null, passwordLeast: 0 } } : null);
/** In sign-in: signing in, making an account, or choosing a password anew. */
const kind = ref<'sign-in' | 'make' | 'reset'>(props.mode === 'move-in' ? 'make' : 'sign-in');
const email = ref('');
const password = ref('');
/** The new password, where a vault's is changed. */
const next = ref('');
/** Who can open your identity, where the server offers both (0620): the server (an account), or only you (a vault). */
const vault = ref(false);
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
/** Whether to ask who can open it: making an account or moving your identity to one, where the server offers vaults. */
const asksWho = computed(() => !!server.value?.accounts.vaults && (props.mode === 'move-in' || (props.mode === 'sign-in' && kind.value === 'make')));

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
  const inVault = asksWho.value && vault.value;
  if (props.mode === 'move-in') {
    const failed = await a.moveIn({ ...o, proof: proof.value!, ...(inVault ? { vault: true } : {}) });
    if (failed) return failed;
    return void emit('done', inVault ? T.movedInVault(at.name) : T.movedIn(at.name));
  }
  if (kind.value === 'sign-in') {
    const failed = await a.signIn(o);
    if (failed) return failed;
    return void emit('done', T.signedIn(at.name));
  }
  if (kind.value === 'make') {
    const failed = await a.create({ ...o, proof: proof.value!, name: yourName.value.trim(), ...(inVault ? { vault: true } : {}) });
    if (failed) return failed;
    return void emit('done', inVault ? T.madeVault(at.name) : T.made(at.name));
  }
  const failed = await a.reset({ server: at.server, proof: proof.value!, password: password.value });
  if (failed) return failed;
  choose('sign-in');
  password.value = '';
  note.value = T.reset;
});

const changePassword = () => step(async () => {
  const failed = await props.account.changePassword({ password: password.value, next: next.value });
  if (failed) return failed;
  emit('done', T.passwordChanged);
});

// From the server's mail (0639): the server asked, the address put in, and the invitation taken for a proof of it, or
// the passcode put in, for the person to confirm.
onMounted(() => {
  const g = props.given;
  if (!g || (props.mode !== 'sign-in' && props.mode !== 'move-in')) return;
  void step(async () => {
    const got = await props.account.server(g.server);
    if (typeof got === 'string') return got;
    server.value = got;
    email.value = g.account.email;
    if (g.account.invite) {
      choose('make');
      const taken = await props.account.invitation(got.server, g.account.email, g.account.invite);
      if (typeof taken === 'string') return taken;
      proof.value = taken.proof;
      if (!yourName.value.trim() || props.mode === 'sign-in') yourName.value = g.account.name || taken.name || yourName.value;
      note.value = T.fromInvitation(got.name, g.account.email);
    } else if (g.account.passcode && props.mode === 'sign-in') {
      choose(g.account.passcode.reset ? 'reset' : 'make');
      passcodeId.value = g.account.passcode.id;
      code.value = g.account.passcode.code;
      note.value = T.passcodeFilled;
    }
  });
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
      <p class="menu-facts">{{ kept?.vault ? T.moveOutExplainVault(keptName) : T.moveOutExplain(keptName) }}</p>
      <label class="server-account-field">
        <span>{{ T.password }}</span>
        <input v-model="password" v-focus type="password" autocomplete="current-password" data-testid="account-password">
      </label>
      <div class="menu-actions">
        <button type="submit" class="primary" :disabled="!password || busy" data-testid="account-move-out">{{ T.moveOutGo }}</button>
      </div>
    </form>

    <!-- A vault's password changed (0620): the one it has, and the new one. -->
    <form v-else-if="mode === 'password'" @submit.prevent="changePassword">
      <p class="menu-facts">{{ T.changePasswordExplain }}</p>
      <label class="server-account-field">
        <span>{{ T.currentPassword }}</span>
        <input v-model="password" v-focus type="password" autocomplete="current-password" data-testid="account-password">
      </label>
      <label class="server-account-field">
        <span>{{ T.newPassword }}</span>
        <input v-model="next" type="password" autocomplete="new-password" data-testid="account-new-password">
      </label>
      <p class="menu-facts">{{ T.passwordAbout(10) }}</p>
      <div class="menu-actions">
        <button type="submit" class="primary" :disabled="!password || [...next].length < 10 || busy" data-testid="account-change-password-go">{{ T.changePasswordGo }}</button>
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
        <!-- Where the server keeps it, said as it is chosen (0611); or who can open it, where the server offers vaults (0620). -->
        <p v-if="!asksWho && (mode === 'move-in' || (mode === 'sign-in' && kind === 'make'))" class="menu-facts" data-testid="account-trust">{{ T.byServerAbout }}</p>
        <fieldset v-if="asksWho" class="server-account-who" data-testid="account-who">
          <legend class="menu-facts">{{ T.keptBy }}</legend>
          <label>
            <input v-model="vault" type="radio" :value="false" data-testid="account-by-server">
            <span>{{ T.byServer }}<span class="menu-facts server-account-who-about">{{ T.byServerAbout }}</span></span>
          </label>
          <label>
            <input v-model="vault" type="radio" :value="true" data-testid="account-by-vault">
            <span>{{ T.byVault }}<span class="menu-facts server-account-who-about">{{ T.byVaultAbout }}</span></span>
          </label>
        </fieldset>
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
.server-account-who { border: 0; padding: 0; margin: var(--sp-8) 0; display: flex; flex-direction: column; gap: var(--sp-8); }
.server-account-who label { display: flex; gap: var(--sp-8); align-items: baseline; }
.server-account-who-about { display: block; }
</style>
