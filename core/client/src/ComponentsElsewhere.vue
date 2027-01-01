<script setup lang="ts">
// Settings › Components, from elsewhere (0196, step 8): the components from packages the host has, its owner's
// alone to see and change. Each as its package says it is (its label, version, author, page), what it brings, and
// whether it is in use or why not: one in the Components folder that failed to load is listed here, the app having
// started without it. Add from a folder… copies a component into the folder, loads it and opens every workspace again
// with it, then the page loads again to use its part in the page; Remove takes it out of the folder, in use until the
// app starts again (a module once loaded cannot be unloaded): Restart Kuraa, where the app restarts itself (0900).
// Your components (0925): added from a git repository (its branch followed, an update offered as it gets a newer commit),
// a zip file (updated from another) or a folder, each saying where it came from; an update in use when the app starts
// again, as a removal is.
import { computed, nextTick, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import type { ComponentInfo, HubApi } from './api.js';
import type { ComponentFrom, ComponentSource } from './hubHostSettings.js';
import { ago } from './labels.js';
import type { HostSettingsForm } from './hostSettings.js';
import type { Shell } from './shell.js';
import { S } from './strings.js';
import FolderPicker from './FolderPicker.vue';
import HelpTip from './HelpTip.vue';

const props = defineProps<{
  hub: HubApi;
  shell: Shell;
  form: HostSettingsForm;
  /** The component whose row is brought into view (1143: from the notification of its update). */
  at?: string;
  /** A repository to add from, filled in where it is added (1152): of a component your server has on for you. */
  offered?: { url: string; branch?: string; folder?: string } | null;
}>();

const view = props.form.view;
const components = computed<ComponentInfo[]>(() => view.value?.components ?? []);
const folder = computed(() => view.value?.componentsFolder ?? null);
const without = computed(() => !!view.value?.withoutComponents);
const canAdd = computed(() => !!folder.value && !without.value);

const busy = ref(false);
const error = ref('');
const notice = ref('');
const picking = shallowRef(false);
/** The git form, open (0925 §1). */
const git = ref<{ url: string; branch: string; folder: string } | null>(null);
const gitForm = useTemplateRef<HTMLElement>('gitForm');
watch(() => canAdd.value && props.offered, async (o) => {
  if (!o) return;
  git.value = { url: o.url, branch: o.branch ?? '', folder: o.folder ?? '' };
  await nextTick();
  gitForm.value?.scrollIntoView({ block: 'center' });
}, { immediate: true, flush: 'post' });
/** What a row is doing: checking, updating. */
const doing = ref<{ id: string; what: 'check' | 'update' } | null>(null);
const zipInput = ref<HTMLInputElement | null>(null);
const restarting = ref(false);

/**
 * Restart Kuraa: where the app can, its host alone, the window kept (0944 §5), and this page loaded again once the host
 * is back, for the components' page halves; else the whole app (0900).
 */
async function restart() {
  if (!props.shell.restartHost) return props.shell.restartApp?.();
  restarting.value = true;
  try {
    await props.shell.restartHost();
    location.reload();
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
    restarting.value = false;
  }
}
/** The component a zip file chosen updates, or null to add one. */
const zipFor = ref<string | null>(null);
/** As the host takes one (hub-components' ZIP_MOST_SENT). */
const ZIP_MOST_MB = 48;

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

async function added(from: string | ComponentFrom) {
  picking.value = false;
  busy.value = true;
  error.value = '';
  notice.value = '';
  try {
    const before = new Set(components.value.map((c) => c.id));
    const v = await props.hub.hostSettings.addComponent(from);
    view.value = v;
    if (typeof from !== 'string' && 'zip' in from && from.replace) {
      // An update from a zip file: in use when the app starts again, as the row says.
      return;
    }
    const c = v.components.find((x) => x.id && !before.has(x.id));
    git.value = null;
    notice.value = S.elsewhere.added(c?.label ?? (typeof from === 'string' ? from : 'git' in from ? from.git.url : 'zip' in from ? from.zip.name : from.path));
    // Its part in the page, and the page's own lists, are loaded as the page opens: it opens again.
    setTimeout(() => location.reload(), 1200);
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}

function addGit() {
  const g = git.value;
  if (!g?.url.trim()) return;
  void added({ git: { url: g.url.trim(), ...(g.branch.trim() ? { branch: g.branch.trim() } : {}), ...(g.folder.trim() ? { folder: g.folder.trim() } : {}) } });
}

function chooseZip(forId: string | null) {
  error.value = '';
  zipFor.value = forId;
  zipInput.value?.click();
}

async function zipChosen(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (file.size > ZIP_MOST_MB * 1024 * 1024) {
    error.value = S.elsewhere.zipTooLarge(ZIP_MOST_MB);
    return;
  }
  const data = base64(new Uint8Array(await file.arrayBuffer()));
  await added({ zip: { name: file.name, data }, ...(zipFor.value ? { replace: zipFor.value } : {}) });
}

/** Bytes as base64, in parts (a spread of 48 MB would overflow the stack). */
function base64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Its repository asked for a newer commit (0925 §5): `force` past the ten minutes a check is kept. */
async function check(force: boolean, id?: string) {
  error.value = '';
  if (id) doing.value = { id, what: 'check' };
  try {
    view.value = await props.hub.hostSettings.checkComponents(force);
  } catch (e) {
    if (id) error.value = (e as Error).message;
  } finally {
    if (id) doing.value = null;
  }
}

/** Updated; or held to a version of its repository's from now on, or to its branch again (null), where one is chosen (1155). */
async function update(id: string, version?: string | null) {
  error.value = '';
  doing.value = { id, what: 'update' };
  try {
    view.value = await props.hub.hostSettings.updateComponent(id, version);
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    doing.value = null;
  }
}

// Asked as the screen opens, where one came from a repository: the host asks each at most every ten minutes.
onMounted(() => {
  if (components.value.some((c) => c.source?.kind === 'git')) void check(false);
});

// The row asked for in view, once it is listed; again where another is asked for.
const list = useTemplateRef<HTMLElement>('list');
watch(() => props.at && components.value.some((c) => c.id === props.at) && props.at, (id) => {
  if (id) [...(list.value?.children ?? [])].find((li) => (li as HTMLElement).dataset.id === id)?.scrollIntoView({ block: 'center' });
}, { immediate: true, flush: 'post' });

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
const from = (s: ComponentSource) => s.kind === 'git' ? S.elsewhere.fromGit(s.url, s.branch, s.commit, s.tag) + (s.folder ? `/${s.folder}` : '') : s.kind === 'zip' ? S.elsewhere.fromZip(s.name) : S.elsewhere.fromFolder;
/** The versions to choose from, the one held to among them though its repository has it no more. */
const withHeld = (versions: string[], held: string | undefined) => (held && !versions.includes(held) ? [held, ...versions] : versions);
const mine = (c: ComponentInfo) => c.from === 'folder' && !!c.id && !c.removed;
</script>

<template>
  <section class="settings-part components-elsewhere" data-testid="components-elsewhere">
    <h4>{{ S.elsewhere.title }}<HelpTip :text="S.elsewhere.about" :about="S.elsewhere.title" /></h4>
    <p class="menu-facts" data-testid="components-folder">{{ without ? S.elsewhere.without : folder ? S.elsewhere.folder(folder) : S.elsewhere.named }}</p>
    <ul v-if="components.length" ref="list" class="elsewhere-list">
      <li v-for="c in components" :key="c.path" class="elsewhere-item" :data-id="c.id" :data-testid="`component-elsewhere:${c.id ?? c.path}`">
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
        <!-- Where it came from, and how it stands against it (0925 §7). -->
        <p v-if="c.source" class="menu-facts elsewhere-source" data-testid="component-source">{{ from(c.source) }}</p>
        <p v-if="c.update && 'problem' in c.update" class="elsewhere-problem" data-testid="component-update-problem">{{ S.elsewhere.notOffered(c.update.problem) }}</p>
        <p v-else-if="c.source?.kind === 'git' && !c.source.tag && !c.update && c.checked && !c.updated" class="menu-facts" data-testid="component-up-to-date">{{ S.elsewhere.upToDate(ago(c.checked)) }}</p>
        <div v-if="c.updated" class="elsewhere-removed">
          <span class="menu-facts" data-testid="component-updated">{{ S.elsewhere.updated(c.updated) }}</span>
          <button v-if="shell.restartHost || shell.restartApp" type="button" data-testid="component-restart" :disabled="restarting" @click="restart()">{{ restarting ? S.elsewhere.restarting : S.elsewhere.restart }}</button>
        </div>
        <!-- Removed, but in use until the app starts again: said in a line, and Restart Kuraa where the app restarts
             itself (the desktop app's; 0900). -->
        <div v-if="c.removed" class="elsewhere-removed">
          <span class="menu-facts" data-testid="component-removed">{{ S.elsewhere.removed }}</span>
          <button v-if="shell.restartHost || shell.restartApp" type="button" data-testid="component-restart" :disabled="restarting" @click="restart()">{{ restarting ? S.elsewhere.restarting : S.elsewhere.restart }}</button>
        </div>
        <label v-if="mine(c) && c.id && c.source?.kind === 'git' && !c.updated && c.versions?.length" class="elsewhere-version">
          {{ S.elsewhere.keepAt }}
          <select :value="c.source.tag ?? ''" :disabled="!!doing" :data-testid="`component-version:${c.id}`" @change="update(c.id, ($event.target as HTMLSelectElement).value || null)">
            <option value="">{{ S.elsewhere.newest(c.source.branch) }}</option>
            <option v-for="v in withHeld(c.versions, c.source.tag)" :key="v" :value="v">{{ v }}</option>
          </select>
        </label>
        <div v-if="mine(c) && c.id" class="menu-actions">
          <template v-if="c.source?.kind === 'git' && !c.updated">
            <button v-if="c.update && 'version' in c.update" type="button" class="primary" :disabled="!!doing" :data-testid="`component-update:${c.id}`" @click="update(c.id)">
              {{ doing?.id === c.id && doing.what === 'update' ? S.elsewhere.updating : S.elsewhere.updateTo(c.update.version) }}
            </button>
            <button v-else type="button" :disabled="!!doing" :data-testid="`component-check:${c.id}`" @click="check(true, c.id)">
              {{ doing?.id === c.id && doing.what === 'check' ? S.elsewhere.checking : S.elsewhere.check }}
            </button>
          </template>
          <button v-else-if="c.source?.kind === 'zip'" type="button" :disabled="busy" :data-testid="`component-update-zip:${c.id}`" @click="chooseZip(c.id)">{{ S.elsewhere.updateFromZip }}</button>
          <!-- One in use is removed as Kuraa next starts; one that could not be loaded, at once (1000 K2). -->
          <button type="button" :title="c.problem ? undefined : S.elsewhere.removeLater" :data-testid="`component-remove:${c.id}`" @click="remove(c.id)">{{ S.elsewhere.remove }}</button>
        </div>
      </li>
    </ul>
    <p v-else class="menu-facts" data-testid="components-none">{{ S.elsewhere.none }}</p>
    <p v-if="error" class="elsewhere-problem" role="alert" data-testid="component-add-error">{{ error }}</p>
    <p v-if="notice" class="menu-facts" role="status" data-testid="component-added">{{ notice }}</p>
    <!-- Three ways in (0925 §1): a git repository first, a zip file, a folder. -->
    <form v-if="canAdd && git" ref="gitForm" class="elsewhere-git" data-testid="component-git" @submit.prevent="addGit">
      <label><span>{{ S.elsewhere.gitUrl }}<HelpTip :text="S.elsewhere.gitAbout" :about="S.elsewhere.gitUrl" /></span> <input v-model="git.url" type="url" required :placeholder="S.elsewhere.gitUrlPlaceholder" data-testid="component-git-url" spellcheck="false" autocapitalize="off" autocorrect="off" /></label>
      <label>{{ S.elsewhere.gitBranch }} <input v-model="git.branch" type="text" :placeholder="S.elsewhere.gitBranchPlaceholder" data-testid="component-git-branch" spellcheck="false" autocapitalize="off" autocorrect="off" /></label>
      <label>{{ S.elsewhere.gitFolder }} <input v-model="git.folder" type="text" :placeholder="S.elsewhere.gitFolderPlaceholder" data-testid="component-git-folder" spellcheck="false" autocapitalize="off" autocorrect="off" /></label>
      <div class="menu-actions">
        <button type="submit" class="primary" :disabled="busy || !git.url.trim()" data-testid="component-git-add">{{ busy ? S.elsewhere.adding : S.elsewhere.gitAdd }}</button>
        <button type="button" :disabled="busy" @click="git = null">{{ S.elsewhere.cancel }}</button>
      </div>
    </form>
    <div v-else-if="canAdd" class="menu-actions">
      <button type="button" :disabled="busy" data-testid="component-add-git" @click="git = { url: '', branch: '', folder: '' }">{{ S.elsewhere.addGit }}</button>
      <button type="button" :disabled="busy" data-testid="component-add-zip" @click="chooseZip(null)">{{ S.elsewhere.addZip }}</button>
      <button type="button" :disabled="busy" data-testid="component-add" @click="add">{{ busy ? S.elsewhere.adding : S.elsewhere.add }}</button>
    </div>
    <input ref="zipInput" type="file" accept=".zip,application/zip" hidden data-testid="component-zip-input" @change="zipChosen" />
    <FolderPicker v-if="picking" :hub="hub" :title="S.elsewhere.choose" @chosen="added" @cancel="picking = false" />
  </section>
</template>

<style scoped>
.elsewhere-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-10); }
.elsewhere-item { display: grid; gap: var(--sp-2); }
.elsewhere-head { display: flex; gap: var(--sp-8); align-items: baseline; flex-wrap: wrap; }
.elsewhere-removed { display: flex; gap: var(--sp-8); align-items: center; flex-wrap: wrap; }
.elsewhere-source { overflow-wrap: anywhere; }
.elsewhere-version { display: flex; gap: var(--sp-8); align-items: center; font-size: var(--fs-13); }
.elsewhere-git { display: grid; gap: var(--sp-6); }
.elsewhere-git label { display: grid; gap: var(--sp-2); font-size: var(--fs-13); }
.elsewhere-problem { margin: 0; font-size: var(--fs-13); color: var(--warn); overflow-wrap: anywhere; }
</style>
