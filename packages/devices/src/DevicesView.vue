<script setup lang="ts">
// The Devices view (0181), a navigation view: each device paired here, with
// what was sent to it from this workspace (each with the marks made on it, and
// how many no comment keeps yet: opened, the document shows them), the notebooks
// in the Kuraa folder to bring in, and the device's whole library as a tree of
// its folders, filtered by name, a document opened in a tab of its own (read
// from the device then, never put in the workspace). Looked at again when the
// device syncs, when a pairing changes, and when asked.
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import { openIn, type DeviceLibraryEntry, type DeviceOverview, type DeviceService, type NavigationContext } from '@kuraa/feature-kit/client';
import { S } from './strings.js';

const props = defineProps<{ ctx: NavigationContext }>();

/** The core's devices; absent in a core from before them. */
const devices: DeviceService | undefined = (() => {
  try {
    return props.ctx.host.devices;
  } catch {
    return undefined;
  }
})();

const overview = shallowRef<DeviceOverview[] | null>(null);
const failed = ref<string | null>(null);
const looking = ref(false);
const paired = computed(() => (overview.value ?? []).filter((d) => d.account));
const unpaired = computed(() => (overview.value ?? []).filter((d) => !d.account));

/** Each device's library, as last listed, and what could not be. */
const libraries = shallowRef(new Map<string, { entries: DeviceLibraryEntry[]; own: string | null }>());
const libraryFailed = ref(new Map<string, string>());
const filter = ref('');
/** The folders open, by device and folder. */
const expanded = ref(new Set<string>());
const listedOnce = new Set<string>();

async function look(fresh = false) {
  if (!devices?.overview) return;
  looking.value = true;
  try {
    overview.value = await devices.overview(fresh);
    failed.value = null;
    for (const d of overview.value) if (d.account && d.browse) void loadLibrary(d.id);
  } catch (e) {
    failed.value = e instanceof Error ? e.message : String(e);
  } finally {
    looking.value = false;
  }
}

async function loadLibrary(device: string) {
  if (!devices?.library) return;
  try {
    const l = await devices.library(device);
    libraries.value = new Map(libraries.value).set(device, l);
    if (libraryFailed.value.has(device)) {
      const next = new Map(libraryFailed.value);
      next.delete(device);
      libraryFailed.value = next;
    }
    // Kuraa's folder open to begin with (the first time it is listed here).
    if (l.own && !listedOnce.has(device)) expanded.value = new Set(expanded.value).add(`${device}:${l.own}`);
    listedOnce.add(device);
  } catch (e) {
    libraryFailed.value = new Map(libraryFailed.value).set(device, e instanceof Error ? e.message : String(e));
  }
}

void look();
const stops = [devices?.onMarks(() => void look()), devices?.onChange(() => void look())];
// A comment kept in a document changes how many are not kept: looked at again a moment after files change.
let soon: ReturnType<typeof setTimeout> | null = null;
stops.push(props.ctx.onChange(() => {
  if (soon) clearTimeout(soon);
  soon = setTimeout(() => void look(), 1500);
}));
onBeforeUnmount(() => {
  for (const s of stops) s?.();
  if (soon) clearTimeout(soon);
});

/** A tree of a library: its rows, those in open folders shown; filtered, every document whose name matches, by its folders. */
function rowsOf(device: string): { e: DeviceLibraryEntry; depth: number; more: boolean; path?: string }[] {
  const l = libraries.value.get(device);
  if (!l) return [];
  const words = filter.value.trim().toLowerCase();
  const byId = new Map(l.entries.map((e) => [e.id, e]));
  const order = (a: DeviceLibraryEntry, b: DeviceLibraryEntry) =>
    Number(b.folder) - Number(a.folder) || Number(b.id === l.own) - Number(a.id === l.own) || a.name.localeCompare(b.name, undefined, { numeric: true });
  if (words) {
    const pathOf = (e: DeviceLibraryEntry) => {
      const names: string[] = [];
      for (let at = byId.get(e.parent), n = 0; at && n < 64; at = byId.get(at.parent), n++) names.unshift(at.name);
      return names.join(' / ');
    };
    return l.entries.filter((e) => !e.folder && e.name.toLowerCase().includes(words)).sort(order).map((e) => ({ e, depth: 0, more: false, path: pathOf(e) }));
  }
  const children = new Map<string, DeviceLibraryEntry[]>();
  for (const e of l.entries) children.set(e.parent, [...(children.get(e.parent) ?? []), e]);
  const rows: { e: DeviceLibraryEntry; depth: number; more: boolean }[] = [];
  const walk = (parent: string, depth: number) => {
    for (const e of [...(children.get(parent) ?? [])].sort(order)) {
      const more = e.folder && children.has(e.id);
      rows.push({ e, depth, more });
      if (more && expanded.value.has(`${device}:${e.id}`)) walk(e.id, depth + 1);
    }
  };
  walk('', 0);
  return rows;
}

function toggle(device: string, id: string) {
  const key = `${device}:${id}`;
  const next = new Set(expanded.value);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  expanded.value = next;
}

function openDocument(d: DeviceOverview, e: DeviceLibraryEntry, ev?: MouseEvent) {
  props.ctx.showPage('document', { device: d.id, label: d.label, id: e.id, name: e.name }, { in: ev ? openIn(ev) : 'here' });
}

/** A document sent, opened: the document it was made from, or the folder compiled. */
const exists = (path: string) => path === '/' || (path.endsWith('/') ? props.ctx.files().some((f) => f.path.startsWith(path)) : props.ctx.files().some((f) => f.path === path));
function openSent(path: string, ev?: MouseEvent) {
  if (!exists(path)) return;
  const how = ev ? openIn(ev) : 'here';
  if (path.endsWith('/')) props.ctx.showFolder(path === '/' ? '' : path.slice(0, -1), undefined, { in: how });
  else props.ctx.open(path, { in: how });
}

const bringing = ref<string | null>(null);
const brought = ref<{ device: string; path: string } | null>(null);
const bringFailed = ref<string | null>(null);
async function bringIn(device: string, id: string, link = false) {
  if (!devices) return;
  bringing.value = `${device}:${id}:${link ? 'link' : 'take'}`;
  bringFailed.value = null;
  try {
    const path = link ? (await devices!.link!(device, id, '')).path : (await devices!.take!(device, id, '')).path;
    brought.value = { device, path };
    // Linked: the view says so, by the notebook.
    if (link) void look();
  } catch (e) {
    bringFailed.value = e instanceof Error ? e.message : String(e);
  } finally {
    bringing.value = null;
  }
}

function goPair() {
  props.ctx.openSettings({ section: 'components', kind: 'devices' });
}
const pairNote = computed(() => {
  const text = S.notPaired(unpaired.value.map((d) => d.label).join(' or '));
  const i = text.indexOf(S.settingsPlace);
  return i < 0 ? { text } : { text, before: text.slice(0, i), after: text.slice(i + S.settingsPlace.length) };
});
</script>

<template>
  <div class="devices" data-testid="devices-view">
    <p v-if="!devices?.overview" class="devices-note">{{ S.none }}</p>
    <p v-else-if="failed && !overview" class="devices-note warn" role="alert" data-testid="devices-failed">{{ failed }}</p>
    <p v-else-if="!overview" class="devices-note">{{ S.loading }}</p>
    <p v-else-if="!overview.length" class="devices-note">{{ S.none }}</p>
    <template v-else>
      <!-- None paired: where to pair one, a link to there (0183). -->
      <p v-if="!paired.length" class="devices-note" data-testid="devices-not-paired">
        <template v-if="pairNote.before !== undefined">{{ pairNote.before }}<button type="button" class="devices-link inline" :title="S.settingsPlaceTitle" data-testid="devices-open-settings" @click="goPair">{{ S.settingsPlace }}</button>{{ pairNote.after }}</template>
        <template v-else>{{ pairNote.text }}</template>
      </p>
      <section v-for="d in paired" :key="d.id" class="devices-device" :data-testid="`device:${d.id}`">
        <div class="devices-head">
          <div class="devices-name">
            <strong>{{ d.label }}</strong>
            <span class="devices-muted" data-testid="devices-account">{{ S.account(d.account!) }}</span>
          </div>
          <button type="button" class="devices-refresh" :disabled="looking" :title="S.refresh" :aria-label="S.refresh" data-testid="devices-refresh" @click="look(true)">{{ looking ? '…' : '↻' }}</button>
        </div>
        <p v-for="p in d.problems" :key="p" class="devices-note warn" role="alert">{{ p }}</p>

        <details class="devices-part" open>
          <summary>{{ S.sent }} <span v-if="d.sent.length" class="devices-count">{{ d.sent.length }}</span></summary>
          <p v-if="!d.sent.length" class="devices-note" data-testid="devices-sent-none">{{ S.sentNone(d.label) }}</p>
          <ul v-else class="devices-list">
            <li v-for="s in d.sent" :key="s.id" data-testid="devices-sent">
              <button type="button" class="devices-row" :disabled="!exists(s.path)" :title="exists(s.path) ? s.path : `${s.path}: ${S.gone}`" @click="openSent(s.path, $event)">
                <span class="devices-row-name">{{ s.name }}</span>
                <span class="devices-row-sub">
                  <span data-testid="devices-sent-marks">{{ S.marks(s.highlights, s.drawings) }}</span>
                  <span v-if="s.notKept" class="devices-badge" :title="S.notKeptTitle" data-testid="devices-not-kept">{{ S.notKept(s.notKept) }}</span>
                </span>
                <span class="devices-row-sub devices-muted">{{ s.path === '/' ? S.wholeWorkspace : s.path }}<template v-if="!exists(s.path)"> ({{ S.gone }})</template></span>
              </button>
            </li>
          </ul>
        </details>

        <details v-if="d.notebooks" class="devices-part" open>
          <summary>{{ S.notebooks }} <span v-if="d.notebooks.length" class="devices-count">{{ d.notebooks.length }}</span></summary>
          <p v-if="d.notebooks.length && devices" class="devices-note">{{ S.notebooksAbout(d.label) }}</p>
          <p v-if="!d.notebooks.length" class="devices-note" data-testid="devices-notebooks-none">{{ S.notebooksNone(d.label) }}</p>
          <ul v-else class="devices-list">
            <li v-for="n in d.notebooks" :key="n.id" class="devices-notebook" data-testid="devices-notebook">
              <span class="devices-row-name">{{ [...n.folder, n.name].join(' / ') }}</span>
              <button type="button" :disabled="!!bringing" :title="S.bringInTitle" data-testid="devices-bring-in" @click="bringIn(d.id, n.id)">{{ bringing === `${d.id}:${n.id}:take` ? S.bringing : S.bringIn }}</button>
              <button v-if="n.linked" type="button" class="devices-linked" :title="S.linkedTitle(n.linked)" data-testid="devices-linked" @click="ctx.open(n.linked)">{{ S.linked }}</button>
              <button v-else-if="devices" type="button" :disabled="!!bringing" :title="S.linkTitle(d.label)" data-testid="devices-link" @click="bringIn(d.id, n.id, true)">{{ bringing === `${d.id}:${n.id}:link` ? S.linking : S.link }}</button>
            </li>
          </ul>
          <p v-if="brought?.device === d.id" class="devices-note" data-testid="devices-brought">
            {{ S.broughtIn(brought.path) }}
            <button type="button" class="devices-link" data-testid="devices-open-brought" @click="ctx.open(brought.path)">{{ S.open }}</button>
          </p>
          <p v-if="bringFailed" class="devices-note warn" role="alert">{{ bringFailed }}</p>
        </details>

        <details v-if="d.browse" class="devices-part devices-library" open>
          <summary>{{ S.library }}</summary>
          <p class="devices-note">{{ S.libraryAbout }}</p>
          <p v-if="libraryFailed.get(d.id)" class="devices-note warn" role="alert">{{ libraryFailed.get(d.id) }}</p>
          <p v-else-if="!libraries.get(d.id)" class="devices-note">{{ S.loading }}</p>
          <template v-else>
            <input v-model="filter" type="search" class="devices-filter" :placeholder="S.filter" :aria-label="S.filter" spellcheck="false" data-testid="devices-filter">
            <ul class="devices-tree" role="tree" :aria-label="`${d.label}: ${S.library}`" data-testid="devices-library">
              <li v-for="r in rowsOf(d.id)" :key="r.e.id" role="treeitem" :aria-expanded="r.more ? expanded.has(`${d.id}:${r.e.id}`) : undefined" :data-testid="`devices-entry:${r.e.name}`">
                <button v-if="r.e.folder" type="button" class="devices-tree-row" :style="{ paddingLeft: `${4 + r.depth * 12}px` }" :disabled="!r.more" @click="toggle(d.id, r.e.id)">
                  <span class="devices-caret" :class="{ open: expanded.has(`${d.id}:${r.e.id}`), none: !r.more }" aria-hidden="true">›</span>
                  <span class="devices-row-name">{{ r.e.name }}</span>
                  <span v-if="r.e.id === libraries.get(d.id)?.own" class="devices-muted devices-own">{{ S.own }}</span>
                </button>
                <button v-else type="button" class="devices-tree-row devices-doc" :style="{ paddingLeft: `${16 + r.depth * 12}px` }" :title="r.path ? `${r.path} / ${r.e.name}` : r.e.name" @click="openDocument(d, r.e, $event)">
                  <span class="devices-row-name">{{ r.e.name }}</span>
                  <span v-if="r.path" class="devices-muted devices-path">{{ r.path }}</span>
                </button>
              </li>
              <li v-if="!rowsOf(d.id).length" class="devices-note">{{ filter.trim() ? S.nothingFound : S.empty }}</li>
            </ul>
          </template>
        </details>
      </section>
      <p v-if="failed" class="devices-note warn" role="alert">{{ failed }}</p>
    </template>
  </div>
</template>

<style>
.devices { flex: 1; min-height: 0; overflow: auto; display: flex; flex-direction: column; font-size: var(--fs-13); padding-bottom: var(--sp-12); }
.devices-note { margin: 0; padding: var(--sp-4) var(--sp-12); color: var(--muted); font-size: var(--fs-12); }
.devices-note.warn { color: var(--warn, #b45309); }
.devices-muted { color: var(--muted); font-size: var(--fs-12); }
.devices-device { border-bottom: 1px solid var(--border); padding-bottom: var(--sp-6); }
.devices-head { display: flex; align-items: center; gap: var(--sp-8); padding: var(--sp-8) var(--sp-10) var(--sp-4) var(--sp-12); }
.devices-name { flex: 1; min-width: 0; display: grid; }
.devices-name .devices-muted { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.devices-refresh { border: 0; background: none; padding: var(--sp-2) var(--sp-6); border-radius: var(--r-5); font-size: var(--fs-14); color: var(--muted); cursor: pointer; }
.devices-refresh:hover { background: var(--selected); color: var(--text); }
.devices-part { padding: var(--sp-2) 0; }
.devices-part > summary { cursor: pointer; padding: var(--sp-4) var(--sp-12); font-size: var(--fs-12); font-weight: 600; list-style-position: inside; }
.devices-count { color: var(--muted); font-weight: 400; font-variant-numeric: tabular-nums; }
.devices-list, .devices-tree { list-style: none; margin: 0; padding: 0 var(--sp-6); }
.devices-row { display: grid; width: 100%; text-align: left; border: 0; background: none; padding: var(--sp-3) var(--sp-6); border-radius: var(--r-5); gap: var(--sp-1); }
.devices-row:hover:not(:disabled), .devices-row:focus-visible { background: var(--selected); }
.devices-row:disabled { opacity: 0.7; cursor: default; }
.devices-row-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.devices-row-sub { display: flex; gap: var(--sp-6); align-items: baseline; font-size: var(--fs-12); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.devices-badge { color: var(--accent); font-weight: 600; }
.devices-notebook { display: flex; align-items: center; gap: var(--sp-6); padding: var(--sp-2) var(--sp-6); }
.devices-notebook .devices-row-name { flex: 1; min-width: 0; }
.devices-linked { color: var(--accent); }
.devices-notebook button { font-size: var(--fs-12); flex: none; }
.devices-link { border: 0; background: none; padding: 0; margin-left: 4px; color: var(--accent); font: inherit; cursor: pointer; }
.devices-link.inline { margin: 0; text-decoration: underline; text-underline-offset: 2px; }
.devices-filter { margin: 4px 12px; width: calc(100% - 24px); font-size: var(--fs-12); }
.devices-tree-row { display: flex; align-items: baseline; gap: var(--sp-4); width: 100%; text-align: left; border: 0; background: none; padding: var(--sp-2) var(--sp-6); border-radius: var(--r-5); font-size: var(--fs-12); min-width: 0; }
.devices-tree-row:hover:not(:disabled), .devices-tree-row:focus-visible { background: var(--selected); }
.devices-tree-row:disabled { color: inherit; cursor: default; }
.devices-doc { display: grid; gap: 0; }
.devices-path { font-size: var(--fs-11); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.devices-own { margin-left: auto; font-size: var(--fs-11); white-space: nowrap; }
.devices-caret { display: inline-block; width: 10px; flex: none; color: var(--muted); transition: transform 0.1s; }
.devices-caret.open { transform: rotate(90deg); }
.devices-caret.none { visibility: hidden; }
</style>
