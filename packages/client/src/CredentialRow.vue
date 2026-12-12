<script setup lang="ts">
// A credential a component asks for (decision 0298, step 3), the same row for every kind: a reference library's key,
// a device's pairing, a voice service's key, an online copy's token for its site. What is entered is checked by the
// component and kept on this computer by the host, beside your key, never shown again and never in a workspace; on all
// your computers if you choose (0206), where its component lets it go, and, where it asks, once you allow it. What a
// component keeps beside it (libraries switched on, a device's pages written) is its feature's, in that feature's
// settings.
import { ref, shallowRef, watch } from 'vue';
import type { CredentialView, HostApi } from './api.js';
import { askConfirm } from './ask.js';
import ErrorBanner from './ErrorBanner.vue';
import { S } from './strings.js';
import HelpTip from './HelpTip.vue';
import { CREDENTIALS_CHANGED } from './workspaceFiles.js';
import { opensHere, sharedCredential } from './openedYours.js';

const props = defineProps<{
  api: HostApi;
  view: CredentialView;
  /** Whether credentials are added here (the host manages its person, 0047, or a seat keeps some, 0382, 0385). */
  canConnect: boolean;
  /** A seat on a server (0385): what is added is kept there, where the server can read it. */
  onServer?: boolean;
}>();

const shown = shallowRef<CredentialView>(props.view);
watch(() => props.view, (v) => (shown.value = v));
const secret = ref('');
const user = ref('');
const busy = ref<string | null>(null);
const error = shallowRef<unknown>(null);

async function act(what: string, fn: () => Promise<CredentialView>) {
  busy.value = what;
  error.value = null;
  try {
    shown.value = await fn();
    // Whatever shows something of it (its row in Settings, a feature's views) looks again.
    window.dispatchEvent(new Event(CREDENTIALS_CHANGED));
  } catch (e) {
    error.value = e;
  } finally {
    busy.value = null;
  }
}

async function keep() {
  const s = secret.value.trim();
  if (!s) return;
  await act('keep', () => props.api.keepCredential(shown.value.name, s, user.value.trim() || undefined));
  if (!error.value) secret.value = '';
}

/** In a browser signed in to a server (0587): the one your computers share opened here, and kept by the seat. */
async function copy() {
  if (!(await askConfirm(S.credentials.copyAsk(shown.value.site ?? shown.value.componentLabel, shown.value.credential.label), S.credentials.copy))) return;
  await act('copy', async () => {
    const shared = await sharedCredential(shown.value.name);
    if (!shared) throw new Error(S.credentials.copyNone);
    return props.api.copyCredential(shown.value.name, shared);
  });
}

async function remove() {
  if (!(await askConfirm(S.credentials.removeAsk(shown.value.label, shown.value.credential.label), S.credentials.remove(shown.value.credential.label), true))) return;
  await act('remove', () => props.api.removeCredential(shown.value.name));
}
</script>

<template>
  <div class="components-group" :data-testid="`credential:${shown.name}`">
    <p v-if="shown.description && !shown.site" class="muted components-note">{{ shown.description }}</p>
    <!-- In a browser signed in to a server, one a seat does not keep (0539): whether your computers share one, and why
         it is not here. Nothing to add. -->
    <template v-if="shown.seat && !shown.seat.here">
      <h4>{{ S.credentials.yours(shown.site ?? shown.componentLabel, shown.credential.label) }}</h4>
      <p data-testid="credential-on-computers">{{ shown.seat.onComputers ? S.credentials.onComputers : S.credentials.notOnComputers }}</p>
      <p class="muted components-note" data-testid="credential-not-on-server">{{ S.credentials.notOnServer(shown.componentLabel) }}</p>
    </template>
    <template v-else-if="canConnect">
      <!-- Where it is kept, behind a (?) beside its name (0657). -->
      <h4>{{ S.credentials.yours(shown.site ?? shown.componentLabel, shown.credential.label) }}<HelpTip :about="shown.credential.label"><span data-testid="credential-about">{{ onServer ? S.credentials.aboutOnServer : S.credentials.about }}</span></HelpTip></h4>
      <template v-if="shown.account">
        <p data-testid="credential-account">{{ S.credentials.kept(shown.account.name) }}<template v-if="shown.account.limits"> {{ shown.account.limits }}</template></p>
        <button type="button" :disabled="!!busy" data-testid="credential-remove" @click="remove">{{ S.credentials.remove(shown.credential.label) }}</button>
        <!-- On all your computers (0206): sealed in your settings for your own computers alone. One switch (0440): on
             unless you turn it off, or where its component asks first, off until you allow it. -->
        <template v-if="shown.sharing?.travels">
          <label class="pref-check">
            <input
              type="checkbox"
              :checked="shown.sharing.allowed"
              :disabled="!!busy || !!shown.sharing.why"
              data-testid="credential-share"
              @change="act('share', () => api.shareCredential(shown.name, { on: ($event.target as HTMLInputElement).checked }))"
            >
            <span>{{ shown.sharing.travels === 'if-allowed' ? S.sharing.allow(shown.componentLabel) : S.sharing.onAll }}</span>
          </label>
          <p class="muted components-note" data-testid="credential-share-about">{{ shown.sharing.why ?? (shown.sharing.travels === 'if-allowed' ? S.sharing.allowAbout(shown.componentLabel) : S.sharing.about) }}</p>
        </template>
        <!-- Kept for you on this server (0539): not shared with your computers from here, which takes a key it never has. -->
        <p v-else-if="shown.seat" class="muted components-note" data-testid="credential-share-not-here">{{ shown.seat.onComputers ? S.credentials.shareNotHereBoth : S.credentials.shareNotHere }}</p>
      </template>
      <template v-else>
        <!-- Your computers share one (0587): opened in this browser, with your passkey, and kept here as one typed here. -->
        <template v-if="shown.seat?.onComputers && opensHere()">
          <p class="pref-note" data-testid="credential-copy-about">{{ S.credentials.copyAbout }}</p>
          <button type="button" :disabled="!!busy" data-testid="credential-copy" @click="copy">{{ busy === 'copy' ? S.credentials.copying : S.credentials.copy }}</button>
        </template>
        <p v-if="shown.credential.reach" class="pref-note" data-testid="credential-reach">{{ shown.credential.reach }}</p>
        <form class="person-row" @submit.prevent="keep">
          <input
            v-model="secret"
            type="password"
            autocomplete="off"
            spellcheck="false"
            :placeholder="shown.credential.placeholder ?? undefined"
            :aria-label="S.credentials.yours(shown.site ?? shown.componentLabel, shown.credential.label)"
            data-testid="credential-secret"
          >
          <input
            v-if="shown.credential.user"
            v-model="user"
            type="text"
            autocomplete="off"
            spellcheck="false"
            :aria-label="shown.credential.user.label"
            :placeholder="shown.credential.user.placeholder ?? shown.credential.user.label"
            data-testid="credential-user"
          >
          <button type="submit" :disabled="!!busy" data-testid="credential-keep">{{ busy === 'keep' ? S.credentials.adding : S.credentials.add }}</button>
        </form>
        <p v-if="shown.credential.help" class="muted components-note">{{ shown.credential.help }}</p>
      </template>
    </template>
    <p v-else class="muted components-note">{{ S.credentials.notHere }}</p>
    <ErrorBanner v-if="error" :error="error" inline />
  </div>
</template>
