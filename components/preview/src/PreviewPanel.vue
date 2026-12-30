<script setup lang="ts">
// The Export dialog (Preview's): the open document rendered to HTML by the host
// (where code runs), shown in a frame that runs nothing; and Word, PDF and HTML
// files to save. It renders as it opens and when asked again (Render, ⇧⌘R, Export… on the ⋯ menu, 0114): a dialog
// over the page, not a panel kept open while writing (0816). A render that needs a tool this
// computer lacks (LaTeX, for a PDF) offers to download it, and renders again
// once it is there (decision 0045). And sent, as a PDF, to a device the person
// has paired (decision 0181: a reMarkable), rendered first. Whether your name goes in the files as their author is
// chosen here too (0484), one of your settings, kept by the core (0458). A component (0089):
// the rendering and the sending are the host's, asked through the core.
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { zipSync } from 'fflate';
import { KURAA_RENDERS, KURAA_TOOLS, droppedFiles, type DroppedFile, type PageContext, type RenderFormat, type RenderInfo, type RenderState, type SurfaceFrame } from '@kuraa-writer/page-kit';
import { megabytes, outputName, previewDocument, time } from './preview.js';
import { KEYS, S } from './strings.js';
import { exportAsked } from './exporting.js';
import type { DeviceView } from '@kuraa-writer/devices/contract';
import { DEVICE_SERVICE } from '@kuraa-writer/devices/contract';
import { CHOOSE, DEFAULT, REMOVE_YOURS, SAVE_TO_YOURS, STYLE_AS_FILE, STYLE_FROM_FILE, STYLES, UPDATE_STYLE, type StyleView } from './routes.js';
import StyleEditor from './StyleEditor.vue';

const NO_FIELDS: StyleView['fields'] = { mainfont: null, monofont: null, fontsize: null, linestretch: null, papersize: null, margin: null, sides: false, columns: null, pageNumbering: null, toc: null, numbered: null };

const props = defineProps<{ ctx: PageContext; surface: SurfaceFrame }>();
const ctx = props.ctx;
/** The open document, as the surface's frame has it (in the dialog layer, it has one). */
const opened = props.surface.document!;
const tools = ctx.service(KURAA_TOOLS);
const renders = ctx.service(KURAA_RENDERS);

/** The open document as the client follows it: its path, when it was last written to its file, edits not yet at the host. */
const doc = shallowRef(opened.sync());
const stopDocument = opened.onChange(() => {
  const next = opened.sync();
  const was = doc.value;
  if (next?.path !== was?.path || next?.writtenAt !== was?.writtenAt || next?.unsynced !== was?.unsynced) doc.value = next;
});
const path = computed(() => doc.value?.path ?? '');
/** Its file's name, under the dialog's heading. */
const fileName = computed(() => path.value.slice(path.value.lastIndexOf('/') + 1));
const unsynced = computed(() => doc.value?.unsynced ?? 0);

/** A format's name, as the host describes it (0196, step 9: a renderer's own too), else Kuraa's own as named here. */
const label = (f: RenderFormat) => info.value?.described.find((d) => d.id === f)?.label ?? S.formats[f] ?? f;
/** Its output's file extension, as the host describes it. */
const extension = (f: RenderFormat) => info.value?.described.find((d) => d.id === f)?.extension ?? `.${f}`;

const info = shallowRef<RenderInfo | null>(null);
const html = ref<string | null>(null);
const error = shallowRef<unknown>(null);
const explained = computed(() => (error.value ? ctx.explain(error.value) : null));
/** The render whose progress and outcome are shown. */
const shown = shallowRef<RenderState | null>(null);
/** Formats being rendered to be saved once done. */
const toSave = reactive(new Set<RenderFormat>());
/** Your name as the author of the files exported (0458), chosen here (0484): one of your settings, the core's to keep. */
const nameInFiles = ref(renders.nameInFiles.on());
const stopNameInFiles = renders.nameInFiles.onChange(() => (nameInFiles.value = renders.nameInFiles.on()));
function setNameInFiles(on: boolean) {
  nameInFiles.value = on;
  renders.nameInFiles.set(on);
}

/** Whose comments a Word file carries (1118): asked each time the dialog opens, as a book's (0999). */
const comments = ref<'none' | 'everyone' | 'mine'>('none');

let asked = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let toolTimer: ReturnType<typeof setTimeout> | undefined;
const stopTools = tools.onChanged(() => {
  if (fetching.value) void followTool();
});
onBeforeUnmount(() => {
  clearTimeout(timer);
  clearTimeout(toolTimer);
  stopDocument();
  stopTools();
  stopAsk();
  stopNameInFiles();
  stopDevices?.();
  clearTimeout(exportTimer);
});

// ── Devices (0181): those paired here that take a PDF, each a button beside the formats. A core from before them has none.
// The Devices feature's (0298), while it is in use: none, and nothing is sent from here.
const deviceService = ctx.service(DEVICE_SERVICE);
const devices = shallowRef<DeviceView[]>([]);
async function loadDevices() {
  try {
    devices.value = deviceService ? (await deviceService.list()).filter((d) => d.formats.includes('pdf')) : [];
  } catch {
    devices.value = [];
  }
}
void loadDevices();
const stopDevices = deviceService?.onChange(() => void loadDevices()) ?? (() => undefined);
/** The device a PDF being rendered is to be sent to, once done. */
let sendAfter: DeviceView | null = null;
/** What sending says: under way, or where it went. */
const delivery = ref<string | null>(null);

async function sendTo(d: DeviceView) {
  sendAfter = d;
  delivery.value = null;
  await render('pdf');
}

async function deliver(d: DeviceView, p: string) {
  delivery.value = S.sending(d.label);
  try {
    const r = await deviceService!.send(d.id, p);
    delivery.value = S.sent(d.label, r.name, ['Kuraa', ...r.folder].join(' / '));
  } catch (e) {
    delivery.value = null;
    error.value = e;
  }
}

/** A tool being downloaded for a render: which, what it is doing, and the render to make once it is there. */
const fetching = shallowRef<{ tool: string; label: string; progress: string | null; format: RenderFormat; save: boolean } | null>(null);

async function download(needs: NonNullable<RenderState['needs']>, format: RenderFormat) {
  const save = toSave.has(format) || shown.value?.format === format && format !== 'html';
  fetching.value = { tool: needs.tool, label: needs.label, progress: null, format, save };
  error.value = null;
  try {
    await tools.download(needs.tool);
  } catch (e) {
    fetching.value = null;
    error.value = e;
    return;
  }
  await followTool();
}

/** Follow the download; render again once the tool is there. */
async function followTool() {
  clearTimeout(toolTimer);
  const f = fetching.value;
  if (!f) return;
  try {
    const t = (await tools.list()).tools.find((x) => x.id === f.tool);
    if (fetching.value !== f) return;
    if (t?.state === 'ready') {
      fetching.value = null;
      void render(f.format, f.save);
    } else if (!t || (t.state === 'absent' && t.error)) {
      fetching.value = null;
      error.value = new Error(S.downloadFailed(f.label, t?.error ?? ''));
    } else {
      fetching.value = { ...f, progress: t.progress };
      toolTimer = setTimeout(() => void followTool(), 700);
    }
  } catch (e) {
    fetching.value = null;
    error.value = e;
  }
}

const busy = computed(() => !!info.value?.renders.some((r) => r.state === 'rendering'));

async function loadPreview(p: string) {
  try {
    const text = await (await renders.output(p, 'html')).text();
    if (p === path.value) html.value = previewDocument(text);
  } catch {
    if (p === path.value) html.value = null;
  }
}

/** Ask the host how the document's renders stand; follow them while any is under way. */
async function refresh(first = false) {
  const p = path.value;
  const n = asked;
  clearTimeout(timer);
  try {
    const next = await renders.info(p);
    if (n !== asked || p !== path.value) return;
    const before = info.value;
    info.value = next;
    error.value = null;
    for (const r of next.renders) {
      const was = before?.renders.find((x) => x.format === r.format);
      const finished = r.state !== 'rendering' && (first || was?.state === 'rendering' || was?.finishedAt !== r.finishedAt);
      if (r.format === 'html' && r.state === 'done' && (first || finished)) void loadPreview(p);
      if (finished && !first && toSave.has(r.format)) {
        toSave.delete(r.format);
        if (r.state === 'done') void save(r.format);
      }
      if (finished && !first && r.format === 'pdf' && sendAfter) {
        const d = sendAfter;
        sendAfter = null;
        if (r.state === 'done') void deliver(d, p);
      }
      if (shown.value?.format === r.format) shown.value = r;
    }
    if (first && !shown.value) shown.value = next.renders.find((r) => r.format === 'html') ?? null;
    if (next.renders.some((r) => r.state === 'rendering')) timer = setTimeout(() => void refresh(), 700);
  } catch (e) {
    if (n === asked) error.value = e;
  }
}

/** Until what was typed here has reached the host (at most a few seconds): it renders the document as the host has it. */
function synced(ms = 3000): Promise<void> {
  if (!unsynced.value) return Promise.resolve();
  return new Promise((resolve) => {
    const stop = watch(unsynced, (n) => {
      if (n) return;
      stop();
      clearTimeout(t);
      resolve();
    });
    const t = setTimeout(() => {
      stop();
      resolve();
    }, ms);
  });
}

async function render(format: RenderFormat, thenSave = false) {
  if (thenSave) toSave.add(format);
  if (format !== 'html' || thenSave) delivery.value = null;
  try {
    await synced();
    const state = await renders.render(path.value, format, undefined, format === 'docx' && comments.value !== 'none' ? { comments: comments.value } : undefined);
    if (!exportShown(format)) shown.value = state;
    if (state.state === 'failed') toSave.delete(format);
    await refresh();
  } catch (e) {
    error.value = e;
  }
}

/**
 * Whether a render for the page (HTML) is to leave the status to a format being exported: Export…
 * renders the page as it opens, and a PDF chosen a moment later, its progress and an offer of LaTeX,
 * is what was asked for (0114).
 */
function exportShown(format: RenderFormat): boolean {
  const s = shown.value;
  return format === 'html' && !!s && s.format !== 'html' && (toSave.size > 0 || s.state === 'rendering');
}

async function save(format: RenderFormat) {
  try {
    // Saved where the person says (0369).
    await ctx.platform('save')?.save({ name: outputName(path.value, format, extension(format)), data: await renders.output(path.value, format) });
  } catch (e) {
    error.value = e;
  }
}

async function saveMadeFrom(format: RenderFormat) {
  try {
    const name = `${outputName(path.value, format, extension(format)).replace(/\.[^.]*$/, '')}-${format}-made-from.zip`;
    await ctx.platform('save')?.save({ name, data: await renders.madeFrom(path.value, format) });
  } catch (e) {
    error.value = e;
  }
}

/** What the output shown was made from, when it says. */
const madeFrom = computed(() => (shown.value?.state === 'done' && !fetching.value ? shown.value.output?.madeFrom ?? null : null));
const unsaved = computed(() => (madeFrom.value ? madeFrom.value.uncommitted.length + (madeFrom.value.more ?? 0) : 0));

/** What is known of the open document's renders, asked again for each document opened. */
let known: Promise<void> = Promise.resolve();
watch(path, () => {
  asked++;
  fetching.value = null;
  info.value = null;
  html.value = null;
  shown.value = null;
  toSave.clear();
  sendAfter = null;
  delivery.value = null;
  known = refresh(true);
}, { immediate: true });
// Asked for (opened by ⇧⌘R or Export…, as it is drawn, or asked again while open): render now, once what is there is
// known. Asked by Export… (0100, 0114): the formats to export as, marked and the first focused, as well.
const actions = useTemplateRef<HTMLElement>('actions');
const exporting = ref(false);
let exportTimer: ReturnType<typeof setTimeout> | undefined;
function whenAsked() {
  const toExport = exportAsked();
  void known.then(() => render('html'));
  if (!toExport) return;
  void known.then(async () => {
    exporting.value = true;
    await nextTick();
    actions.value?.querySelector<HTMLButtonElement>('[data-export]:not(:disabled)')?.focus();
    clearTimeout(exportTimer);
    exportTimer = setTimeout(() => (exporting.value = false), 2500);
  });
}
whenAsked();
const stopAsk = props.surface.onShown(whenAsked);
// A file being made to be saved, or a tool fetched for it: Escape and a click outside leave the dialog open, so what was
// asked for is not lost on the way (its × still closes it).
watch(() => toSave.size > 0 || !!fetching.value, (on) => props.surface.hold(on), { immediate: true });

// ── Export styles (0471, step 3): the one the document takes, chosen here and written in its header, so its commit says
// how it is rendered; a style edited here, or a new one, saved into the workspace and the page rendered again.
type Styles = { styles: StyleView[]; starters: StyleView[]; brought: (StyleView & { from: string })[]; others: (StyleView & { from: string })[]; yours: (StyleView & { from: string })[]; keepsYours: boolean; default: string | null; named: string | null };
const styles = shallowRef<Styles | null>(null);
/** R Markdown takes no style yet (0471). */
const styled = computed(() => !!path.value && !/\.rmd$/i.test(path.value));
let stylesAsked = 0;
async function loadStyles() {
  const p = path.value;
  const n = ++stylesAsked;
  if (!styled.value) return void (styles.value = null);
  try {
    const r = await ctx.route(STYLES, { query: { path: p } });
    if (n === stylesAsked) styles.value = r;
  } catch (e) {
    if (n === stylesAsked) error.value = e;
  }
}
/** The select's value: '' the workspace's default, `none`, a style's id, or what the header names as it says it. */
const chosen = computed(() => styles.value?.named ?? '');
const named = (id: string | null) => (id ? [...(styles.value?.styles ?? []), ...(styles.value?.starters ?? []), ...(styles.value?.brought ?? []), ...(styles.value?.others ?? []), ...(styles.value?.yours ?? [])].find((s) => s.id === id) ?? null : null);
const defaultStyle = computed(() => named(styles.value?.default ?? null));
/** The workspace's style the document takes, which Edit… changes: the one it names, or the default. */
const current = computed(() => {
  const s = styles.value;
  if (!s) return null;
  const id = s.named === null ? s.default : s.named;
  return s.styles.find((x) => x.id === id) ?? null;
});
const isKnown = (v: string) => v === '' || v === 'none' || !!named(v);
const editing = shallowRef<{ id: string | null; name: string; description: string | null; fields: StyleView['fields'] } | null>(null);
let editKey = 0;

async function choose(style: string) {
  try {
    await ctx.route(CHOOSE, { body: { path: path.value, style: style || null } });
    await loadStyles();
    void render('html');
  } catch (e) {
    error.value = e;
    await loadStyles();
  }
}

async function makeDefault(id: string) {
  try {
    await ctx.route(DEFAULT, { body: { style: id } });
    await loadStyles();
  } catch (e) {
    error.value = e;
  }
}

/** A style imported from another workspace brought up to date from it, and the page rendered again with it. */
async function updateStyle(s: StyleView) {
  try {
    const r = await ctx.route(UPDATE_STYLE, { body: { id: s.id } });
    await loadStyles();
    if (r.changed) void render('html');
  } catch (e) {
    error.value = e;
  }
}

/** A style of the workspace kept as one of yours, offered in every workspace of yours (0471, step 5). */
async function saveToYours(s: StyleView) {
  try {
    await ctx.route(SAVE_TO_YOURS, { body: { id: s.id } });
    await loadStyles();
  } catch (e) {
    error.value = e;
  }
}

/** The style of yours this one came from taken away from yours; this copy stays. */
async function removeFromYours(s: StyleView) {
  try {
    await ctx.route(REMOVE_YOURS, { body: { id: s.id } });
    await loadStyles();
  } catch (e) {
    error.value = e;
  }
}

function editStyle(s: StyleView) {
  editKey++;
  editing.value = { id: s.id, name: s.name, description: s.description, fields: s.fields };
}

function newStyle() {
  const from = current.value;
  editKey++;
  editing.value = { id: null, name: S.newName(from?.name ?? null), description: null, fields: from?.fields ?? { ...NO_FIELDS } };
}

// ── A style as one file (step 4): saved where the person says; one added from a file is the document's from now on.
const styleFileInput = useTemplateRef<HTMLInputElement>('styleFileInput');
async function saveStyleFile(s: StyleView) {
  try {
    const r = await ctx.route(STYLE_AS_FILE, { query: { id: s.id } });
    await ctx.platform('save')?.save({ name: `${s.id}.kuraa-style`, data: await r.blob() });
  } catch (e) {
    error.value = e;
  }
}
async function addStyleFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (file) await addStyle(file.name, new Uint8Array(await file.arrayBuffer()));
}
async function addStyle(name: string, bytes: Uint8Array) {
  try {
    const r = await ctx.route(STYLE_FROM_FILE, { query: { name }, body: bytes });
    await choose(r.id);
  } catch (err) {
    error.value = err;
  }
}

// Dropped on the panel: a style file, or a style's folder (its style.yml and what it brings), zipped here as a style
// file is, the folder's own name its file's. Anything else is the host's to refuse, saying why.
const panelEl = useTemplateRef<HTMLElement>('panelEl');
const dropOver = ref(false);
let stopDrop = () => {};
onMounted(() => {
  stopDrop = ctx.drag.target(panelEl.value!, {
    outside: true,
    accepts: (d) => d.outside && !!styles.value && !editing.value,
    effect: 'copy',
    over: (where) => (dropOver.value = where !== null),
    drop: (d) => void droppedFiles(d.items).then(addDropped),
  });
});
onBeforeUnmount(() => stopDrop());
async function addDropped(found: DroppedFile[]) {
  dropOver.value = false;
  const one = found.length === 1 && !found[0]!.path ? found[0]! : null;
  if (one) return addStyle(one.file.name, new Uint8Array(await one.file.arrayBuffer()));
  const folder = found[0]?.path.split('/')[0];
  if (!folder || found.some((f) => !f.path.startsWith(`${folder}/`))) return void (error.value = new Error(S.dropOne));
  const zip: { [name: string]: Uint8Array } = {};
  for (const f of found) zip[f.path.slice(folder.length + 1)] = new Uint8Array(await f.file.arrayBuffer());
  await addStyle(`${folder}.kuraa-style`, zipSync(zip));
}

/** A style saved: a new one is the document's from now on; the page rendered again where it takes it. */
async function styleSaved(id: string, made: boolean) {
  if (made) return choose(id);
  await loadStyles();
  if (current.value?.id === id) void render('html');
}

watch(path, () => {
  editing.value = null;
  styles.value = null;
  void loadStyles();
}, { immediate: true });
// What another device or panel changed since: asked again each time the panel is shown.
const stopStylesShown = props.surface.onShown(() => void loadStyles());
onBeforeUnmount(() => stopStylesShown());

const status = computed(() => {
  const s = shown.value;
  if (fetching.value) return S.downloading(fetching.value.label, fetching.value.progress);
  if (delivery.value && s?.state !== 'rendering') return delivery.value;
  if (!s) return null;
  if (s.state === 'rendering') return S.rendering(label(s.format), s.progress);
  if (s.state === 'failed') return s.message;
  return S.done(s.message, time(s.finishedAt), s.by);
});
</script>

<template>
  <div ref="panelEl" :class="['preview-panel', { 'preview-drop-over': dropOver }]" data-testid="preview-panel">
    <header class="preview-head">
      <h2>{{ S.title }}</h2>
      <span class="preview-name" :title="path">{{ fileName }}</span>
      <button type="button" class="preview-close" :title="S.close" :aria-label="S.close" data-testid="preview-close" @click="surface.close()">×</button>
    </header>
    <p v-if="info?.unavailable" class="banner warn" data-testid="render-unavailable">{{ info.unavailable }}</p>
    <div v-if="explained" class="banner warn" role="alert" data-testid="error">
      <span>{{ explained.text }}</span>
      <details v-if="explained.details" class="error-details">
        <summary>{{ S.details }}</summary>
        <pre>{{ explained.details }}</pre>
      </details>
    </div>
    <div v-if="info && info.formats.length" ref="actions" :class="['preview-actions', { 'preview-exporting': exporting }]">
      <button type="button" class="primary" :disabled="!!info.unavailable" :title="info.unavailable ?? S.renderTitle(ctx.keyLabel(KEYS.open))" data-testid="render-button" @click="render('html')">{{ S.render }}</button>
      <span class="muted">{{ S.saveAs }}</span>
      <button
        v-for="f in info.formats"
        :key="f"
        type="button"
        :disabled="!!info.unavailable"
        :title="info.unavailable ?? S.saveTitle(label(f))"
        :data-testid="`save-${f}`"
        data-export
        @click="render(f, true)"
      >{{ label(f) }}…</button>
      <button
        v-for="d in info.formats.includes('pdf') ? devices : []"
        :key="`device:${d.id}`"
        type="button"
        :disabled="!!info.unavailable"
        :title="info.unavailable ?? S.sendToTitle(d.label)"
        :data-testid="`send-to-${d.id}`"
        data-export
        @click="sendTo(d)"
      >{{ S.sendTo(d.label) }}</button>
      <label v-if="info.formats.includes('docx')" class="preview-comments">{{ S.comments }} <select v-model="comments" data-testid="export-comments"><option v-for="(name, w) in S.whoseComments" :key="w" :value="w">{{ name }}</option></select></label>
      <label class="preview-name-in-files" :title="S.nameInFilesTitle"><input :checked="nameInFiles" type="checkbox" data-testid="name-in-files" @change="setNameInFiles(($event.target as HTMLInputElement).checked)"> {{ S.nameInFiles }}</label>
    </div>
    <p v-else-if="info" class="muted pad">{{ S.cannot }}</p>
    <div v-if="styles && info?.formats.length" class="preview-style" data-testid="style-bar">
      <label class="preview-style-choice" :title="S.styleTitle">
        <span class="muted">{{ S.style }}</span>
        <select :value="chosen" :disabled="!!editing" data-testid="style-choice" @change="choose(($event.target as HTMLSelectElement).value)">
          <option value="">{{ S.byDefault(defaultStyle?.name ?? null) }}</option>
          <optgroup v-if="styles.styles.length" :label="S.workspaceStyles">
            <option v-for="s in styles.styles" :key="s.id" :value="s.id" :title="s.description ?? undefined">{{ s.name }}</option>
          </optgroup>
          <optgroup v-if="styles.starters.length" :label="S.starters">
            <option v-for="s in styles.starters" :key="s.id" :value="s.id" :title="s.description ?? undefined">{{ s.name }}</option>
          </optgroup>
          <optgroup v-if="styles.brought.length" :label="S.brought">
            <option v-for="s in styles.brought" :key="s.id" :value="s.id" :title="S.broughtTitle(s.from, s.description)">{{ S.broughtName(s.name, s.from) }}</option>
          </optgroup>
          <optgroup v-if="styles.yours.length" :label="S.yours">
            <option v-for="s in styles.yours" :key="s.id" :value="s.id" :title="s.description ?? undefined">{{ s.name }}</option>
          </optgroup>
          <optgroup v-if="styles.others.length" :label="S.others">
            <option v-for="s in styles.others" :key="s.id" :value="s.id" :title="S.otherTitle(s.from, s.description)">{{ S.broughtName(s.name, s.from) }}</option>
          </optgroup>
          <option value="none">{{ S.noStyle }}</option>
          <option v-if="!isKnown(chosen)" :value="chosen">{{ S.asNamed(chosen) }}</option>
        </select>
      </label>
      <template v-if="!editing">
        <button v-if="current?.imported?.behind" type="button" :title="S.updateFromTitle(current.name, current.imported.from)" data-testid="style-update" @click="updateStyle(current)">{{ S.updateFrom(current.imported.from) }}</button>
        <button v-if="current" type="button" :title="S.editTitle(current.name)" data-testid="style-edit" @click="editStyle(current)">{{ S.edit }}</button>
        <button type="button" :title="S.newStyleTitle" data-testid="style-new" @click="newStyle">{{ S.newStyle }}</button>
        <button v-if="current && current.id !== styles.default" type="button" :title="S.makeDefaultTitle(current.name)" data-testid="style-make-default" @click="makeDefault(current.id)">{{ S.makeDefault }}</button>
        <button v-if="current" type="button" :title="S.saveAsFileTitle(current.name)" data-testid="style-save-file" @click="saveStyleFile(current)">{{ S.saveAsFile }}</button>
        <button v-if="current && styles.keepsYours" type="button" :title="current.imported?.yours ? S.saveToYoursAgainTitle(current.name) : S.saveToYoursTitle(current.name)" data-testid="style-save-yours" @click="saveToYours(current)">{{ S.saveToYours }}</button>
        <button v-if="styles.keepsYours && current?.imported?.yours && current.imported.here" type="button" :title="S.removeFromYoursTitle(current.name)" data-testid="style-remove-yours" @click="removeFromYours(current)">{{ S.removeFromYours }}</button>
        <button type="button" :title="S.addFromFileTitle" data-testid="style-add-file" @click="styleFileInput?.click()">{{ S.addFromFile }}</button>
        <input ref="styleFileInput" type="file" accept=".kuraa-style,.yml,.yaml" hidden data-testid="style-file-input" @change="addStyleFile">
      </template>
    </div>
    <StyleEditor v-if="editing" :key="editKey" :ctx="ctx" :initial="editing" @saved="styleSaved" @close="editing = null" />
    <div v-if="status" :class="['preview-status', `preview-${fetching ? 'rendering' : shown?.state ?? 'none'}`]" data-testid="render-status" role="status">
      {{ status }}
      <div v-if="shown?.state === 'failed' && shown.needs && !fetching" class="preview-needs">
        <button type="button" class="primary" data-testid="render-download-tool" @click="download(shown.needs, shown.format)">{{ S.download(shown.needs.label, megabytes(shown.needs.downloadBytes)) }}</button>
      </div>
      <div v-if="madeFrom && shown" class="preview-made-from">
        <button type="button" :title="S.madeFromTitle" data-testid="render-made-from" @click="saveMadeFrom(shown.format)">{{ S.madeFrom }}</button>
        <span v-if="unsaved" class="muted" data-testid="render-made-from-unsaved"> {{ S.madeFromUnsaved(unsaved) }}</span>
      </div>
      <details v-if="shown?.log && shown.state !== 'rendering'" class="preview-log">
        <summary>{{ S.details }}</summary>
        <pre data-testid="render-log">{{ shown.log }}</pre>
      </details>
    </div>
    <iframe
      v-if="html"
      class="preview-frame"
      sandbox=""
      referrerpolicy="no-referrer"
      :title="S.frame"
      data-testid="render-frame"
      :srcdoc="html"
    />
    <p v-else-if="info?.formats.length && !busy && !info.unavailable" class="muted pad">{{ S.nothingYet }}</p>
  </div>
</template>
