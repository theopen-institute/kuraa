<script setup lang="ts">
// Settings › You › Sign in on a server (0170): the code a server's sign-in page shows, approved here.
// Asked first (which server, its key, as whom), then approved: your identity, on this computer,
// vouches for the key of your seat there, and never leaves it. The browser then makes its passkey. Said plainly
// (0454): the browser waiting and how long ago it asked; its own key named among your devices once approved.
import { nextTick, ref, useTemplateRef, watch } from 'vue';
import type { ServerAsk } from './api.js';
import type { PersonShell } from './shell.js';
import { S } from './strings.js';

const props = defineProps<{
  person: PersonShell;
  /**
   * The server's address, where a link from its sign-in page gave it (0502): filled in, the code left for the person
   * to type (a link never gives it), and their approval asked as ever, naming the server.
   */
  givenAddress?: string;
}>();
/** Approved: the browser's present key (0174), if it sent one, and what to call it among your devices (0454). */
/** `seat`: the key of the seat it signs in through (0533), for it to be shown within that server's row. */
const emit = defineEmits<{ approved: [key: string, name: string, seat: string] }>();
const address = ref('');
const code = ref('');
const codeField = useTemplateRef<HTMLInputElement>('codeField');
watch(
  () => props.givenAddress,
  async (given) => {
    if (!given) return;
    address.value = given;
    await nextTick();
    codeField.value?.focus();
  },
  { immediate: true },
);
const asked = ref<ServerAsk | null>(null);
const error = ref('');
const done = ref(false);
const busy = ref(false);

async function ask(): Promise<void> {
  error.value = '';
  busy.value = true;
  const r = await props.person.askServer(address.value, code.value);
  busy.value = false;
  if (typeof r === 'string') error.value = r;
  else asked.value = r;
}

async function approve(): Promise<void> {
  if (!asked.value) return;
  error.value = '';
  busy.value = true;
  const a = asked.value;
  // What to call it among your devices, signed with its vouch for every device of yours to read (0548).
  const name = S.person.browserKeyName(a.browser ?? S.person.aBrowser, a.name);
  const why = await props.person.approveServer(address.value, code.value, a.key, a.present && !a.byDevice ? name : undefined);
  busy.value = false;
  if (why) error.value = why;
  else {
    done.value = true;
    // Its own key named among your devices only where your identity vouched for it (not from a device of yours: 0473 W3).
    if (a.present && !a.byDevice) emit('approved', a.present, name, a.key);
  }
}

function cancel(): void {
  asked.value = null;
  done.value = false;
  code.value = '';
}
</script>

<template>
  <div class="server-sign-in" data-testid="server-sign-in">
    <p v-if="done" class="menu-facts" data-testid="server-approved">{{ S.person.serverApproved }}</p>
    <template v-else-if="asked">
      <p data-testid="server-confirm">{{ S.person.serverConfirm(asked.name, asked.domain, asked.you) }}</p>
      <p class="menu-facts">{{ S.person.serverKey }}<code>{{ asked.server.slice(0, 16) }}…</code></p>
      <p v-if="asked.release && asked.older && asked.yours" class="warning" role="status" data-testid="server-older">{{ S.person.serverOlder(asked.release, asked.yours) }}</p>
      <p v-else-if="asked.release" class="menu-facts" data-testid="server-release">{{ S.person.serverRelease(asked.release, asked.yours ?? null) }}</p>
      <p v-if="asked.browser" class="menu-facts" data-testid="server-browser">{{ S.person.serverBrowser(asked.browser, Math.max(0, Math.round((Date.now() - (asked.asked ?? Date.now())) / 60_000))) }}</p>
      <p class="menu-facts">{{ S.person.serverTrust }}</p>
      <p v-if="asked.byDevice" class="menu-facts" data-testid="server-by-device">{{ S.person.serverByDevice }}</p>
      <div class="menu-actions">
        <button type="button" class="primary" :disabled="busy" data-testid="server-approve" @click="approve">{{ S.person.serverApprove }}</button>
        <button type="button" :disabled="busy" @click="cancel">{{ S.person.serverCancel }}</button>
      </div>
    </template>
    <template v-else>
      <p class="menu-facts">{{ S.person.serverIntro }}</p>
      <label class="field">
        <span>{{ S.person.serverAddress }}</span>
        <input v-model="address" type="url" :placeholder="S.person.serverAddressPlaceholder" autocomplete="url" spellcheck="false" data-testid="server-address" />
      </label>
      <label class="field">
        <span>{{ S.person.serverCode }}</span>
        <input ref="codeField" v-model="code" placeholder="maple guitar sunset ocean" autocomplete="off" spellcheck="false" data-testid="server-code" @keydown.enter="ask" />
      </label>
      <div class="menu-actions">
        <button type="button" class="primary" :disabled="busy || !address.trim() || !code.trim()" data-testid="server-continue" @click="ask">{{ S.person.serverContinue }}</button>
      </div>
    </template>
    <p v-if="error" class="error" role="alert" data-testid="server-error">{{ error }}</p>
  </div>
</template>

<style scoped>
.server-sign-in .field { display: flex; flex-direction: column; gap: var(--sp-4); margin: 8px 0; }
.server-sign-in .error { color: var(--warn); }
.server-sign-in .warning { color: var(--warn); }
</style>
