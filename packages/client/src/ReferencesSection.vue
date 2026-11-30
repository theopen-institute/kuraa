<script setup lang="ts">
// Reference libraries (decision 0173): for each source the host's components
// bring (Zotero), your key, and what the open workspace cites from. The key is
// yours, kept on this computer by the host, and never shown again: the page is
// told only whose it is and which libraries it reaches. What the workspace
// cites from is the workspace's (.kuraa/references.json), chosen from the
// libraries your key reaches; someone without a key sees what was chosen.
// `part` shows one half (You: the key; Workspace: what it cites from); with
// none, both, as in the source's subpanel under Settings › Components.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import type { HostApi, ReferencesInfo } from './api.js';
import { askConfirm } from './ask.js';
import ErrorBanner from './ErrorBanner.vue';
import { time } from './labels.js';
import { loadSettings } from './settings.js';
import { S } from './strings.js';

const props = defineProps<{
  api: HostApi;
  part?: 'you' | 'workspace';
  /** Only this source (its subpanel). */
  only?: string;
  /** The open workspace's name, if one is open. */
  workspaceName: string | null;
}>();

const info = shallowRef<ReferencesInfo | null>(null);
const key = ref<Record<string, string>>({});
const busy = ref<string | null>(null);
const error = shallowRef<{ id: string; error: unknown } | null>(null);

async function load() {
  try {
    info.value = await props.api.references();
  } catch {
    info.value = null;
  }
}
// Every part of Settings stays as it is while another shows (0064): a key added under You is told to the part under
// Workspace, and the other way round, by this event.
const CHANGED = 'kuraa:references-changed';
const reload = () => void load();
onMounted(() => {
  void load();
  window.addEventListener(CHANGED, reload);
});
onBeforeUnmount(() => window.removeEventListener(CHANGED, reload));

const sources = computed(() => (info.value?.sources ?? []).filter((s) => !props.only || s.id === props.only));
const by = () => {
  const s = loadSettings();
  return { name: s.name, email: s.email };
};

async function act(id: string, what: string, fn: () => Promise<unknown>) {
  busy.value = what;
  error.value = null;
  try {
    await fn();
    window.dispatchEvent(new Event(CHANGED));
  } catch (e) {
    error.value = { id, error: e };
  } finally {
    busy.value = null;
  }
}

async function connect(id: string) {
  const k = key.value[id]?.trim();
  if (!k) return;
  await act(id, 'connect', () => props.api.connectReferences(id, k));
  if (!error.value) key.value = { ...key.value, [id]: '' };
}

async function disconnect(id: string, label: string) {
  if (!(await askConfirm(S.references.removeAsk(label), S.references.removeKey, true))) return;
  await act(id, 'disconnect', () => props.api.disconnectReferences(id));
}

/** The library chosen for the workspace, as `source:library`; '' for none. */
const chosen = computed(() => (info.value?.workspace ? `${info.value.workspace.source}:${info.value.workspace.library}` : ''));
async function choose(id: string, library: string) {
  await act(id, 'choose', () => props.api.citeFrom(id, library, by()));
}
</script>

<template>
  <section v-for="s in sources" :key="s.id" class="components-group" :data-testid="`references:${s.id}`">
    <h3 v-if="!only">{{ s.label }}</h3>
    <p v-if="s.description && !part" class="muted components-note">{{ s.description }}</p>

    <!-- Your key: kept on this computer, never shown again. -->
    <template v-if="part !== 'workspace'">
      <h4>{{ S.references.yourKey(s.label) }}</h4>
      <template v-if="info?.canConnect">
        <template v-if="s.account">
          <p data-testid="references-account">{{ S.references.connectedAs(s.account.name) }} {{ S.references.reaches }}</p>
          <ul class="menu-devices">
            <li v-for="l in s.account.libraries" :key="l.id" :data-testid="`references-library:${l.id}`">
              <span class="device-who">{{ l.name }}</span>
              <span class="device-state">{{ S.references.access(l) }}</span>
            </li>
          </ul>
          <button type="button" :disabled="!!busy" data-testid="references-remove" @click="disconnect(s.id, s.label)">{{ S.references.removeKey }}</button>
        </template>
        <form v-else class="person-row" @submit.prevent="connect(s.id)">
          <input
            v-model="key[s.id]"
            type="password"
            autocomplete="off"
            spellcheck="false"
            :placeholder="s.credential.placeholder"
            :aria-label="S.references.yourKey(s.label)"
            data-testid="references-key"
          >
          <button type="submit" :disabled="!!busy" data-testid="references-connect">{{ busy === 'connect' ? S.references.adding : S.references.add }}</button>
        </form>
        <p v-if="!s.account && s.credential.help" class="muted components-note">{{ s.credential.help }}</p>
        <p class="muted components-note">{{ S.references.keyAbout }}</p>
      </template>
      <p v-else class="muted components-note">{{ S.references.notHere }}</p>
    </template>

    <!-- What the workspace cites from: the workspace's, chosen from what your key reaches. -->
    <template v-if="part !== 'you'">
      <h4>{{ S.references.citesFrom }}</h4>
      <p v-if="!workspaceName" class="muted components-note">{{ S.references.noWorkspace }}</p>
      <template v-else>
        <select
          v-if="s.account"
          :value="chosen.startsWith(`${s.id}:`) ? chosen : ''"
          :disabled="!!busy"
          :aria-label="S.references.citesFrom"
          data-testid="references-cites-from"
          @change="choose(s.id, (($event.target as HTMLSelectElement).value || '').slice(s.id.length + 1))"
        >
          <option value="">{{ S.references.nothing }}</option>
          <option v-for="l in s.account.libraries" :key="l.id" :value="`${s.id}:${l.id}`">{{ l.name }}</option>
        </select>
        <p v-else-if="info?.workspace?.source === s.id" data-testid="references-named">{{ S.references.namedBy(info.workspace.name || info.workspace.library) }}</p>
        <p v-else class="muted components-note">{{ S.references.nothing }}</p>
        <template v-if="info?.workspace?.source === s.id">
          <p v-if="info.copy" class="muted components-note" data-testid="references-copy">
            {{ info.copy.updated ? S.references.copy(info.copy.size, time(info.copy.updated)) : S.references.copyNever }}
            <button type="button" :disabled="!!busy" data-testid="references-update" @click="act(s.id, 'update', () => api.updateReferences())">{{ busy === 'update' ? S.references.updating : S.references.update }}</button>
          </p>
          <ErrorBanner v-if="info.copy?.problem" :error="info.copy.problem" inline />
          <p v-if="info.reason" class="muted components-note" data-testid="references-reason">{{ info.reason }}</p>
        </template>
        <p class="muted components-note">{{ S.references.citesFromAbout }}</p>
      </template>
    </template>
    <ErrorBanner v-if="error?.id === s.id" :error="error.error" inline />
  </section>
</template>
