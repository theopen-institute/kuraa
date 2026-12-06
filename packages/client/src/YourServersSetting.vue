<script setup lang="ts">
// Settings › You › Your servers (decision 0442): the servers paired with you, kept in your settings so every device of
// yours knows them. Each with its New workspaces box (ticked in Add workspace where on) and Remove… (its pairing ended
// on it where it is reached); Pair a server… takes the three words `kuraa-host server pair` shows on it. Shown where
// this device keeps your settings, as Your workspaces is; asked of the hub as You opens.
import { onMounted, ref, shallowRef } from 'vue';
import { askConfirm } from './ask.js';
import ErrorBanner from './ErrorBanner.vue';
import HelpTip from './HelpTip.vue';
import type { HubApi, YourServer } from './hubApi.js';
import { S } from './strings.js';

const props = defineProps<{ hub: HubApi }>();

/** Null until the hub answers, and where it keeps no settings of yours. */
const servers = shallowRef<YourServer[] | null>(null);
onMounted(async () => {
  servers.value = await props.hub.yourServers().catch(() => null);
});

const pairing = ref(false);
const words = ref('');
const busy = ref(false);
const error = shallowRef<unknown>(null);
/** What was just done, said under the list. */
const said = ref('');

async function act(fn: () => Promise<string | void>) {
  error.value = null;
  said.value = '';
  busy.value = true;
  try {
    said.value = (await fn()) ?? '';
    servers.value = await props.hub.yourServers();
  } catch (e) {
    error.value = e;
  } finally {
    busy.value = false;
  }
}

function pair() {
  if (!words.value.trim()) return;
  void act(async () => {
    const s = await props.hub.pairYourServer(words.value.trim());
    words.value = '';
    pairing.value = false;
    return S.yourServers.paired(s.name);
  });
}

function setNew(s: YourServer, on: boolean) {
  void act(async () => void (await props.hub.setYourServer(s.key, { newWorkspaces: on })));
}

async function remove(s: YourServer) {
  if (!(await askConfirm(S.yourServers.removeAsk(s.name), S.yourServers.remove.replace(/…$/, ''), true))) return;
  void act(async () => S.yourServers.removed(s.name, (await props.hub.removeYourServer(s.key)).unpaired));
}
</script>

<template>
  <fieldset v-if="servers" class="pref-group" data-testid="settings-your-servers">
    <legend>{{ S.yourServers.legend }}<HelpTip :text="S.yourServers.about" :about="S.yourServers.legend" /></legend>
    <p v-if="!servers.length" class="muted" data-testid="your-servers-none">{{ S.yourServers.none }}</p>
    <div v-else class="your-servers">
      <template v-for="s in servers" :key="s.key">
        <span class="your-server-name">{{ s.name }}</span>
        <label class="check" :title="S.yourServers.newWorkspacesAbout(s.name)">
          <input type="checkbox" :checked="s.newWorkspaces" :disabled="busy" :data-testid="`your-server-new:${s.name}`" @change="setNew(s, ($event.target as HTMLInputElement).checked)">
          {{ S.yourServers.newWorkspaces }}
        </label>
        <button type="button" class="danger" :disabled="busy" :data-testid="`your-server-remove:${s.name}`" @click="remove(s)">{{ S.yourServers.remove }}</button>
      </template>
    </div>
    <form v-if="pairing" class="your-servers-pair" data-testid="your-servers-pair" @submit.prevent="pair">
      <p class="muted">{{ S.yourServers.pairAbout }}</p>
      <label class="field">
        <span>{{ S.yourServers.words }}</span>
        <input v-model="words" name="words" autocapitalize="off" autocorrect="off" spellcheck="false" :placeholder="S.yourServers.wordsPlaceholder" :disabled="busy" data-testid="your-servers-words">
      </label>
      <div class="menu-actions">
        <button type="button" :disabled="busy" @click="pairing = false; error = null">{{ S.common.cancel }}</button>
        <button type="submit" class="primary" :disabled="busy || !words.trim()" data-testid="your-servers-pair-submit">{{ busy ? S.yourServers.pairing : S.yourServers.pairButton }}</button>
      </div>
    </form>
    <div v-else class="menu-actions">
      <button type="button" :disabled="busy" data-testid="your-servers-pair-open" @click="pairing = true; said = ''">{{ S.yourServers.pair }}</button>
    </div>
    <p v-if="said" class="muted" role="status" data-testid="your-servers-said">{{ said }}</p>
    <ErrorBanner v-if="error" :error="error" inline />
  </fieldset>
</template>
