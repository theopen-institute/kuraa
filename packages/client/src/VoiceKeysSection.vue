<script setup lang="ts">
// Cloud voices (decision 0254, step 4), in a service's subpanel under Settings › Components, You column: your key to
// it, what it says it does with what it is sent, and whether the key is on all your computers. The key is yours, kept
// on this computer by the host, never shown again and never in a workspace. Whether a workspace's text may be sent to
// the service is asked in the reader, for each workspace, the first time one of its voices is chosen there.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import type { HostApi, VoiceKeysInfo } from './api.js';
import { askConfirm } from './ask.js';
import ErrorBanner from './ErrorBanner.vue';
import { S } from './strings.js';
import { VOICES_CHANGED } from './workspaceFiles.js';

const props = defineProps<{
  api: HostApi;
  /** Only this service (its subpanel). */
  only?: string;
}>();

const info = shallowRef<VoiceKeysInfo | null>(null);
const key = ref<Record<string, string>>({});
const busy = ref<string | null>(null);
const error = shallowRef<{ id: string; error: unknown } | null>(null);
const reload = () => void load();
onMounted(() => {
  void load();
  window.addEventListener(VOICES_CHANGED, reload);
});
onBeforeUnmount(() => window.removeEventListener(VOICES_CHANGED, reload));

async function load() {
  info.value = await props.api.voiceKeys().catch(() => null);
}

const sources = computed(() => (info.value?.sources ?? []).filter((s) => !props.only || s.id === props.only));

async function act(id: string, what: string, fn: () => Promise<unknown>) {
  busy.value = what;
  error.value = null;
  try {
    await fn();
  } catch (e) {
    error.value = { id, error: e };
  } finally {
    busy.value = null;
    await load();
    window.dispatchEvent(new Event(VOICES_CHANGED));
  }
}

async function connect(id: string) {
  const k = key.value[id]?.trim();
  if (!k) return;
  await act(id, 'connect', () => props.api.connectVoices(id, k));
  if (!error.value) key.value = { ...key.value, [id]: '' };
}

async function disconnect(id: string, label: string) {
  if (!(await askConfirm(S.voiceKeys.removeAsk(label), S.references.removeKey, true))) return;
  await act(id, 'disconnect', () => props.api.disconnectVoices(id));
}
</script>

<template>
  <section v-for="s in sources" :key="s.id" class="components-group" :data-testid="`voices:${s.id}`">
    <h3 v-if="!only">{{ s.label }}</h3>
    <p v-if="s.description" class="muted components-note">{{ s.description }}</p>
    <p v-if="s.privacy" class="muted components-note" data-testid="voices-privacy">{{ s.privacy }}</p>

    <template v-if="info?.canConnect">
      <h4>{{ S.voiceKeys.yourKey(s.label, s.credential.label) }}</h4>
      <template v-if="s.account">
        <p data-testid="voices-account">{{ S.voiceKeys.added(s.account.name) }}</p>
        <button type="button" :disabled="!!busy" data-testid="voices-remove" @click="disconnect(s.id, s.label)">{{ S.references.removeKey }}</button>
        <!-- On all your computers (0206): sealed in your settings for your own computers alone. -->
        <template v-if="s.sharing?.travels">
          <label class="pref-check">
            <input
              type="checkbox"
              :checked="s.sharing.shared"
              :disabled="!!busy || !!s.sharing.why"
              data-testid="voices-share"
              @change="act(s.id, 'share', () => api.shareVoices(s.id, ($event.target as HTMLInputElement).checked))"
            >
            <span>{{ S.sharing.onAll }}</span>
          </label>
          <p class="muted components-note">{{ s.sharing.why ?? S.sharing.about }}</p>
        </template>
      </template>
      <form v-else class="person-row" @submit.prevent="connect(s.id)">
        <input
          v-model="key[s.id]"
          type="password"
          autocomplete="off"
          spellcheck="false"
          :placeholder="s.credential.placeholder"
          :aria-label="S.voiceKeys.yourKey(s.label, s.credential.label)"
          data-testid="voices-key"
        >
        <button type="submit" :disabled="!!busy" data-testid="voices-connect">{{ busy === 'connect' ? S.references.adding : S.references.add }}</button>
      </form>
      <p v-if="!s.account && s.credential.help" class="muted components-note">{{ s.credential.help }}</p>
      <p class="muted components-note">{{ S.voiceKeys.keyAbout(s.sendsTo ?? s.label) }}</p>
    </template>
    <p v-else class="muted components-note">{{ S.references.notHere }}</p>
    <ErrorBanner v-if="error?.id === s.id" :error="error.error" inline />
  </section>
</template>
