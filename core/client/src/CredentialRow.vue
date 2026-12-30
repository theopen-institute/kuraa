<script setup lang="ts">
// A credential a component asks for (decision 0298, step 3), the same row for every kind: a reference library's key,
// a device's pairing, a voice service's key, an online copy's token for its site. What is entered is checked by the
// component and kept on this computer by the host, beside your key, never shown again and never in a workspace; on all
// your computers if you choose (0206), where its component lets it go, and, where it asks, once you allow it. What a
// component keeps beside it (libraries switched on, a tablet's pages written) is its feature's, in that feature's
// settings. In Settings' cards (`folded`, 1086) it is one line, what it is and whose is connected, its fields, what it
// may do and its help shown once Connect… (or Change…) is pressed.
import { computed, nextTick, ref, shallowRef, useTemplateRef, watch } from 'vue';
import type { CredentialView, HostApi } from './api.js';
import { askConfirm } from './ask.js';
import ErrorBanner from './ErrorBanner.vue';
import { S } from './strings.js';
import HelpTip from './HelpTip.vue';
import { CREDENTIALS_CHANGED } from './workspaceFiles.js';

const props = defineProps<{
  api: HostApi;
  view: CredentialView;
  /** Whether credentials are added here (the host manages its person, 0047, or a server device keeps some, 0382, 0385). */
  canConnect: boolean;
  /** A server device (0385): what is added is kept there, where the server can read it. (Not `onServer`: a prop named `on…` is taken for a listener.) */
  keptOnServer?: boolean;
  /** One line until opened (1086). */
  folded?: boolean;
}>();

const shown = shallowRef<CredentialView>(props.view);
watch(() => props.view, (v) => (shown.value = v));
const secret = ref('');
const user = ref('');
const busy = ref<string | null>(null);
const error = shallowRef<unknown>(null);

const what = computed(() => shown.value.site ?? shown.value.componentLabel);
/** In a browser signed in to a server, one its server device does not keep (0539): nothing to add here. */
const elsewhere = computed(() => !!shown.value.serverDevice && !shown.value.serverDevice.here);
/** Whose it is, where it is for, and what limits it. */
const accountLine = computed(() => {
  const a = shown.value.account;
  return a ? [props.folded ? '' : S.credentials.kept(a.name), a.address ? S.credentials.at(a.address) : '', a.limits ?? ''].filter(Boolean).join(' ') : '';
});
const opened = ref(false);
const root = useTemplateRef<HTMLElement>('root');
/** Opened, its first field ready to be typed: by its button, or by a place asking for it (0183). */
async function open() {
  if (!props.folded || elsewhere.value || !props.canConnect) return;
  opened.value = true;
  await nextTick();
  root.value?.querySelector<HTMLElement>('form input')?.focus({ preventScroll: true });
}
function fold() {
  opened.value = false;
  secret.value = '';
  error.value = null;
}
defineExpose({ open, name: () => props.view.name });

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

async function remove() {
  if (!(await askConfirm(S.credentials.removeAsk(shown.value.label, shown.value.credential.label), S.credentials.remove(shown.value.credential.label), true))) return;
  await act('remove', () => props.api.removeCredential(shown.value.name));
}
</script>

<template>
  <div ref="root" :class="['components-group', { 'credential-folded': folded }]" :data-testid="`credential:${shown.name}`">
    <!-- One line (1086): what it is, whose is connected, and the way to its fields. -->
    <div v-if="folded" class="credential-line">
      <span class="credential-what">{{ what }}</span>
      <span class="credential-state" data-testid="credential-state">{{ elsewhere ? (shown.serverDevice!.onComputers ? S.credentials.onComputers : S.credentials.notOnComputers) : shown.account ? shown.account.name : S.credentials.notConnected }}</span>
      <button
        v-if="canConnect && !elsewhere"
        type="button"
        :aria-expanded="opened"
        :aria-label="opened ? undefined : shown.account ? S.credentials.changeOf(what) : S.credentials.connectTo(what)"
        data-testid="credential-open"
        @click="opened ? fold() : open()"
      >{{ opened ? (shown.account ? S.common.done : S.common.cancel) : shown.account ? S.credentials.change : S.credentials.connect }}</button>
    </div>
    <template v-if="!folded || opened || elsewhere || !canConnect">
      <p v-if="shown.description && !shown.site && !folded" class="muted components-note">{{ shown.description }}</p>
      <!-- In a browser signed in to a server, one a server device does not keep (0539): whether your computers share one, and why
           it is not here. Nothing to add. -->
      <template v-if="elsewhere">
        <h4 v-if="!folded">{{ S.credentials.yours(what, shown.credential.label) }}</h4>
        <p v-if="!folded" data-testid="credential-on-computers">{{ shown.serverDevice!.onComputers ? S.credentials.onComputers : S.credentials.notOnComputers }}</p>
        <p class="muted components-note" data-testid="credential-not-on-server">{{ S.credentials.notOnServer }}</p>
      </template>
      <template v-else-if="canConnect">
        <!-- Where it is kept, behind a (?) beside its name (0657). -->
        <h4>{{ S.credentials.yours(what, shown.credential.label) }}<HelpTip :about="shown.credential.label"><span data-testid="credential-about">{{ keptOnServer ? S.credentials.aboutOnServer : S.credentials.about }}</span></HelpTip></h4>
        <template v-if="shown.account">
          <!-- Whose it is said once: in its one line, where it has one. -->
          <p v-if="accountLine" data-testid="credential-account">{{ accountLine }}</p>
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
            <p v-if="shown.sharing.why || shown.sharing.travels === 'if-allowed'" class="muted components-note" data-testid="credential-share-about">{{ shown.sharing.why ?? S.sharing.allowAbout(shown.componentLabel) }}</p>
          </template>
          <!-- Kept for you on this server (0539): not shared with your computers from here, which takes a key it never has. -->
          <p v-else-if="shown.serverDevice" class="muted components-note" data-testid="credential-share-not-here">{{ S.credentials.shareNotHere }}</p>
        </template>
        <template v-else>
          <p v-if="shown.credential.reach" class="pref-note" data-testid="credential-reach">{{ shown.credential.reach }}</p>
          <form class="person-row" @submit.prevent="keep">
            <!-- An address (0873): what the key is for, so asked first. -->
            <input
              v-if="shown.credential.user?.address"
              v-model="user"
              type="url"
              autocomplete="off"
              spellcheck="false"
              :aria-label="shown.credential.user.label"
              :placeholder="shown.credential.user.placeholder ?? shown.credential.user.label"
              data-testid="credential-user"
            >
            <input
              v-model="secret"
              type="password"
              autocomplete="off"
              spellcheck="false"
              :placeholder="shown.credential.placeholder ?? undefined"
              :aria-label="S.credentials.yours(what, shown.credential.label)"
              data-testid="credential-secret"
            >
            <input
              v-if="shown.credential.user && !shown.credential.user.address"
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
    </template>
    <ErrorBanner v-if="error" :error="error" inline />
  </div>
</template>
