<script setup lang="ts">
// Reference libraries (decision 0177), in a source's subpanel under Settings ›
// Components, You column (0095): your key, and the libraries it reaches, each
// switched on (searched when you type @) or off. All of it is yours, kept on this
// computer by the host: the key is never shown again (the page is told only
// whose it is and what it reaches), and nothing of it is in a workspace. What a
// document needs is what citing copies into its bibliography.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import type { HostApi, ReferencesInfo, YourReferenceLibrary } from './api.js';
import { askConfirm } from './ask.js';
import ErrorBanner from './ErrorBanner.vue';
import { time } from './labels.js';
import { S } from './strings.js';
import { REFERENCES_CHANGED } from './workspaceFiles.js';

const props = defineProps<{
  api: HostApi;
  /** Only this source (its subpanel). */
  only?: string;
}>();

const info = shallowRef<ReferencesInfo | null>(null);
const key = ref<Record<string, string>>({});
const busy = ref<string | null>(null);
const error = shallowRef<{ id: string; error: unknown } | null>(null);

/** A copy being made for the first time is looked at again until it is made (or fails). */
let poll: ReturnType<typeof setTimeout> | null = null;
/** Gone: an answer that comes after sets nothing going again. */
let gone = false;
const copying = (i: ReferencesInfo | null) => !!i?.sources.some((s) => s.account?.libraries.some((l) => l.on && l.copy && !l.copy.updated && !l.copy.problem));

async function load() {
  try {
    info.value = await props.api.references();
  } catch {
    info.value = null;
  }
  if (poll) clearTimeout(poll);
  poll = !gone && copying(info.value) ? setTimeout(() => void load(), 2000) : null;
}
// The component's row under Settings › Components says whose key is here: it hears of a change by this event.
const CHANGED = REFERENCES_CHANGED;
const reload = () => void load();
onMounted(() => {
  void load();
  window.addEventListener(CHANGED, reload);
});
onBeforeUnmount(() => {
  gone = true;
  window.removeEventListener(CHANGED, reload);
  if (poll) clearTimeout(poll);
});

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
    window.dispatchEvent(new Event(CHANGED));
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

/** The libraries switched on that the key may change: what may be written back to them is asked apart. */
const writable = (ls: YourReferenceLibrary[]) => ls.filter((l) => l.on && l.write);

/** What is said of a library beside its switch: what the key may do there, and this computer's copy of it. */
function state(l: YourReferenceLibrary): string {
  if (!l.read) return S.references.cannotRead;
  const access = S.references.access(l);
  if (!l.on || !l.copy) return access;
  if (l.copy.updated) return `${access}; ${S.references.copy(l.copy.size, time(l.copy.updated))}`;
  return l.copy.problem ? access : `${access}; ${S.references.copying}`;
}
</script>

<template>
  <section v-for="s in sources" :key="s.id" class="components-group" :data-testid="`references:${s.id}`">
    <h3 v-if="!only">{{ s.label }}</h3>
    <p v-if="s.description" class="muted components-note">{{ s.description }}</p>

    <template v-if="info?.canConnect">
      <h4>{{ S.references.yourKey(s.label) }}</h4>
      <template v-if="s.account">
        <p data-testid="references-account">{{ S.references.connectedAs(s.account.name) }}</p>
        <button type="button" :disabled="!!busy" data-testid="references-remove" @click="disconnect(s.id, s.label)">{{ S.references.removeKey }}</button>
        <!-- On all your computers (0206): sealed in your settings for your own computers alone. -->
        <template v-if="s.sharing?.travels">
          <label class="pref-check">
            <input
              type="checkbox"
              :checked="s.sharing.shared"
              :disabled="!!busy || !!s.sharing.why"
              data-testid="references-share"
              @change="act(s.id, 'share', () => api.shareReferences(s.id, ($event.target as HTMLInputElement).checked))"
            >
            <span>{{ S.sharing.onAll }}</span>
          </label>
          <p class="muted components-note" data-testid="references-share-about">{{ s.sharing.why ?? S.sharing.about }}</p>
        </template>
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

      <!-- The libraries it reaches: each searched when you type @, unless switched off. -->
      <template v-if="s.account">
        <h4>{{ S.references.libraries }}</h4>
        <ul class="menu-devices">
          <li v-for="l in s.account.libraries" :key="l.id" :data-testid="`references-library:${l.id}`">
            <label class="pref-check">
              <input
                type="checkbox"
                :checked="l.on"
                :disabled="!!busy || !l.read"
                :data-testid="`references-on:${l.id}`"
                @change="act(s.id, 'switch', () => api.setReferenceLibrary(s.id, l.id, ($event.target as HTMLInputElement).checked))"
              >
              <span class="device-who">{{ l.name }}</span>
            </label>
            <span class="device-state">{{ state(l) }}</span>
            <ErrorBanner v-if="l.on && l.copy?.problem" :error="l.copy.problem" inline />
          </li>
        </ul>
        <p v-if="s.account.libraries.some((l) => l.on)">
          <button type="button" :disabled="!!busy" data-testid="references-update" @click="act(s.id, 'update', () => api.updateReferences(s.id))">{{ busy === 'update' ? S.references.updating : S.references.update }}</button>
        </p>
        <p class="muted components-note">{{ S.references.librariesAbout }}</p>

        <!-- Writing to its libraries from Kuraa's own views: only where the person says (0191, 0251). A section of its
             own, apart from the switches above: those say what is searched, these what is written back. -->
        <template v-if="writable(s.account.libraries).length">
          <h4>{{ S.references.writes(s.label) }}</h4>
          <div v-for="l in writable(s.account.libraries)" :key="l.id" class="references-writes" :data-testid="`references-writes:${l.id}`">
            <p class="device-who">{{ l.name }}</p>
            <!-- Its notes edited from the Library view (0191). -->
            <label v-if="l.notes" class="pref-check references-edits">
              <input
                type="checkbox"
                :checked="!!l.edits"
                :disabled="!!busy"
                :data-testid="`references-edits:${l.id}`"
                @change="act(s.id, 'edits', () => api.setReferenceEdits(s.id, l.id, ($event.target as HTMLInputElement).checked))"
              >
              <span>{{ S.references.edits(s.label) }}</span>
            </label>
            <!-- What is marked on its PDFs on the person's devices written to it as annotations (0251): only where they say. -->
            <label class="pref-check references-edits">
              <input
                type="checkbox"
                :checked="!!l.marks"
                :disabled="!!busy"
                :data-testid="`references-marks:${l.id}`"
                @change="act(s.id, 'marks', () => api.setReferenceMarks(s.id, l.id, ($event.target as HTMLInputElement).checked))"
              >
              <span>{{ S.references.marks(s.label) }}</span>
            </label>
          </div>
        </template>
      </template>
    </template>
    <p v-else class="muted components-note">{{ S.references.notHere }}</p>
    <ErrorBanner v-if="error?.id === s.id" :error="error.error" inline />
  </section>
</template>

<style scoped>
.references-writes { display: grid; gap: var(--sp-4); margin-bottom: var(--sp-8); font-size: var(--fs-13); }
.references-writes > p { margin: 0; font-weight: 600; }
</style>
