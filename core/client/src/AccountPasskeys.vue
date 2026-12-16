<script setup lang="ts">
// Your account's passkeys, where a server keeps your identity (docs/decisions/0702): listed as the server lists them for
// this device, one removed, another added by a link this device asks for (opened in your browser: a passkey is added
// only from a device of yours, or by mail where you chose that), and whether mail may add one. Removing one and that
// choice are acts the server signs, approved by a passkey on its page (hostApi's 428), as every act for your identity.
import { ref } from 'vue';
import type { AccountPasskeys, AccountShell } from './shell.js';
import { S } from './strings.js';
import { usePlatform } from './webPlatform.js';

const props = defineProps<{ account: AccountShell; email: string }>();
const T = S.serverAccount;
const platform = usePlatform();

const kept = ref<AccountPasskeys | null>(null);
const busy = ref(false);
const said = ref<string | null>(null);

async function run(fn: () => Promise<AccountPasskeys | string>, done?: string) {
  if (busy.value) return;
  busy.value = true;
  said.value = null;
  try {
    const r = await fn();
    if (typeof r === 'string') said.value = r;
    else {
      kept.value = r;
      if (done) said.value = done;
    }
  } finally {
    busy.value = false;
  }
}

const load = () => run(() => props.account.passkeys());

function toggled(e: Event) {
  if ((e.target as HTMLDetailsElement).open && !kept.value) void load();
}

const day = (t: number | null) => (t ? new Date(t).toLocaleDateString() : T.passkeyNeverUsed);

async function remove(p: AccountPasskeys['passkeys'][number]) {
  if (!window.confirm(T.passkeyRemoveAsk(p.label))) return;
  await run(() => props.account.removePasskey(p.id, p.label), T.passkeyRemoved(p.label));
}

async function add() {
  if (busy.value) return;
  busy.value = true;
  said.value = null;
  try {
    const r = await props.account.passkeyLink();
    if (typeof r === 'string') said.value = r;
    else {
      const open = platform().get('open');
      if (open) open.link(r.url);
      else window.open(r.url, '_blank', 'noopener');
      said.value = T.passkeyLinkOpened;
    }
  } finally {
    busy.value = false;
  }
}

const byMail = (on: boolean) => run(() => props.account.emailPasskeys(on));
</script>

<template>
  <details data-testid="account-passkeys" @toggle="toggled">
    <summary>{{ T.passkeys }}</summary>
    <template v-if="kept">
      <ul class="account-passkeys">
        <li v-for="p in kept.passkeys" :key="p.id" data-testid="account-passkey">
          <span>{{ p.label }}<span class="menu-facts"> · {{ T.passkeyMade(day(p.created), day(p.lastUsed)) }}{{ p.byEmail ? ` · ${T.passkeyByEmail}` : '' }}</span><span v-if="p.waits" class="menu-facts" data-testid="account-passkey-waits"> · {{ T.passkeyWaits(new Date(p.waits).toLocaleString()) }}</span></span>
          <button v-if="kept.passkeys.length > 1" type="button" class="link" :disabled="busy" data-testid="account-passkey-remove" @click="remove(p)">{{ T.passkeyRemove }}</button>
        </li>
      </ul>
      <div class="menu-actions"><button type="button" :disabled="busy" data-testid="account-passkey-add" @click="add">{{ T.passkeyAdd }}</button></div>
      <p v-if="kept.emailPasskeys.server" class="menu-facts" data-testid="account-passkeys-email-server">{{ T.passkeysByMailServer(email) }}</p>
      <label v-else class="check" :title="T.passkeysByMailAbout">
        <input type="checkbox" :checked="kept.emailPasskeys.mine" :disabled="busy" data-testid="account-passkeys-email" @change="byMail(($event.target as HTMLInputElement).checked)">
        {{ T.passkeysByMail(email) }}
      </label>
    </template>
    <p v-if="said" class="menu-facts" role="status" data-testid="account-passkeys-said">{{ said }}</p>
  </details>
</template>

<style scoped>
.account-passkeys {
  margin: 0.25rem 0;
  padding: 0;
  list-style: none;
}
.account-passkeys li {
  display: flex;
  gap: 0.5rem;
  align-items: baseline;
  justify-content: space-between;
}
</style>
