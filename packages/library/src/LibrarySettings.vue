<script setup lang="ts">
// Your reference libraries (decision 0177; the Library's settings since 0298, the core's before): for each source
// whose key you added (Settings › Components › Reference libraries), the libraries it reaches, each switched on
// (searched when you type @) or off, and what may be written back to them. All of it yours, kept on this computer
// beside your key, nothing of it in a workspace. Drawn below a source's key (`only`: that source), and as the
// Library's own panel, every source.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import type { FeatureClientContext } from '@kuraa/feature-kit/client';
import type { YourReferenceLibrary } from './contract.js';
import { S, when } from './strings.js';
import { settingsChanged } from './reference-service.js';
import { SWITCH_LIBRARY, UPDATE_SOURCES, YOUR_SOURCES } from './routes.js';

const props = defineProps<{ ctx: FeatureClientContext; only?: string }>();

interface Source { id: string; label: string; account: { name: string; libraries: YourReferenceLibrary[] } | null }

const sources = shallowRef<Source[] | null>(null);
const failed = ref<string | null>(null);
const busy = ref<string | null>(null);
const error = ref<{ id: string; text: string } | null>(null);

/** A copy being made for the first time is looked at again until it is made (or fails). */
let poll: ReturnType<typeof setTimeout> | null = null;
/** Gone: an answer that comes after sets nothing going again. */
let gone = false;
const copying = (list: Source[] | null) => !!list?.some((s) => s.account?.libraries.some((l) => l.on && l.copy && !l.copy.updated && !l.copy.problem));

async function load() {
  try {
    sources.value = (await props.ctx.route(YOUR_SOURCES)).sources;
    failed.value = null;
  } catch (e) {
    failed.value = e instanceof Error ? e.message : String(e);
  }
  if (poll) clearTimeout(poll);
  poll = !gone && copying(sources.value) ? setTimeout(() => void load(), 2000) : null;
}
let stop: (() => void) | null = null;
onMounted(() => {
  void load();
  // A key added or removed (its row above) changes what is reached.
  stop = props.ctx.onCredentialsChange(() => void load());
});
onBeforeUnmount(() => {
  gone = true;
  stop?.();
  if (poll) clearTimeout(poll);
});

const shown = computed(() => (sources.value ?? []).filter((s) => !props.only || s.id === props.only));

async function act(id: string, what: string, fn: () => Promise<unknown>) {
  busy.value = what;
  error.value = null;
  try {
    await fn();
  } catch (e) {
    error.value = { id, text: e instanceof Error ? e.message : String(e) };
  } finally {
    busy.value = null;
    await load();
    // What shows the libraries (the Library view) hears of it.
    settingsChanged();
  }
}
const set = (source: string, library: string, change: { on?: boolean; edits?: boolean; marks?: boolean }) =>
  act(source, Object.keys(change)[0]!, () => props.ctx.route(SWITCH_LIBRARY, { body: { source, library, ...change } }));

/** The libraries switched on that the key may change: what may be written back to them is asked apart. */
const writable = (ls: YourReferenceLibrary[]) => ls.filter((l) => l.on && l.write);

/** What is said of a library beside its switch: what the key may do there, and this computer's copy of it. */
function state(l: YourReferenceLibrary): string {
  if (!l.read) return S.cannotRead;
  const access = S.access(l);
  if (!l.on || !l.copy) return access;
  if (l.copy.updated) return `${access}; ${S.copy(l.copy.size, when(l.copy.updated))}`;
  return l.copy.problem ? access : `${access}; ${S.copying.toLowerCase()}`;
}
</script>

<template>
  <p v-if="failed" class="library-settings-note" role="alert">{{ failed }}</p>
  <p v-else-if="sources && !sources.length" class="library-settings-note">{{ S.noSources }}</p>
  <section v-for="s in shown" :key="s.id" class="library-settings" :data-testid="`references:${s.id}`">
    <h3 v-if="!only">{{ s.label }}</h3>
    <p v-if="!s.account" class="library-settings-note">{{ S.noKey(s.label) }}</p>
    <!-- The libraries it reaches: each searched when you type @, unless switched off. -->
    <template v-else>
      <h4>{{ S.libraries }}</h4>
      <ul class="library-settings-list">
        <li v-for="l in s.account.libraries" :key="l.id" :data-testid="`references-library:${l.id}`">
          <label>
            <input
              type="checkbox"
              :checked="l.on"
              :disabled="!!busy || !l.read"
              :data-testid="`references-on:${l.id}`"
              @change="set(s.id, l.id, { on: ($event.target as HTMLInputElement).checked })"
            >
            <span class="library-settings-name">{{ l.name }}</span>
          </label>
          <span class="library-settings-state">{{ state(l) }}</span>
          <p v-if="l.on && l.copy?.problem" class="library-settings-problem" role="alert">{{ l.copy.problem }}</p>
        </li>
      </ul>
      <p v-if="s.account.libraries.some((l) => l.on)">
        <button type="button" :disabled="!!busy" data-testid="references-update" @click="act(s.id, 'update', () => ctx.route(UPDATE_SOURCES, { body: { source: s.id } }))">{{ busy === 'update' ? S.updating : S.updateNow }}</button>
      </p>
      <p class="library-settings-note">{{ S.librariesAbout }}</p>

      <!-- Writing to its libraries from Kuraa's own views: only where the person says (0191, 0251). A section of its
           own, apart from the switches above: those say what is searched, these what is written back. -->
      <template v-if="writable(s.account.libraries).length">
        <h4>{{ S.writes(s.label) }}</h4>
        <div v-for="l in writable(s.account.libraries)" :key="l.id" class="library-settings-writes" :data-testid="`references-writes:${l.id}`">
          <p class="library-settings-name">{{ l.name }}</p>
          <!-- Its notes edited from the Library view (0191). -->
          <label v-if="l.notes">
            <input
              type="checkbox"
              :checked="!!l.edits"
              :disabled="!!busy"
              :data-testid="`references-edits:${l.id}`"
              @change="set(s.id, l.id, { edits: ($event.target as HTMLInputElement).checked })"
            >
            <span>{{ S.edits(s.label) }}</span>
          </label>
          <!-- What is marked on its PDFs on the person's devices written to it as annotations (0251): only where they say. -->
          <label>
            <input
              type="checkbox"
              :checked="!!l.marks"
              :disabled="!!busy"
              :data-testid="`references-marks:${l.id}`"
              @change="set(s.id, l.id, { marks: ($event.target as HTMLInputElement).checked })"
            >
            <span>{{ S.marks(s.label) }}</span>
          </label>
        </div>
      </template>
    </template>
    <p v-if="error?.id === s.id" class="library-settings-problem" role="alert">{{ error.text }}</p>
  </section>
</template>

<style scoped>
.library-settings { margin-bottom: var(--sp-12, 12px); font-size: var(--fs-13, 13px); }
.library-settings h4 { margin: var(--sp-8, 8px) 0 var(--sp-4, 4px); font-size: var(--fs-13, 13px); }
.library-settings-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-4, 4px); }
.library-settings-list li { display: flex; flex-wrap: wrap; gap: var(--sp-8, 8px); align-items: baseline; }
.library-settings label { display: inline-flex; gap: var(--sp-6, 6px); align-items: baseline; }
.library-settings-state, .library-settings-note { color: var(--muted, #666); }
.library-settings-problem { color: var(--warn); margin: 0; flex-basis: 100%; }
.library-settings-writes { display: grid; gap: var(--sp-4, 4px); margin-bottom: var(--sp-8, 8px); }
.library-settings-writes > p { margin: 0; font-weight: 600; }
</style>
