<script setup lang="ts">
// The Devices view (0181), a navigation view: each device paired here, and its
// whole library as a tree of its folders, the filter by name first (0233), a
// document opened in a tab of its own (read from the device then, never put in
// the workspace). Looked at again when the device syncs, when a pairing
// changes, and when asked. While the person allows changing the device from
// Kuraa (0390), a folder can be made at its top or in any folder, and a folder or
// a document renamed, moved to another folder (1134) or to its trash, asked first, never deleted for good, and put back from there; and PDFs
// and EPUBs of the computer dropped on a folder, or on the device's name for its
// top, are added there (0720). The person's (0429): the filter, the folders open and how far down are kept for
// them, whichever workspace is open, and the view drawn again on a switch starts
// as it was (viewMemory.ts) while it looks again.
import { computed, h, nextTick, onBeforeUnmount, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { openIn, type PageContext } from '@kuraa-writer/page-kit';
import { S } from './strings.js';
import type { DeviceLibraryEntry, DeviceOverview, DeviceService, PdfLinkService } from './contract.js';
import { DEVICE_SERVICE, PDF_LINKS_SERVICE } from './contract.js';
import { MOST_FILE_BYTES, PAIRED } from './routes.js';
import { keepView, keptView, lastShown, type ListedLibrary } from './viewMemory.js';

const props = defineProps<{ ctx: PageContext }>();

/** The core's devices; absent in a core from before them. */
const devices: DeviceService | undefined = props.ctx.service(DEVICE_SERVICE) ?? undefined;

const was = keptView();
const overview = shallowRef<DeviceOverview[] | null>(lastShown.overview);
const failed = ref<string | null>(null);
const looking = ref(false);
const paired = computed(() => (overview.value ?? []).filter((d) => d.account));
const unpaired = computed(() => (overview.value ?? []).filter((d) => !d.account));

/** The person's PDF links (0251), to say that something moved to the trash is linked. */
const pdfLinks: PdfLinkService | undefined = props.ctx.service(PDF_LINKS_SERVICE) ?? undefined;

/** Each device's library, as last listed, and what could not be. */
type Library = ListedLibrary;
const libraries = shallowRef(new Map<string, Library>(lastShown.libraries));
/** Devices that could be changed from here, were the person's switch on (0390): to say where it is. */
const changesOff = ref(new Set<string>(lastShown.changesOff));
/** A folder being made or something being moved to the trash, by device: its controls wait meanwhile. */
const busy = ref(new Set<string>());
const libraryFailed = ref(new Map<string, string>());
const filter = ref(was.filter ?? '');
/** The folders open, by device and folder. */
const expanded = ref(new Set<string>(was.expanded ?? []));
/** Devices whose library was listed once, for you (Kuraa's folder opened that first time only). */
const listedOnce = new Set<string>(was.listed ?? []);
watch(filter, (f) => keepView({ filter: f }));
watch(expanded, (open) => keepView({ expanded: [...open] }));

// How far down the view is (0429): kept as it scrolls and as it is taken down; gone back to once what was shown is there
// again (drawn as it was, or each paired device's library listed).
const root = useTemplateRef<HTMLElement>('root');
let restoring: number | null = was.scroll ? was.scroll : null;
let scrolled: ReturnType<typeof setTimeout> | null = null;
function keepScroll() {
  if (restoring !== null || !root.value) return;
  keepView({ scroll: root.value.scrollTop });
}
function onScroll() {
  if (scrolled) clearTimeout(scrolled);
  scrolled = setTimeout(keepScroll, 200);
}
async function restoreScroll() {
  const to = restoring;
  if (to === null) return;
  restoring = null;
  await nextTick();
  if (root.value) root.value.scrollTop = to;
}
if (lastShown.overview && (lastShown.overview.filter((d) => d.account && d.browse).every((d) => lastShown.libraries.has(d.id)))) void restoreScroll();

async function look(fresh = false) {
  if (!devices?.overview) return;
  looking.value = true;
  try {
    overview.value = lastShown.overview = await devices.overview(fresh);
    failed.value = null;
    const listing = overview.value.filter((d) => d.account && d.browse).map((d) => loadLibrary(d.id));
    void Promise.all(listing).then(restoreScroll);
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
    lastShown.libraries = libraries.value;
    if (libraryFailed.value.has(device)) {
      const next = new Map(libraryFailed.value);
      next.delete(device);
      libraryFailed.value = next;
    }
    // Kuraa's folder open to begin with (the first time it is listed here).
    if (l.own && !listedOnce.has(device)) expanded.value = new Set(expanded.value).add(`${device}:${l.own}`);
    if (!listedOnce.has(device)) {
      listedOnce.add(device);
      keepView({ listed: [...listedOnce] });
    }
    // Not changeable from here: said where to switch it on, where the device could be (its switch is off).
    const off = !l.changes && (await props.ctx.route(PAIRED).then(
      (r) => r.devices.some((d) => d.id === device && d.writes === false),
      () => false,
    ));
    const next = new Set(changesOff.value);
    if (off) next.add(device);
    else next.delete(device);
    changesOff.value = next;
    lastShown.changesOff = next;
  } catch (e) {
    libraryFailed.value = new Map(libraryFailed.value).set(device, e instanceof Error ? e.message : String(e));
  }
}

void look();
const stops = [devices?.onMarks(() => void look()), devices?.onChange(() => void look())];
onBeforeUnmount(() => {
  keepScroll();
  if (scrolled) clearTimeout(scrolled);
  for (const s of stops) s?.();
});

/** A tree of a library: its rows, those in open folders shown; filtered, every document whose name matches, by its folders. */
/**
 * What is wrong with a device, each said once (0678): a cloud pausing Kuraa refuses every request alike, and the same
 * line for each of them, or the library's again below, says nothing more.
 */
function problemsOf(d: { problems: string[] }): string[] {
  return [...new Set(d.problems)];
}
/** Why its library could not be read, where the device's lines above do not already say it. */
function libraryProblem(d: { id: string; problems: string[] }): string | null {
  const why = libraryFailed.value.get(d.id);
  return why && !d.problems.includes(why) ? why : null;
}

function rowsOf(device: string):{ e: DeviceLibraryEntry; depth: number; more: boolean; path?: string }[] {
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
  props.ctx.window.showPage('document', { device: d.id, label: d.label, id: e.id, name: e.name }, { in: ev ? openIn(ev) : 'here' });
}

function setBusy(device: string, on: boolean) {
  const next = new Set(busy.value);
  if (on) next.add(device);
  else next.delete(device);
  busy.value = next;
}

/** Where the device's folder is linked whole in this workspace (0465), by its id (`''` the whole library); null where it is not. */
function linkedAt(device: string, folder: string): string | null {
  return libraries.value.get(device)?.folders?.find((f) => f.id === folder)?.path ?? null;
}

/** A device's folder linked whole to a folder of this workspace (0465), its name there asked for: `e`, or the whole library. */
async function linkFolder(d: DeviceOverview, e: DeviceLibraryEntry | null) {
  if (!devices?.linkFolder || busy.value.has(d.id)) return;
  const path = (await props.ctx.window.ask(S.linkFolderAsk(S.linkFolderWhat(e?.name ?? null, d.label), d.label), e ? e.name : S.linkAllName(d.label), S.linkFolderOk))?.trim();
  if (!path) return;
  setBusy(d.id, true);
  try {
    const made = await devices.linkFolder(d.id, e?.id ?? '', path);
    props.ctx.notify(S.linkedFolder(made.path));
    await loadLibrary(d.id);
  } catch (err) {
    props.ctx.notify(err instanceof Error ? err.message : String(err), 'warn');
  } finally {
    setBusy(d.id, false);
  }
}

/** A folder link undone (0465), asked first: its documents copies from then. */
async function unlinkFolder(d: DeviceOverview, path: string) {
  if (!devices?.unlinkFolder || busy.value.has(d.id)) return;
  if (!(await props.ctx.window.confirm(S.unlinkFolderAsk(path), S.unlinkFolder, true))) return;
  setBusy(d.id, true);
  try {
    await devices.unlinkFolder(path);
    await loadLibrary(d.id);
  } catch (err) {
    props.ctx.notify(err instanceof Error ? err.message : String(err), 'warn');
  } finally {
    setBusy(d.id, false);
  }
}

/** A folder made on the device (0390), its name asked for: at its top, or in `parent`. */
async function newFolder(d: DeviceOverview, parent: DeviceLibraryEntry | null) {
  if (!devices || busy.value.has(d.id)) return;
  const name = (await props.ctx.window.ask(S.newFolderAsk(parent ? parent.name : S.top(d.label)), '', S.newFolderOk))?.trim();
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
  if (!(await props.ctx.window.confirm(message, S.trashOk, true))) return;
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

/** Something changed on the device (1134), its library then listed again. */
async function change(device: string, how: (s: DeviceService) => Promise<unknown>) {
  if (!devices || busy.value.has(device)) return;
  setBusy(device, true);
  try {
    await how(devices);
    await loadLibrary(device);
  } catch (err) {
    props.ctx.notify(err instanceof Error ? err.message : String(err), 'warn');
  } finally {
    setBusy(device, false);
  }
}

/** Renamed on the device, or moved to another of its folders (1134): from a row's menu. */
function more(d: DeviceOverview, e: DeviceLibraryEntry, ev: MouseEvent) {
  const at = ev.currentTarget as HTMLElement;
  void props.ctx.window.menu(at, [
    { label: S.rename, testid: 'devices-rename', run: () => void rename(d, e) },
    { label: S.moveTo, testid: 'devices-move', run: () => void moveTo(d, e, at) },
  ]);
}

async function rename(d: DeviceOverview, e: DeviceLibraryEntry) {
  const name = (await props.ctx.window.ask(S.renameAsk(e.name), e.name, S.renameOk))?.trim();
  if (name && name !== e.name) await change(d.id, (s) => s.rename(d.id, e.id, name));
}

/** The folder chosen among the device's, each by its path, all but itself and those in it; its own checked. */
async function moveTo(d: DeviceOverview, e: DeviceLibraryEntry, at: HTMLElement) {
  const folders = (libraries.value.get(d.id)?.entries ?? []).filter((x) => x.folder);
  const byId = new Map(folders.map((f) => [f.id, f]));
  /** The folder and those it is in, from the top. */
  const line = (f: DeviceLibraryEntry) => {
    const up: DeviceLibraryEntry[] = [];
    for (let x: DeviceLibraryEntry | undefined = f, n = 0; x && n < 64; x = byId.get(x.parent), n++) up.unshift(x);
    return up;
  };
  const places = folders.map(line).filter((up) => !up.some((x) => x.id === e.id))
    .map((up) => ({ value: up.at(-1)!.id, label: up.map((x) => x.name).join(' / ') }))
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
  const chosen = await props.ctx.window.choose(
    [{ value: '', label: S.top(d.label) }, ...places].map((p) => ({ ...p, checked: p.value === e.parent, disabled: p.value === e.parent })),
    { at },
  );
  if (chosen !== null) await change(d.id, (s) => s.move(d.id, [e.id], chosen));
}

/** What is in the device's trash, where it can be put back from here (1134); none while the names are filtered. */
const inTrash = (device: string) => (filter.value.trim() ? [] : [...(libraries.value.get(device)?.trashed ?? [])].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })));

// Files of the computer dropped on a folder, or on the device's name for its top (0720), or chosen for it by its Add
// files button: PDFs and EPUBs added there,
// one after another, while changing the device from here is on. What it would not take is said, never sent.

/** Where files dragged over would go, by device and folder (`''` its top), shown there. */
const dropAt = ref<string | null>(null);
/** What is being added, by device. */
const adding = ref(new Map<string, string>());
/** Whether a drag carries files of the computer. */
const carriesFiles = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
/** A PDF or an EPUB, by its name or type (the host tells it by its bytes). */
const takes = (f: File) => /\.(pdf|epub)$/i.test(f.name) || f.type === 'application/pdf' || f.type === 'application/epub+zip';

function dragOver(d: DeviceOverview, folder: string, e: DragEvent) {
  if (!carriesFiles(e) || !libraries.value.get(d.id)) return;
  e.preventDefault();
  e.dataTransfer!.dropEffect = busy.value.has(d.id) ? 'none' : 'copy';
  dropAt.value = `${d.id}:${folder}`;
}
function dragLeave(e: DragEvent) {
  const to = e.relatedTarget;
  if (to instanceof Node && (e.currentTarget as Node).contains(to)) return;
  dropAt.value = null;
}

function dropFiles(d: DeviceOverview, folder: DeviceLibraryEntry | null, e: DragEvent) {
  if (!carriesFiles(e)) return;
  e.preventDefault();
  dropAt.value = null;
  void addFiles(d, folder, [...(e.dataTransfer?.files ?? [])]);
}

/** A page with a ＋, drawn as the trash is. */
const AddFilesIcon = () => h('svg', { viewBox: '0 0 16 16', width: 13, height: 13, 'aria-hidden': 'true' }, [h('path', { d: 'M9 2H4v12h8V5zM9 2v3h3M8 7.5v4M6 9.5h4', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })]);

/** Files chosen for a folder of a device, or its top, where they are not dragged (a phone). */
const chooser = useTemplateRef<HTMLInputElement>('chooser');
let choosingFor: { d: DeviceOverview; folder: DeviceLibraryEntry | null } | null = null;
function chooseFiles(d: DeviceOverview, folder: DeviceLibraryEntry | null) {
  choosingFor = { d, folder };
  chooser.value?.click();
}
function filesChosen() {
  const files = [...(chooser.value?.files ?? [])];
  // The same file chosen again is a change again.
  if (chooser.value) chooser.value.value = '';
  if (choosingFor) void addFiles(choosingFor.d, choosingFor.folder, files);
}

async function addFiles(d: DeviceOverview, folder: DeviceLibraryEntry | null, files: File[]) {
  const l = libraries.value.get(d.id);
  if (!devices?.addFile || !l || !files.length || busy.value.has(d.id)) return;
  if (!l.adds) {
    props.ctx.notify(l.changes ? S.addsNot(d.label) : S.changesOff(d.label), 'warn');
    return;
  }
  // What would not be taken, and what failed, said in one notice with what was added (one is shown at a time).
  const problems: string[] = [];
  const notTaken = files.filter((f) => !takes(f)).map((f) => f.name);
  const tooLarge = files.filter((f) => takes(f) && f.size > MOST_FILE_BYTES).map((f) => f.name);
  if (notTaken.length) problems.push(S.notTaken(notTaken, d.label));
  if (tooLarge.length) problems.push(S.tooLarge(tooLarge, `${MOST_FILE_BYTES / 1024 / 1024} MB`));
  const sending = files.filter((f) => takes(f) && f.size <= MOST_FILE_BYTES);
  const where = folder ? folder.name : S.top(d.label);
  setBusy(d.id, true);
  let added = 0;
  try {
    for (const [i, f] of sending.entries()) {
      adding.value = new Map(adding.value).set(d.id, S.adding(f.name, i + 1, sending.length));
      try {
        await devices.addFile(d.id, folder?.id ?? '', f.name, f);
        added++;
      } catch (err) {
        problems.push(err instanceof Error ? err.message : String(err));
      }
    }
    if (added || problems.length) props.ctx.notify([...(added ? [S.added(added, where)] : []), ...problems].join(' '), problems.length ? 'warn' : 'info');
    if (added) {
      if (folder) expanded.value = new Set(expanded.value).add(`${d.id}:${folder.id}`);
      await loadLibrary(d.id);
    }
  } finally {
    const next = new Map(adding.value);
    next.delete(d.id);
    adding.value = next;
    setBusy(d.id, false);
  }
}

function goPair() {
  // Devices' own panel (0427 §4): each device there, with a link to its provider's row, where it is paired.
  props.ctx.window.openSettings({ section: 'components', kind: 'features', id: 'devices' });
}
const pairNote = computed(() => {
  const text = S.notPaired(unpaired.value.map((d) => d.label).join(' or '));
  const i = text.indexOf(S.settingsPlace);
  return i < 0 ? { text } : { text, before: text.slice(0, i), after: text.slice(i + S.settingsPlace.length) };
});
</script>

<template>
  <div ref="root" class="devices-view" data-testid="devices-view" @scroll.passive="onScroll">
    <input ref="chooser" type="file" multiple accept=".pdf,.epub,application/pdf,application/epub+zip" hidden data-testid="devices-files" @change="filesChosen">
    <p v-if="!devices?.overview" class="devices-note">{{ S.none }}</p>
    <p v-else-if="failed && !overview" class="devices-note warn" role="alert" data-testid="devices-failed">{{ failed }}</p>
    <p v-else-if="!overview" class="devices-note">{{ S.loading }}</p>
    <p v-else-if="!overview.length" class="devices-note">{{ S.none }}</p>
    <template v-else>
      <!-- None paired: where to pair one, a link to there (0183). -->
      <p v-if="!paired.length" class="devices-note" data-testid="devices-not-paired">
        <template v-if="pairNote.before !== undefined">{{ pairNote.before }}<button type="button" class="devices-link devices-inline" :title="S.settingsPlaceTitle" data-testid="devices-open-settings" @click="goPair">{{ S.settingsPlace }}</button>{{ pairNote.after }}</template>
        <template v-else>{{ pairNote.text }}</template>
      </p>
      <section v-for="d in paired" :key="d.id" class="devices-device" :data-testid="`device:${d.id}`">
        <div class="devices-head" :class="{ 'devices-drop': dropAt === `${d.id}:` }" :title="libraries.get(d.id)?.adds ? S.dropTitle(S.top(d.label)) : undefined" data-testid="devices-head" @dragover="dragOver(d, '', $event)" @dragleave="dragLeave" @drop="dropFiles(d, null, $event)">
          <div class="devices-name">
            <strong>{{ d.label }}</strong>
            <span class="devices-muted" data-testid="devices-account">{{ S.account(d.account!) }}</span>
          </div>
          <button v-if="libraries.get(d.id) && !linkedAt(d.id, '')" type="button" class="devices-refresh" :disabled="busy.has(d.id)" :title="S.linkAllTitle(d.label)" :aria-label="S.linkAllTitle(d.label)" data-testid="devices-link-all" @click="linkFolder(d, null)">↔</button>
          <button v-if="libraries.get(d.id)?.adds" type="button" class="devices-refresh" :disabled="busy.has(d.id)" :title="S.addFilesTo(S.top(d.label))" :aria-label="S.addFilesTo(S.top(d.label))" data-testid="devices-add-files" @click="chooseFiles(d, null)"><AddFilesIcon /></button>
          <button v-if="libraries.get(d.id)?.changes" type="button" class="devices-refresh" :disabled="busy.has(d.id)" :title="S.newFolderTitle(d.label)" :aria-label="S.newFolderTitle(d.label)" data-testid="devices-new-folder" @click="newFolder(d, null)">＋</button>
          <button type="button" class="devices-refresh" :disabled="looking" :title="S.refresh" :aria-label="S.refresh" data-testid="devices-refresh" @click="look(true)">{{ looking ? '…' : '↻' }}</button>
        </div>
        <p v-for="p in problemsOf(d)" :key="p" class="devices-note warn" role="alert">{{ p }}</p>
        <p v-if="adding.get(d.id)" class="devices-note" role="status" data-testid="devices-adding">{{ adding.get(d.id) }}</p>
        <!-- The whole library linked (0465): where, and Unlink. -->
        <p v-if="linkedAt(d.id, '')" class="devices-note" data-testid="devices-linked-all">
          <span :title="S.linkedAtTitle(linkedAt(d.id, '')!, d.label)">{{ S.linkedAt(linkedAt(d.id, '')!) }}</span>
          <button type="button" class="devices-link devices-inline" :disabled="busy.has(d.id)" :title="S.unlinkFolderTitle(linkedAt(d.id, '')!)" data-testid="devices-unlink-all" @click="unlinkFolder(d, linkedAt(d.id, '')!)">{{ S.unlinkFolder }}</button>
        </p>

        <div v-if="d.browse" class="devices-library">
          <input v-model="filter" type="search" class="devices-filter" :placeholder="S.filter" :aria-label="S.filter" spellcheck="false" data-testid="devices-filter">
          <p v-if="libraryProblem(d)" class="devices-note warn" role="alert">{{ libraryProblem(d) }}</p>
          <p v-else-if="libraryFailed.get(d.id)" class="devices-note warn" role="status">{{ S.libraryNotRead }}</p>
          <p v-else-if="!libraries.get(d.id)" class="devices-note">{{ S.loading }}</p>
          <template v-else>
            <ul class="devices-tree" role="tree" :aria-label="`${d.label}: ${S.library}`" data-testid="devices-library">
              <li
                v-for="r in rowsOf(d.id)" :key="r.e.id" role="treeitem" class="devices-tree-item" :class="{ 'devices-drop': r.e.folder && dropAt === `${d.id}:${r.e.id}` }"
                :aria-expanded="r.more ? expanded.has(`${d.id}:${r.e.id}`) : undefined" :data-testid="`devices-entry:${r.e.name}`"
                :title="r.e.folder && libraries.get(d.id)?.adds ? S.dropTitle(r.e.name) : undefined"
                @dragover="r.e.folder && dragOver(d, r.e.id, $event)" @dragleave="r.e.folder && dragLeave($event)" @drop="r.e.folder && dropFiles(d, r.e, $event)"
              >
                <button v-if="r.e.folder" type="button" class="devices-tree-row" :style="{ paddingLeft: `${4 + r.depth * 12}px` }" :disabled="!r.more" @click="toggle(d.id, r.e.id)">
                  <span class="devices-caret" :class="{ 'devices-open': expanded.has(`${d.id}:${r.e.id}`), 'devices-none': !r.more }" aria-hidden="true">›</span>
                  <span class="devices-row-name">{{ r.e.name }}</span>
                  <span v-if="linkedAt(d.id, r.e.id)" class="devices-muted devices-own" :title="S.linkedAtTitle(linkedAt(d.id, r.e.id)!, d.label)" data-testid="devices-linked-at">{{ S.linkedAt(linkedAt(d.id, r.e.id)!) }}</span>
                  <span v-else-if="r.e.id === libraries.get(d.id)?.own" class="devices-muted devices-own">{{ S.own }}</span>
                </button>
                <button v-else type="button" class="devices-tree-row devices-doc" :style="{ paddingLeft: `${16 + r.depth * 12}px` }" :title="r.path ? `${r.path} / ${r.e.name}` : r.e.name" @click="openDocument(d, r.e, $event)">
                  <span class="devices-row-name">{{ r.e.name }}</span>
                  <span v-if="r.path" class="devices-muted devices-path">{{ r.path }}</span>
                </button>
                <!-- A folder made in it, or it moved to the trash (0390): while changing the device from here is on. A folder
                     linked whole, or its link undone (0465): always. -->
                <span v-if="libraries.get(d.id)?.changes || (r.e.folder && !linkedAt(d.id, ''))" class="devices-row-actions">
                  <button v-if="r.e.folder && !linkedAt(d.id, '') && !linkedAt(d.id, r.e.id)" type="button" class="devices-row-action" :disabled="busy.has(d.id)" :title="S.linkFolderTitle(r.e.name)" :aria-label="S.linkFolderTitle(r.e.name)" data-testid="devices-link-folder" @click="linkFolder(d, r.e)">↔</button>
                  <button v-if="r.e.folder && linkedAt(d.id, r.e.id)" type="button" class="devices-row-action" :disabled="busy.has(d.id)" :title="S.unlinkFolderTitle(linkedAt(d.id, r.e.id)!)" :aria-label="S.unlinkFolderTitle(linkedAt(d.id, r.e.id)!)" data-testid="devices-unlink-folder" @click="unlinkFolder(d, linkedAt(d.id, r.e.id)!)">{{ S.unlinkFolder }}</button>
                  <button v-if="r.e.folder && libraries.get(d.id)?.adds" type="button" class="devices-row-action" :disabled="busy.has(d.id)" :title="S.addFilesTo(r.e.name)" :aria-label="S.addFilesTo(r.e.name)" data-testid="devices-add-files-in" @click="chooseFiles(d, r.e)"><AddFilesIcon /></button>
                  <button v-if="r.e.folder && libraries.get(d.id)?.changes" type="button" class="devices-row-action" :disabled="busy.has(d.id)" :title="S.newFolderIn(r.e.name)" :aria-label="S.newFolderIn(r.e.name)" data-testid="devices-new-folder-in" @click="newFolder(d, r.e)">＋</button>
                  <button v-if="libraries.get(d.id)?.moves" type="button" class="devices-row-action" aria-haspopup="menu" :disabled="busy.has(d.id)" :title="S.more(r.e.name)" :aria-label="S.more(r.e.name)" data-testid="devices-more" @click="more(d, r.e, $event)">⋯</button>
                  <button v-if="libraries.get(d.id)?.changes" type="button" class="devices-row-action" :disabled="busy.has(d.id)" :title="S.trashTitle(d.label)" :aria-label="`${S.trash}: ${r.e.name}`" data-testid="devices-trash" @click="toTrash(d, r.e)">
                    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 8.5h5.6l.7-8.5M6.8 7v4M9.2 7v4" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
                  </button>
                </span>
              </li>
              <li v-if="!rowsOf(d.id).length" class="devices-note">{{ filter.trim() ? S.nothingFound : S.empty }}</li>
              <!-- The device's trash, last (1134): what was put in it, each put back from here. -->
              <template v-if="inTrash(d.id).length">
                <li role="treeitem" class="devices-tree-item" :aria-expanded="expanded.has(`${d.id}:trash`)" data-testid="devices-trashed">
                  <button type="button" class="devices-tree-row" :style="{ paddingLeft: '4px' }" @click="toggle(d.id, 'trash')">
                    <span class="devices-caret" :class="{ 'devices-open': expanded.has(`${d.id}:trash`) }" aria-hidden="true">›</span>
                    <span class="devices-row-name devices-muted">{{ S.trashed }}</span>
                  </button>
                </li>
                <template v-if="expanded.has(`${d.id}:trash`)">
                  <li v-for="e in inTrash(d.id)" :key="e.id" role="treeitem" class="devices-tree-item" :data-testid="`devices-trashed:${e.name}`">
                    <span class="devices-tree-row" :style="{ paddingLeft: '28px' }"><span class="devices-row-name devices-muted">{{ e.name }}</span></span>
                    <span class="devices-row-actions">
                      <button type="button" class="devices-row-action" :disabled="busy.has(d.id)" :title="S.restoreTitle(d.label)" data-testid="devices-restore" @click="change(d.id, (s) => s.restore(d.id, [e.id]))">{{ S.restore }}</button>
                    </span>
                  </li>
                </template>
              </template>
            </ul>
            <p v-if="changesOff.has(d.id)" class="devices-note" data-testid="devices-changes-off">{{ S.changesOff(d.label) }}</p>
          </template>
        </div>
      </section>
      <p v-if="failed" class="devices-note warn" role="alert">{{ failed }}</p>
    </template>
  </div>
</template>
