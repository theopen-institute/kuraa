<script setup lang="ts">
// Settings › Components, from elsewhere (0196, step 8): the components from packages the host has, its owner's
// alone to see and change. Each as its package says it is (its label, version, author, page), what it brings, and
// whether it is in use or why not: one in the Components folder that failed to load is listed here, the app having
// started without it. Add from a folder… copies a component into the folder, loads it and opens every workspace again
// with it, then the page loads again to use its part in the page; Remove takes it out of the folder, in use until the
// app starts again (a module once loaded cannot be unloaded): Restart Kuraa, where the app restarts itself (0900).
import { computed, ref, shallowRef } from 'vue';
import type { ComponentInfo, HubApi } from './api.js';
import type { HostSettingsForm } from './hostSettings.js';
import type { Shell } from './shell.js';
import { S } from './strings.js';
import FolderPicker from './FolderPicker.vue';
import HelpTip from './HelpTip.vue';

const props = defineProps<{ hub: HubApi; shell: Shell; form: HostSettingsForm }>();

const view = props.form.view;
const components = computed<ComponentInfo[]>(() => view.value?.components ?? []);
const folder = computed(() => view.value?.componentsFolder ?? null);
const without = computed(() => !!view.value?.withoutComponents);
const canAdd = computed(() => !!folder.value && !without.value);

const busy = ref(false);
const error = ref('');
const notice = ref('');
const picking = shallowRef(false);

async function add() {
  error.value = '';
  // The system's dialog where the app has one for its host (0369), else the page's own picker.
  const folder = props.shell.platform?.get('pick')?.folder;
  if (folder) {
    const picked = await folder('component');
    if (picked) await added(picked);
  } else {
    picking.value = true;
  }
}

async function added(path: string) {
  picking.value = false;
  busy.value = true;
  error.value = '';
  try {
    const before = new Set(components.value.map((c) => c.id));
    const v = await props.hub.hostSettings.addComponent(path);
    view.value = v;
    const c = v.components.find((x) => x.id && !before.has(x.id));
    notice.value = S.elsewhere.added(c?.label ?? path);
    // Its part in the page, and the page's own lists, are loaded as the page opens: it opens again.
    setTimeout(() => location.reload(), 1200);
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}

async function remove(id: string) {
  error.value = '';
  try {
    view.value = await props.hub.hostSettings.removeComponent(id);
  } catch (e) {
    error.value = (e as Error).message;
  }
}

const brings = (c: ComponentInfo) => c.brings.map((b) => S.elsewhere.brings[b] ?? b);
/** Points as its manifest says them (0403): `kuraa.page 6.0`. */
/** Sentences one after another, a space between: built here, as Vue's template drops a space that begins a part. */
const line = (...parts: (string | null)[]) => parts.filter(Boolean).join(' ');
const points = (p: { [point: string]: string } | undefined) => Object.entries(p ?? {}).map(([id, v]) => `${id} ${v}`);
</script>

<template>
  <section class="settings-part components-elsewhere" data-testid="components-elsewhere">
    <h4>{{ S.elsewhere.title }}<HelpTip :text="S.elsewhere.about" :about="S.elsewhere.title" /></h4>
    <p class="menu-facts" data-testid="components-folder">{{ without ? S.elsewhere.without : folder ? S.elsewhere.folder(folder) : S.elsewhere.named }}</p>
    <ul v-if="components.length" class="elsewhere-list">
      <li v-for="c in components" :key="c.path" class="elsewhere-item" :data-testid="`component-elsewhere:${c.id ?? c.path}`">
        <div class="elsewhere-head">
          <strong>{{ c.label }}</strong>
          <span class="menu-facts">
            <template v-if="c.version">{{ S.elsewhere.version(c.version) }}</template><template v-if="c.id"> · {{ c.id }}</template><template v-if="c.author"> · {{ S.elsewhere.by(c.author) }}</template>
          </span>
        </div>
        <p v-if="c.description" class="menu-facts">{{ c.description }}</p>
        <p class="menu-facts">
          {{ line(c.brings.length ? S.elsewhere.bringsList(brings(c)) : null, c.from === 'flag' ? S.elsewhere.flag : null) }}
          <template v-if="c.homepage">{{ ' ' }}<a :href="c.homepage" target="_blank" rel="noopener noreferrer">{{ S.elsewhere.homepage }}</a></template>
          <template v-if="c.funding">{{ ' ' }}<a :href="c.funding" target="_blank" rel="noopener noreferrer">{{ S.elsewhere.funding }}</a></template>
        </p>
        <!-- What it may do and where it runs, said; the points of Kuraa's it needs, uses and offers, folded away: what one
             of them missing means is said as its problem, below. -->
        <p v-if="c.may?.length || c.runtimes" class="menu-facts">
          {{ line(c.may?.length ? S.elsewhere.mayList(c.may.map((m) => S.elsewhere.may[m] ?? m)) : null, c.runtimes ? S.elsewhere.runsOn(c.runtimes.map((r) => S.elsewhere.runtimes[r] ?? r)) : null) }}
        </p>
        <details v-if="points(c.requires).length || points(c.uses).length || points(c.provides).length" class="menu-facts elsewhere-points" data-testid="component-manifest">
          <summary>{{ S.elsewhere.points }}</summary>
          {{ line(points(c.requires).length ? S.elsewhere.requiresList(points(c.requires)) : null, points(c.uses).length ? S.elsewhere.usesList(points(c.uses)) : null, points(c.provides).length ? S.elsewhere.providesList(points(c.provides)) : null) }}
        </details>
        <p v-if="c.problem" class="elsewhere-problem" data-testid="component-problem">{{ S.elsewhere.notInUse(c.problem) }}</p>
        <!-- Removed, but in use until the app starts again: said in a line, and Restart Kuraa where the app restarts
             itself (the desktop app's; 0900). -->
        <div v-if="c.removed" class="elsewhere-removed">
          <span class="menu-facts" data-testid="component-removed">{{ S.elsewhere.removed }}</span>
          <button v-if="shell.restartApp" type="button" data-testid="component-restart" @click="shell.restartApp()">{{ S.elsewhere.restart }}</button>
        </div>
        <div v-if="c.from === 'folder' && c.id && !c.removed" class="menu-actions">
          <button type="button" :data-testid="`component-remove:${c.id}`" @click="remove(c.id)">{{ S.elsewhere.remove }}</button>
        </div>
      </li>
    </ul>
    <p v-else class="menu-facts" data-testid="components-none">{{ S.elsewhere.none }}</p>
    <p v-if="error" class="elsewhere-problem" role="alert" data-testid="component-add-error">{{ error }}</p>
    <p v-if="notice" class="menu-facts" role="status" data-testid="component-added">{{ notice }}</p>
    <div v-if="canAdd" class="menu-actions">
      <button type="button" :disabled="busy" data-testid="component-add" @click="add">{{ busy ? S.elsewhere.adding : S.elsewhere.add }}</button>
    </div>
    <FolderPicker v-if="picking" :hub="hub" :title="S.elsewhere.choose" @chosen="added" @cancel="picking = false" />
  </section>
</template>

<style scoped>
.elsewhere-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-10); }
.elsewhere-item { display: grid; gap: var(--sp-2); }
.elsewhere-head { display: flex; gap: var(--sp-8); align-items: baseline; flex-wrap: wrap; }
.elsewhere-removed { display: flex; gap: var(--sp-8); align-items: center; flex-wrap: wrap; }
.elsewhere-problem { margin: 0; font-size: var(--fs-13); color: var(--warn); overflow-wrap: anywhere; }
</style>
