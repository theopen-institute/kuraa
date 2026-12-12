<script setup lang="ts">
// Settings › You › Add a device… › A browser, on a server (0702): the server made one of your devices by its address,
// for one you have no role on (Your servers does it for its owner and admins). Said plainly first: it is trusted as your
// phone is. Your identity, on this device, vouches for its key there, after you confirm it is you; the server gives a
// link, good once for an hour, which makes a passkey in the browser it is opened in and signs that browser in.
import { ref, watch } from 'vue';
import type { PersonShell } from './shell.js';
import { S } from './strings.js';
import { usePlatform } from './webPlatform.js';

const props = defineProps<{
  person: PersonShell;
  /** The server's address, where a link from its sign-in page gave it (0502): filled in, the rest asked as ever. */
  givenAddress?: string;
}>();
const platform = usePlatform();
const address = ref('');
watch(() => props.givenAddress, (given) => {
  if (given) address.value = given;
}, { immediate: true });
/** Asked to confirm the trust, before anything is sent. */
const confirming = ref(false);
const made = ref<{ link: string; name: string } | null>(null);
const copied = ref(false);
const error = ref('');
const busy = ref(false);

async function make(): Promise<void> {
  error.value = '';
  busy.value = true;
  const r = await props.person.makeServerDevice(address.value);
  busy.value = false;
  confirming.value = false;
  if (typeof r === 'string') error.value = r;
  else made.value = r;
}

/** Opened in the browser, as other addresses are (never in this window). */
function open(): void {
  if (!made.value) return;
  const o = platform().get('open');
  if (o) o.link(made.value.link);
  else window.open(made.value.link, '_blank', 'noopener');
}

async function copy(): Promise<void> {
  if (!made.value) return;
  await navigator.clipboard.writeText(made.value.link).catch(() => undefined);
  copied.value = true;
}
</script>

<template>
  <div class="server-sign-in" data-testid="server-sign-in">
    <template v-if="made">
      <p data-testid="server-device-made">{{ S.person.serverDeviceMade(made.name) }}</p>
      <p class="menu-facts">{{ S.yourServers.deviceLinkAbout }}</p>
      <input class="device-link" readonly :value="made.link" :aria-label="S.person.serverDeviceLink" data-testid="server-device-link" @focus="($event.target as HTMLInputElement).select()">
      <div class="menu-actions">
        <button type="button" class="primary" data-testid="server-device-open" @click="open">{{ S.yourServers.deviceLinkOpen }}</button>
        <button type="button" data-testid="server-device-copy" @click="copy">{{ copied ? S.yourServers.deviceLinkCopied : S.yourServers.deviceLinkCopy }}</button>
      </div>
    </template>
    <template v-else-if="confirming">
      <p data-testid="server-confirm">{{ S.yourServers.makeDeviceAsk(address.trim()) }}</p>
      <div class="menu-actions">
        <button type="button" class="primary" :disabled="busy" data-testid="server-make-device" @click="make">{{ S.yourServers.makeDeviceYes }}</button>
        <button type="button" :disabled="busy" @click="confirming = false">{{ S.person.serverCancel }}</button>
      </div>
    </template>
    <template v-else>
      <p class="menu-facts">{{ S.person.serverIntro }}</p>
      <label class="field">
        <span>{{ S.person.serverAddress }}</span>
        <input v-model="address" type="url" :placeholder="S.person.serverAddressPlaceholder" autocomplete="url" spellcheck="false" data-testid="server-address" @keydown.enter="address.trim() && (confirming = true)" />
      </label>
      <div class="menu-actions">
        <button type="button" class="primary" :disabled="!address.trim()" data-testid="server-continue" @click="confirming = true">{{ S.person.serverContinue }}</button>
      </div>
    </template>
    <p v-if="error" class="error" role="alert" data-testid="server-error">{{ error }}</p>
  </div>
</template>

<style scoped>
.server-sign-in .field { display: flex; flex-direction: column; gap: var(--sp-4); margin: 8px 0; }
.server-sign-in .error { color: var(--warn); }
.server-sign-in .device-link { width: 100%; }
</style>
