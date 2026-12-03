<script setup lang="ts">
// Your token for an online copy's site (decision 0285), under the copy in its subpanel: kept on this computer by the
// host, beside your key, never shown again and never in a workspace; on all your computers if you choose (0206).
// Kuraa signs in with it where it uses its own git (a phone; a computer without the git program); where the git
// program is, your own git sign-in comes first. Shown only where the host keeps its person's credentials.
import { onMounted, ref, shallowRef } from 'vue';
import type { HostApi, OnlineLogin } from './api.js';
import { askConfirm } from './ask.js';
import ErrorBanner from './ErrorBanner.vue';
import { S } from './strings.js';

const props = defineProps<{ api: HostApi; /** The online copy's address (https). */ url: string }>();

const login = shallowRef<OnlineLogin | null>(null);
const token = ref('');
const user = ref('');
const busy = ref<string | null>(null);
const error = shallowRef<unknown>(null);

onMounted(async () => {
  // Not here (the host keeps no person's credentials, or not over https): nothing shown.
  login.value = await props.api.login(props.url).catch(() => null);
});

async function act(what: string, fn: () => Promise<OnlineLogin>) {
  busy.value = what;
  error.value = null;
  try {
    login.value = await fn();
  } catch (e) {
    error.value = e;
  } finally {
    busy.value = null;
  }
}

async function keep() {
  const t = token.value.trim();
  if (!t) return;
  await act('keep', () => props.api.keepLogin(props.url, t, user.value.trim() || undefined));
  if (!error.value) token.value = '';
}

async function remove(site: string) {
  if (!(await askConfirm(S.online.removeTokenAsk(site), S.online.removeToken, true))) return;
  await act('remove', () => props.api.removeLogin(props.url));
}
</script>

<template>
  <div v-if="login" class="components-note" data-testid="online-login">
    <h4>{{ S.online.tokenFor(login.site) }}</h4>
    <template v-if="login.user">
      <p data-testid="online-login-kept">{{ S.online.tokenKept(login.user) }}</p>
      <button type="button" :disabled="!!busy" data-testid="online-login-remove" @click="remove(login.site)">{{ S.online.removeToken }}</button>
      <!-- On all your computers (0206): sealed in your settings for your own computers alone. -->
      <template v-if="login.sharing?.travels">
        <label class="pref-check">
          <input
            type="checkbox"
            :checked="login.sharing.shared"
            :disabled="!!busy || !!login.sharing.why"
            data-testid="online-login-share"
            @change="act('share', () => api.shareLogin(url, ($event.target as HTMLInputElement).checked))"
          >
          <span>{{ S.sharing.onAll }}</span>
        </label>
        <p class="muted components-note">{{ login.sharing.why ?? S.sharing.about }}</p>
      </template>
    </template>
    <form v-else class="person-row" @submit.prevent="keep">
      <input v-model="token" type="password" autocomplete="off" spellcheck="false" :aria-label="S.online.tokenFor(login.site)" :placeholder="S.online.tokenPlaceholder" data-testid="online-login-token">
      <input v-model="user" type="text" autocomplete="off" spellcheck="false" :aria-label="S.online.userPlaceholder" :placeholder="S.online.userPlaceholder" data-testid="online-login-user">
      <button type="submit" :disabled="!!busy" data-testid="online-login-keep">{{ busy === 'keep' ? S.references.adding : S.references.add }}</button>
    </form>
    <p class="muted components-note">{{ S.online.tokenAbout }}</p>
    <ErrorBanner v-if="error" :error="error" inline />
  </div>
</template>
