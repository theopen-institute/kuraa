<script setup lang="ts">
// The Devices view (0181), a navigation view: each device paired here, and its
// whole library as a tree of its folders, the filter by name first (0233), a
// document opened in a tab of its own (read from the device then, never put in
// the workspace). Looked at again when the device syncs, when a pairing
// changes, and when asked. While the person allows changing the device from
// Kuraa (0390), a folder can be made at its top or in any folder, and a folder or
// a document moved to its trash, asked first, never deleted for good.
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import { openIn, type NavigationContext } from '@kuraa/feature-kit/client';
import { S } from './strings.js';
import type { DeviceLibraryEntry, DeviceOverview, DeviceService, PdfLinkService } from './contract.js';
import { DEVICE_SERVICE, PDF_LINKS_SERVICE } from './contract.js';

const props = defineProps<{ ctx: NavigationContext }>();

/** The core's devices; absent in a core from before them. */
const devices: DeviceService | undefined = props.ctx.service<DeviceService>(DEVICE_SERVICE) ?? undefined;

const overview = shallowRef<DeviceOverview[] | null>(null);
const failed = ref<string | null>(null);
const looking = ref(false);
const paired = computed(() => (overview.value ?? []).filter((d) => d.account));
const unpaired = computed(() => (overview.value ?? []).filter((d) => !d.account));

/** The person's PDF links (0251), to say that something moved to the trash is linked. */
const pdfLinks: PdfLinkService | undefined = props.ctx.service<PdfLinkService>(PDF_LINKS_SERVICE) ?? undefined;

/** Each device's library, as last listed, and what could not be. */
type Library = { entries: DeviceLibraryEntry[]; own: string | null; changes: boolean; linked: string[] };
const libraries = shallowRef(new Map<string, Library>());
/** Devices that could be changed from here, were the person's switch on (0390): to say where it is. */
const changesOff = ref(new Set<string>());
/** A folder being made or something being moved to the trash, by device: its controls wait meanwhile. */
const busy = ref(new Set<string>());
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
    // Not changeable from here: said where to switch it on, where the device could be (its switch is off).
    const off = !l.changes && (await props.ctx.request('GET', 'paired').then(
      (r) => (r as unknown as { devices: { id: string; writes: boolean | null }[] }).devices.some((d) => d.id === device && d.writes === false),
      () => false,
    ));
    const next = new Set(changesOff.value);
    if (off) next.add(device);
    else next.delete(device);
    changesOff.value = next;
  } catch (e) {
    libraryFailed.value = new Map(libraryFailed.value).set(device, e instanceof Error ? e.message : String(e));
  }
}

void look();
const stops = [devices?.onMarks(() => void look()), devices?.onChange(() => void look())];
onBeforeUnmount(() => {
  for (const s of stops) s?.();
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

function setBusy(device: string, on: boolean) {
  const next = new Set(busy.value);
  if (on) next.add(device);
  else next.delete(device);
  busy.value = next;
}

/** A folder made on the device (0390), its name asked for: at its top, or in `parent`. */
async function newFolder(d: DeviceOverview, parent: DeviceLibraryEntry | null) {
  if (!devices || busy.value.has(d.id)) return;
  const name = (await props.ctx.ui.askText(S.newFolderAsk(parent ? parent.name : S.top(d.label)), '', S.newFolderOk))?.trim();
  if (!name) return;
  setBusy(d.id, true);
  try {
    await devices.makeFolder(d.id, parent?.id ?? '', name);
    if (parent) expanded.value = new Set(expanded.value).add(`${d.id}:${parent.id}`);
    await loadLibrary(d.id);
  } catch (e) {
    props.ctx.notify(e instanceof Error ? e.message : String(e), 'warn');
  } finally {
    setBusy(d.id, false);
  }
}

/**
 * A folder or a document moved to the device's trash (0390), asked first: what is in a folder, and what of it is linked
 * here (a notebook to a document, a PDF to a library's), said. Never deleted for good.
 */
async function toTrash(d: DeviceOverview, e: DeviceLibraryEntry) {
  const l = libraries.value.get(d.id);
  if (!devices || !l || busy.value.has(d.id)) return;
  const linked = new Set(l.linked);
  if (pdfLinks) {
    for (const link of await pdfLinks.list().catch(() => [])) if (link.device.id === d.id) linked.add(link.document);
  }
  const inside: DeviceLibraryEntry[] = [];
  if (e.folder) {
    const children = new Map<string, DeviceLibraryEntry[]>();
    for (const x of l.entries) children.set(x.parent, [...(children.get(x.parent) ?? []), x]);
    const walk = (id: string, n = 0) => {
      if (n > 64) return;
      for (const x of children.get(id) ?? []) {
        inside.push(x);
        if (x.folder) walk(x.id, n + 1);
      }
    };
    walk(e.id);
  }
  const docs = inside.filter((x) => !x.folder).length;
  const linkedCount = (e.folder ? inside : [e]).filter((x) => linked.has(x.id)).length;
  const own = e.id === l.own || inside.some((x) => x.id === l.own);
  const message = S.trashAsk(d.label, e.folder ? S.trashFolder(e.name) : S.trashDocument(e.name), S.trashInside(docs, inside.length - docs))
    + (linkedCount ? S.trashLinked(linkedCount, e.folder) : '') + (own ? S.trashOwn : '');
  if (!(await props.ctx.ui.askConfirm(message, S.trashOk, true))) return;
  setBusy(d.id, true);
  try {
    await devices.trash(d.id, [e.id]);
    await loadLibrary(d.id);
  } catch (err) {
    props.ctx.notify(err instanceof Error ? err.message : String(err), 'warn');
  } finally {
    setBusy(d.id, false);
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
          <button v-if="libraries.get(d.id)?.changes" type="button" class="devices-refresh" :disabled="busy.has(d.id)" :title="S.newFolderTitle(d.label)" :aria-label="S.newFolderTitle(d.label)" data-testid="devices-new-folder" @click="newFolder(d, null)">＋</button>
          <button type="button" class="devices-refresh" :disabled="looking" :title="S.refresh" :aria-label="S.refresh" data-testid="devices-refresh" @click="look(true)">{{ looking ? '…' : '↻' }}</button>
        </div>
        <p v-for="p in d.problems" :key="p" class="devices-note warn" role="alert">{{ p }}</p>

        <div v-if="d.browse" class="devices-library">
          <input v-model="filter" type="search" class="devices-filter" :placeholder="S.filter" :aria-label="S.filter" spellcheck="false" data-testid="devices-filter">
          <p v-if="libraryFailed.get(d.id)" class="devices-note warn" role="alert">{{ libraryFailed.get(d.id) }}</p>
          <p v-else-if="!libraries.get(d.id)" class="devices-note">{{ S.loading }}</p>
          <template v-else>
            <ul class="devices-tree" role="tree" :aria-label="`${d.label}: ${S.library}`" data-testid="devices-library">
              <li v-for="r in rowsOf(d.id)" :key="r.e.id" role="treeitem" class="devices-tree-item" :aria-expanded="r.more ? expanded.has(`${d.id}:${r.e.id}`) : undefined" :data-testid="`devices-entry:${r.e.name}`">
                <button v-if="r.e.folder" type="button" class="devices-tree-row" :style="{ paddingLeft: `${4 + r.depth * 12}px` }" :disabled="!r.more" @click="toggle(d.id, r.e.id)">
                  <span class="devices-caret" :class="{ open: expanded.has(`${d.id}:${r.e.id}`), none: !r.more }" aria-hidden="true">›</span>
                  <span class="devices-row-name">{{ r.e.name }}</span>
                  <span v-if="r.e.id === libraries.get(d.id)?.own" class="devices-muted devices-own">{{ S.own }}</span>
                </button>
                <button v-else type="button" class="devices-tree-row devices-doc" :style="{ paddingLeft: `${16 + r.depth * 12}px` }" :title="r.path ? `${r.path} / ${r.e.name}` : r.e.name" @click="openDocument(d, r.e, $event)">
                  <span class="devices-row-name">{{ r.e.name }}</span>
                  <span v-if="r.path" class="devices-muted devices-path">{{ r.path }}</span>
                </button>
                <!-- A folder made in it, or it moved to the trash (0390): while changing the device from here is on. -->
                <span v-if="libraries.get(d.id)?.changes" class="devices-row-actions">
                  <button v-if="r.e.folder" type="button" class="devices-row-action" :disabled="busy.has(d.id)" :title="S.newFolderIn(r.e.name)" :aria-label="S.newFolderIn(r.e.name)" data-testid="devices-new-folder-in" @click="newFolder(d, r.e)">＋</button>
                  <button type="button" class="devices-row-action" :disabled="busy.has(d.id)" :title="S.trashTitle(d.label)" :aria-label="`${S.trash}: ${r.e.name}`" data-testid="devices-trash" @click="toTrash(d, r.e)">
                    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 8.5h5.6l.7-8.5M6.8 7v4M9.2 7v4" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
                  </button>
                </span>
              </li>
              <li v-if="!rowsOf(d.id).length" class="devices-note">{{ filter.trim() ? S.nothingFound : S.empty }}</li>
            </ul>
            <p v-if="changesOff.has(d.id)" class="devices-note" data-testid="devices-changes-off">{{ S.changesOff(d.label) }}</p>
          </template>
        </div>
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
.devices-tree { list-style: none; margin: 0; padding: 0 var(--sp-6); }
.devices-row-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.devices-link { border: 0; background: none; padding: 0; margin-left: 4px; color: var(--accent); font: inherit; cursor: pointer; }
.devices-link.inline { margin: 0; text-decoration: underline; text-underline-offset: 2px; }
.devices-filter { margin: var(--sp-4) var(--sp-12) var(--sp-6); width: calc(100% - 24px); font-size: var(--fs-12); }
.devices-tree-row { display: flex; align-items: baseline; gap: var(--sp-4); width: 100%; text-align: left; border: 0; background: none; padding: var(--sp-2) var(--sp-6); border-radius: var(--r-5); font-size: var(--fs-12); min-width: 0; }
.devices-tree-row:hover:not(:disabled), .devices-tree-row:focus-visible { background: var(--selected); }
.devices-tree-row:disabled { color: inherit; cursor: default; }
.devices-doc { display: grid; gap: 0; }
.devices-path { font-size: var(--fs-11); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.devices-own { margin-left: auto; font-size: var(--fs-11); white-space: nowrap; }
.devices-tree-item { position: relative; display: flex; align-items: center; min-width: 0; }
.devices-tree-item > .devices-tree-row { flex: 1; }
/* Shown on hover or focus where there is a pointer that hovers; always on a touch screen. */
.devices-row-actions { display: none; gap: var(--sp-2); position: absolute; right: var(--sp-2); top: 50%; transform: translateY(-50%); background: var(--selected); border-radius: var(--r-5); }
.devices-tree-item:hover .devices-row-actions, .devices-tree-item:focus-within .devices-row-actions { display: flex; }
@media (hover: none) { .devices-row-actions { display: flex; position: static; transform: none; background: none; } }
.devices-row-action { border: 0; background: none; padding: var(--sp-2) var(--sp-4); border-radius: var(--r-5); color: var(--muted); font-size: var(--fs-12); line-height: 1; cursor: pointer; display: inline-flex; align-items: center; }
.devices-row-action:hover:not(:disabled), .devices-row-action:focus-visible { color: var(--text); background: var(--bg, transparent); }
.devices-caret { display: inline-block; width: 10px; flex: none; color: var(--muted); transition: transform 0.1s; }
.devices-caret.open { transform: rotate(90deg); }
.devices-caret.none { visibility: hidden; }
</style>
