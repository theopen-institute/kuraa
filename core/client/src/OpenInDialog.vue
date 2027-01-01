<script setup lang="ts">
// Open in… (0527) on a computer whose host opens files: the apps this computer has for the file's kind, the one it
// opens it in first at the top, as the host lists them (open-with.ts); one chosen opens it there, as it is, and the
// dialog closes. Where the system shows its own chooser instead (Windows), its default and Choose another app…; where
// the host can list none (a Linux without gio), its default alone. Other app… lists every app installed in their place
// (1131), searched by name. A file that would run as a program is only shown in its folder (0301).
import { computed, nextTick, onMounted, ref, useTemplateRef } from 'vue';
import type { HostApi } from './api.js';
import { isMac, isWindows } from './keys.js';
import { S } from './strings.js';
import ModalDialog from './ModalDialog.vue';

const props = defineProps<{
  api: HostApi;
  /** The workspace's file; for a copy of another (`copy`), its name. */
  path: string;
  /** A file that is not the workspace's (1152: a PDF of a library), by the copy the host keeps to open. */
  copy?: string;
  /** What it is called where it is shown: a document's title (the filename where it has none). */
  name?: string | null;
}>();
const emit = defineEmits<{ close: [] }>();

interface App { id: string; name: string; default: boolean }
const name = props.path.slice(props.path.lastIndexOf('/') + 1);
const shown = props.name || name;
const how = ref<'app' | 'folder' | null>(null);
const apps = ref<App[]>([]);
const chooser = ref(false);
const others = ref(false);
const error = ref<string | null>(null);
/** The app being opened in (its id; `''` the default, `chooser` the system's): its button shows it at work. */
const busy = ref<string | null>(null);

onMounted(async () => {
  try {
    const r = await props.api.openWithApps(props.path, props.copy);
    how.value = r.how;
    apps.value = r.apps ?? [];
    chooser.value = !!r.chooser;
    others.value = !!r.others;
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
});

/** Every app installed, once Other app… is pressed, and what is searched for among them. */
const all = ref<App[] | null>(null);
const query = ref('');
const found = computed(() => {
  const words = query.value.toLowerCase().trim().split(/\s+/);
  return (all.value ?? []).filter((a) => words.every((w) => a.name.toLowerCase().includes(w)));
});
const search = useTemplateRef<HTMLInputElement>('search');
async function showAll() {
  error.value = null;
  try {
    all.value = await props.api.allApps(props.path, props.copy);
    await nextTick();
    search.value?.focus();
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
}

/** No list from the host: its default app, by itself. */
const defaultOnly = computed(() => how.value === 'app' && !apps.value.length);
const finder = isMac() ? 'Finder' : isWindows() ? 'File Explorer' : null;

/** Opened in `app` (an id the host listed, `chooser`), or in its default (`''`), or shown in its folder. */
async function open(app: string) {
  if (busy.value !== null) return;
  busy.value = app;
  error.value = null;
  try {
    await (app ? props.api.openFileWith(props.path, app, props.copy) : props.api.openFile(props.path, props.copy));
    emit('close');
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = null;
  }
}
</script>

<template>
  <ModalDialog labelledby="open-in-title" @escape="emit('close')" @backdrop="emit('close')">
    <div class="modal open-in" data-testid="open-in-dialog">
      <h2 id="open-in-title">{{ S.openIn.title(shown) }}</h2>
      <p v-if="how === null && !error" class="muted" role="status">{{ S.openIn.finding }}</p>
      <template v-else-if="how === 'folder'">
        <p class="muted">{{ S.openElsewhere.runsTip(name) }}</p>
        <button type="button" :disabled="busy !== null" data-testid="open-in-folder" @click="open('')">{{ S.openElsewhere.showIn(finder) }}</button>
      </template>
      <template v-else-if="all">
        <input ref="search" v-model="query" type="search" :placeholder="S.openIn.search" :aria-label="S.openIn.search" spellcheck="false" data-testid="open-in-search" @keydown.enter.prevent="found[0] && open(found[0].id)">
        <p v-if="!found.length" class="muted">{{ S.openIn.none }}</p>
      </template>
      <ul v-if="all ? found.length : apps.length" class="open-in-apps" :aria-label="S.openIn.apps" data-testid="open-in-apps">
        <li v-for="a in all ? found : apps" :key="a.id">
          <button type="button" class="open-in-app" :title="a.id" :disabled="busy !== null" :aria-busy="busy === a.id" :data-testid="`open-in-app:${a.name}`" @click="open(a.id)">
            <span class="open-in-name">{{ a.name }}</span>
            <span v-if="a.default" class="open-in-default">{{ S.openIn.default }}</span>
          </button>
        </li>
      </ul>
      <template v-else-if="defaultOnly && !all">
        <button type="button" :disabled="busy !== null" data-testid="open-in-default" @click="open('')">{{ S.openIn.inDefault }}</button>
        <button v-if="chooser" type="button" :disabled="busy !== null" data-testid="open-in-chooser" @click="open('chooser')">{{ S.openIn.chooser }}</button>
      </template>
      <p v-if="error" class="open-in-error" role="alert">{{ error }}</p>
      <div class="modal-actions">
        <button v-if="others && !all" type="button" data-testid="open-in-other" @click="showAll">{{ S.openIn.other }}</button>
        <button type="button" data-testid="open-in-cancel" @click="emit('close')">{{ S.common.cancel }}</button>
      </div>
    </div>
  </ModalDialog>
</template>

<style scoped>
.open-in-apps { list-style: none; margin: 0; padding: 0; max-height: min(360px, 55vh); overflow: auto; display: grid; gap: var(--sp-2); }
.open-in-app { width: 100%; display: flex; align-items: baseline; gap: var(--sp-8); text-align: left; background: none; border: none; border-radius: var(--r-6); padding: var(--sp-6) var(--sp-8); }
.open-in-app:hover:not(:disabled), .open-in-app:focus-visible { background: var(--selected); }
.open-in-app[aria-busy='true'] { opacity: 0.6; }
.open-in-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.open-in-default { color: var(--muted); font-size: var(--fs-12); }
.open-in-error { margin: 0; color: var(--warn); }
@media (hover: none) { .open-in-app { min-height: 44px; } }
</style>
