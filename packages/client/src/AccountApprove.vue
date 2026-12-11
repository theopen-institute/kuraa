<script setup lang="ts">
// Your passkey used on a server's page, for something here (docs/decisions/0640, accountAsk.ts): Continue in your
// browser asks the server, opens its page, and waits; the page sends you back by a link, or its code is typed here. The
// grant (the ask, its code, the secret kept here) is given back (`granted`), for what asked to go on with.
import { computed, onBeforeUnmount, ref } from 'vue';
import { codeOf, newSecret, waitForCode } from './accountAsk.js';
import type { AccountAskFor, AccountGrant, AccountShell } from './shell.js';
import { S } from './strings.js';
import { usePlatform } from './webPlatform.js';
import { vFocus } from './vue.js';

const props = defineProps<{
  /** How the ask is made: the account shell's (Settings › You, the welcome), or the host's for an act (identityLine.ts). */
  ask: AccountShell['ask'];
  for: AccountAskFor;
  /** The server: to sign in to, or move your identity to; else the one keeping it. */
  server?: string;
  /** Its name, as people say it. */
  name: string;
}>();
const emit = defineEmits<{ granted: [grant: AccountGrant, server: string] }>();
const T = S.serverAccount;
const platform = usePlatform();

const asked = ref<{ id: string; url: string; server: string; secret: string } | null>(null);
const typed = ref('');
const busy = ref(false);
const error = ref<string | null>(null);
let stop: (() => void) | null = null;
onBeforeUnmount(() => stop?.());

/** The page opened in the browser, as other addresses are (never in this window). */
function openPage(url: string) {
  const open = platform().get('open');
  if (open) open.link(url);
  else window.open(url, '_blank', 'noopener');
}

async function start() {
  if (busy.value) return;
  busy.value = true;
  error.value = null;
  try {
    const { secret, hash } = await newSecret();
    const got = await props.ask({ ...(props.server ? { server: props.server } : {}), for: props.for, hash });
    if (typeof got === 'string') return void (error.value = got);
    stop?.();
    asked.value = { ...got, secret };
    stop = waitForCode(got.id, (code) => finish(code));
    openPage(got.url);
  } finally {
    busy.value = false;
  }
}

function finish(code: string) {
  const a = asked.value;
  if (!a) return;
  stop?.();
  stop = null;
  emit('granted', { ask: a.id, code, secret: a.secret }, a.server);
}

function typedIn() {
  const code = codeOf(typed.value);
  if (!code) return void (error.value = T.approveNotCode);
  finish(code);
}

const about = computed(() => T.approveAbout(props.name, T.approveWhat(props.for)));
</script>

<template>
  <div class="account-approve" data-testid="account-approve">
    <template v-if="!asked">
      <p class="menu-facts">{{ about }}</p>
      <div class="menu-actions">
        <button v-focus type="button" class="primary" :disabled="busy" data-testid="account-approve-open" @click="start">{{ T.approveOpen }}</button>
      </div>
    </template>
    <form v-else @submit.prevent="typedIn">
      <p class="menu-facts" role="status" data-testid="account-approve-waiting">{{ T.approveWaiting(name) }}</p>
      <p class="menu-facts"><button type="button" class="link" data-testid="account-approve-again" @click="openPage(asked.url)">{{ T.approveAgain }}</button></p>
      <label class="account-approve-field">
        <span>{{ T.approveTyped }}</span>
        <input v-model="typed" inputmode="numeric" autocomplete="one-time-code" :placeholder="T.passcodePlaceholder" data-testid="account-approve-code">
      </label>
      <div class="menu-actions">
        <button type="submit" :disabled="!typed.trim()" data-testid="account-approve-go">{{ T.approveGo }}</button>
      </div>
    </form>
    <p v-if="error" class="menu-facts person-error" role="alert" data-testid="account-approve-error">{{ error }}</p>
  </div>
</template>

<style scoped>
.account-approve-field { display: flex; flex-direction: column; gap: var(--sp-4); margin: var(--sp-8) 0; }
.account-approve-field input { max-width: 12em; }
</style>
