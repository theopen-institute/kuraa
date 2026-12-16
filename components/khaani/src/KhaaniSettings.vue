<script setup lang="ts">
// Kuraa Khaani's settings for the workspace (0600, Settings › Components › Kuraa Khaani): each project's library, where
// its reading responses' items are found and linked from (a Zotero group, say, shared by everyone in it), kept in the
// project's file, so for everyone in the workspace. Saved as it is chosen.
import { computed, onBeforeUnmount, ref } from 'vue';
import type { PageContext } from '@kuraa-writer/page-kit';
import { REFERENCE_SERVICE } from '@kuraa-writer/library/contract';
import { libraryKey, libraryOptions, type LibrarySource } from './libraries.js';
import { projectLibraries, projects, setProjectLibrary } from './store.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext }>();
const ctx = props.ctx;
const refs = ctx.service(REFERENCE_SERVICE);
const mayChange = computed(() => ctx.status().mayChange);

const libraries = computed(() => projectLibraries.value);
const folders = computed(() => [...projects.value].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true })));

/** The writer's sources and their libraries switched on, asked again whenever their keys or libraries change. */
const sources = ref<LibrarySource[]>([]);
async function readSources() {
  if (!refs) return;
  try {
    sources.value = await refs.sources();
  } catch (e) {
    ctx.notify(ctx.explain(e).text, 'warn');
  }
}
void readSources();
const stop = refs?.onChange(() => void readSources()) ?? (() => {});
onBeforeUnmount(stop);

const labels = { every: S.everyLibrary, unreached: S.unreached };
const optionsOf = (folder: string) => libraryOptions(sources.value, libraries.value[folder] ?? null, labels);

const saving = ref<string | null>(null);
async function choose(folder: string, key: string) {
  const chosen = optionsOf(folder).find((o) => o.key === key);
  if (!chosen || key === libraryKey(libraries.value[folder] ?? null)) return;
  saving.value = folder;
  try {
    await setProjectLibrary(ctx, folder, chosen.library);
  } catch (e) {
    ctx.notify(ctx.explain(e).text, 'warn');
  } finally {
    saving.value = null;
  }
}
</script>

<template>
  <div class="khaani-settings">
    <div class="khaani-setting" data-testid="khaani-libraries-setting">
      <span>{{ S.librariesSetting }}</span>
      <span class="khaani-setting-about">{{ refs ? S.librariesAbout : S.librariesNoLibrary }}</span>
      <p v-if="!folders.length" class="khaani-setting-about">{{ S.noProjects }}</p>
      <label v-for="f in folders" :key="f" class="khaani-library-row" :data-testid="`khaani-library-row:${f}`">
        <span class="khaani-library-project">{{ f || S.top }}</span>
        <select
          :value="libraryKey(libraries[f] ?? null)"
          :disabled="!refs || !mayChange || saving === f"
          :data-testid="`khaani-library:${f}`"
          @change="choose(f, ($event.target as HTMLSelectElement).value)"
        >
          <option v-for="o in optionsOf(f)" :key="o.key" :value="o.key">{{ o.label }}</option>
        </select>
      </label>
    </div>
  </div>
</template>
