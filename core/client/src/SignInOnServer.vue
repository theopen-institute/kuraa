<script setup lang="ts">
// Settings › You › Add a device… › A browser, on a server (0702, 0912): the one place a server is made one of your
// devices. Your servers where you are its owner or an admin by name, over their pairing (Your servers' route); any other
// by its address, for one you have no role on. Said plainly first: it is trusted as your phone is. Your identity, on this
// device, vouches for its key there, after you confirm it is you; the server gives a link, good once for an hour, which
// makes a passkey in the browser it is opened in and signs that browser in. Asked again for a server already one of your
// devices, the same key is vouched for again (the server keeps one per person) and a new link given: another browser.
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import type { HubApi } from './hubApi.js';
import type { PersonShell } from './shell.js';
import { S } from './strings.js';
import { usePlatform } from './webPlatform.js';

const props = defineProps<{
  person: PersonShell;
  /** The hub, for your servers (0451), where the shell runs it. */
  hub?: HubApi;
  /** The server's address, where a link from its sign-in page gave it (0502): filled in, the rest asked as ever. */
  givenAddress?: string;
  /** The server's name, where asked for on its own row (Another browser…, 1150): chosen, where one of yours has it. */
  givenName?: string;
}>();
const platform = usePlatform();

/** Your servers where you are its owner or an admin: made one of your devices over their pairing. */
const servers = shallowRef<{ key: string; name: string }[]>([]);
/** Which: one of `servers`, by its key, or `address` for another server. */
const chosen = ref<string>('address');
const address = ref('');
watch(() => props.givenAddress, (given) => {
  if (!given) return;
  address.value = given;
  chosen.value = 'address';
}, { immediate: true });
onMounted(async () => {
  const yours = (await props.hub?.servers.yourServers().catch(() => null)) ?? [];
  servers.value = yours.filter((s) => s.role).map((s) => ({ key: s.key, name: s.name }));
  if (props.givenAddress) return;
  // Asked for on a server's row, and none of yours has its name: another by its address, not the first of yours.
  const on = props.givenName ? servers.value.filter((s) => s.name === props.givenName) : servers.value.slice(0, 1);
  if (on.length === 1) chosen.value = on[0]!.key;
});
const byAddress = computed(() => chosen.value === 'address');
/** The server as the confirm names it: by its name, or by the address typed. */
const named = computed(() => (byAddress.value ? address.value.trim() : servers.value.find((s) => s.key === chosen.value)?.name ?? ''));
const ready = computed(() => !!named.value);

/** Asked to confirm the trust, before anything is sent. */
const confirming = ref(false);
const made = ref<{ link: string; name: string } | null>(null);
const copied = ref(false);
const error = ref('');
const busy = ref(false);
watch(chosen, () => {
  error.value = '';
});

async function make(): Promise<void> {
  error.value = '';
  busy.value = true;
  try {
    if (byAddress.value) {
      const r = await props.person.makeServerDevice(address.value);
      if (typeof r === 'string') error.value = r;
      else made.value = r;
    } else if (props.hub) {
      const { link } = await props.hub.servers.yourServerDevice(chosen.value);
      made.value = { link, name: named.value };
    }
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = false;
    confirming.value = false;
  }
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
      <p data-testid="server-confirm">{{ S.yourServers.makeDeviceAsk(named) }}</p>
      <div class="menu-actions">
        <button type="button" class="primary" :disabled="busy" data-testid="server-make-device" @click="make">{{ S.yourServers.makeDeviceYes }}</button>
        <button type="button" :disabled="busy" @click="confirming = false">{{ S.person.serverCancel }}</button>
      </div>
    </template>
    <template v-else>
      <!-- Your servers by name (0912), where you have any with a role; another by its address beneath them. -->
      <fieldset v-if="servers.length" class="server-which" data-testid="server-which">
        <legend class="menu-facts">{{ S.person.serverWhich }}</legend>
        <label v-for="s in servers" :key="s.key" class="check">
          <input v-model="chosen" type="radio" :value="s.key" :data-testid="`server-choice:${s.name}`">
          <span>{{ s.name }}</span>
        </label>
        <label class="check">
          <input v-model="chosen" type="radio" value="address" data-testid="server-choice-address">
          <span>{{ S.person.serverOther }}</span>
        </label>
      </fieldset>
      <label v-if="byAddress" class="field">
        <span>{{ S.person.serverAddress }}</span>
        <input v-model="address" type="url" :placeholder="S.person.serverAddressPlaceholder" autocomplete="url" spellcheck="false" data-testid="server-address" @keydown.enter="ready && (confirming = true)" />
      </label>
      <div class="menu-actions">
        <button type="button" class="primary" :disabled="!ready" data-testid="server-continue" @click="confirming = true">{{ S.person.serverContinue }}</button>
      </div>
    </template>
    <p v-if="error" class="error" role="alert" data-testid="server-error">{{ error }}</p>
  </div>
</template>

<style scoped>
.server-sign-in .field { display: flex; flex-direction: column; gap: var(--sp-4); margin: 8px 0; }
.server-sign-in .server-which { border: 0; padding: 0; margin: 8px 0; display: grid; gap: var(--sp-8); }
.server-sign-in .server-which legend { padding: 0; margin-bottom: 4px; }
.server-sign-in .error { color: var(--warn); }
.server-sign-in .device-link { width: 100%; }
</style>
