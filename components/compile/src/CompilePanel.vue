<script setup lang="ts">
// Compile's dialog (0093; a dialog over the page since 0816, not a panel kept open while writing): the folder chosen
// (Export… on its menu), the book's
// title and format, and its outline: what is in it, in the file tree's order,
// each row at its heading's level, with whether it is in the book (a folder:
// all in it) and, for a folder, whether its name is a heading. Compile renders
// it through the host, follows it, and saves what it made. The title and
// format are kept for the folder, for next time; what is in and what has a
// heading, as Compile keeps them (each folder's .kuraa-compile.yml). The
// book's own settings (0106: subtitle, author, a table of contents, numbering,
// a separator, a Word template, a cover; whether a folder's documents' titles
// are headings; 1115: figures numbered by chapter, a document as front matter;
// 1116: how a chapter's number is written, its top folders as parts; 1134: only
// documents of some statuses; 1159: the day its target is to be reached by) are kept as each is changed.
import { computed, onBeforeUnmount, reactive, ref, shallowRef, watch } from 'vue';
import type { Json } from '@kuraa-writer/feature-kit';
import { KURAA_RENDERS, type PageContext, type RenderInfo, type RenderState, type SurfaceFrame } from '@kuraa-writer/page-kit';
import type { BookContent, CompileRequest } from './compiling.js';
import { excludedBy, excludedPaths, FORMATS, frontMatterPaths, NUMBERINGS, noHeadingPaths, noTitlesPaths, wordsADay, type CompileFormat, type Numbering } from './settings.js';
import { CONTENTS, FILES, FRONT, HEADING, INCLUDE, SETTINGS, TARGET, TITLES, type CompileSettings } from './routes.js';
import { known, load, settingsOf, target } from './store.js';
import { S } from './strings.js';
import type { DeviceView } from '@kuraa-writer/devices/contract';
import { DEVICE_SERVICE } from '@kuraa-writer/devices/contract';

const props = defineProps<{ ctx: PageContext; surface: SurfaceFrame }>();
const ctx = props.ctx;

/** What the folder's book could have, as the host last said. */
const contents = shallowRef<BookContent[]>([]);
const contentsAsked = { n: 0 };
async function loadContents() {
  const p = renderPath.value;
  const n = ++contentsAsked.n;
  if (!p) {
    contents.value = [];
    return;
  }
  try {
    const { items } = await ctx.route(CONTENTS, { query: { folder: p === '/' ? '' : p.replace(/\/$/, '') } });
    if (n === contentsAsked.n) contents.value = items;
  } catch (e) {
    if (n === contentsAsked.n) error.value = ctx.explain(e).text;
  }
}

/** Its top folders as parts (1116). */
const parts = ref(false);

/** Only documents of these statuses (1134); none: all. Offered: those its documents have, and those chosen. */
const statuses = ref<string[]>([]);
const statusChoices = computed(() => [...new Set([...contents.value.flatMap((c) => c.status ?? []), ...statuses.value])].sort((a, b) => a.localeCompare(b)));

/** Each row of the outline: in the book or not (and why not), its heading's level (none for a folder with no heading). */
const outline = computed(() => {
  const noHeading = new Set(noHeadingPaths(known.value));
  const noTitles = new Set(noTitlesPaths(known.value));
  const frontMatter = new Set(frontMatterPaths(known.value));
  /** The folders that are parts (1116): each comes before what is in it, which is a level up. */
  const partPaths: string[] = [];
  return contents.value.map((c) => {
    const by = excludedBy(known.value, c.path);
    // Each folder above it with no heading takes a level away.
    const above = [...noHeading].filter((f) => c.path.startsWith(`${f}/`)).length;
    const front = frontMatter.has(c.path);
    // A document whose folder gives its documents no titles has no heading of its own (0106), nor has front matter (1115).
    const headed = c.kind === 'document' ? !front && !noTitles.has(c.path.includes('/') ? c.path.slice(0, c.path.lastIndexOf('/')) : '') : !noHeading.has(c.path);
    const inPart = partPaths.some((f) => c.path.startsWith(`${f}/`));
    const level = c.depth - above - (inPart ? 1 : 0);
    const part = parts.value && c.kind === 'folder' && headed && !inPart && level === 1;
    if (part) partPaths.push(c.path);
    const byStatus = c.kind === 'document' && !by && statuses.value.length > 0 && !statuses.value.includes(c.status ?? '');
    return { ...c, included: !by && !byStatus, byParent: !!by && by !== c.path, byStatus, headed, front, part, titles: c.kind === 'folder' && !noTitles.has(c.path), level };
  });
});

/** In the book, or left out (a folder: all in it). */
async function setIncluded(path: string, include: boolean) {
  try {
    await ctx.route(INCLUDE, { body: { path, include } });
  } catch (e) {
    error.value = ctx.explain(e).text;
  }
  await load(ctx);
}

/** A folder's name a heading, or not. */
async function setHeading(path: string, heading: boolean) {
  try {
    await ctx.route(HEADING, { body: { folder: path, heading } });
  } catch (e) {
    error.value = ctx.explain(e).text;
  }
  await load(ctx);
}

/** A folder's documents' titles headings, or not (0106). */
async function setTitles(path: string, titles: boolean) {
  try {
    await ctx.route(TITLES, { body: { folder: path, titles } });
  } catch (e) {
    error.value = ctx.explain(e).text;
  }
  await load(ctx);
}

/** A document front matter, or not (1115). */
async function setFront(path: string, front: boolean) {
  try {
    await ctx.route(FRONT, { body: { path, front } });
  } catch (e) {
    error.value = ctx.explain(e).text;
  }
  await load(ctx);
}

// Asked for again (Compile… once more): the outline as the files are now.
const stopAsk = props.surface.onShown(() => {
  void loadContents();
  void loadChoices();
});
onBeforeUnmount(stopAsk);

const folder = computed(() => target.value);
/** As the host's render takes it: ending in `/`, the top level `/`. */
const renderPath = computed(() => (folder.value === null ? null : folder.value ? `${folder.value}/` : '/'));
const shownName = computed(() => (folder.value ? folder.value.split('/').pop()! : S.top));
const title = ref('');
const format = ref<CompileFormat>('docx');
const info = shallowRef<RenderInfo | null>(null);
const state = shallowRef<RenderState | null>(null);
const error = ref<string | null>(null);
const saved = ref<string | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;
let asked = 0;

/** The book's settings (0106), as kept for the folder; each kept as it is changed. */
const subtitle = ref('');
const author = ref('');
const toc = ref(false);
const lof = ref(false);
const lot = ref(false);
const numbering = ref<Numbering | 'none'>('none');
const chapterWords = ref(false);
const chapterLine = ref(false);
const figuresByChapter = ref(false);
const separator = ref('');
const referenceDoc = ref('');
const cover = ref('');
/** The book's export style (0471): '' the workspace's default, `none`, or a style's id. */
const style = ref('');
/** A Word book with its documents' comments (0999), everyone's or only yours (1118): asked each time, not kept for the folder. */
const comments = ref<'none' | 'everyone' | 'mine'>('none');
/** Whether the documents directly in the folder compiled have their titles as headings. */
const topTitles = computed(() => (folder.value === null ? true : settingsOf(folder.value)?.titles ?? true));
/**
 * The fields this person has changed here and that are not yet kept (0136): typed in and not yet left, or, the title
 * and the format, not yet compiled with. Every other field shows what is kept for the folder, as it is now: someone
 * else's change to it is shown here, and Compile does not put back what this panel showed before it.
 */
const edited = reactive({ title: false, format: false, subtitle: false, author: false, separator: false });
type Edited = keyof typeof edited;
/**
 * The fields changed here whose change is still being kept: what is read meanwhile (kept for another field's change, or
 * before this one's) does not put back what they showed before, so a box ticked while another change is saved stays ticked.
 */
const keeping = reactive<Partial<Record<keyof CompileSettings, number>>>({});
async function keep(fields: CompileSettings) {
  const f = folder.value;
  if (f === null) return;
  const keys = Object.keys(fields) as (keyof CompileSettings)[];
  for (const k of keys) keeping[k] = (keeping[k] ?? 0) + 1;
  try {
    try {
      await ctx.route(SETTINGS, { body: { folder: f, ...fields } });
    } catch (e) {
      error.value = ctx.explain(e).text;
    }
    for (const k of keys) if (k in edited) edited[k as Edited] = false;
    await load(ctx);
  } finally {
    for (const k of keys) keeping[k] = (keeping[k] ?? 1) - 1;
  }
  fill(false);
}

/** What the book may take as its Word template or cover: the workspace's Word documents and images. */
const choices = shallowRef<{ templates: string[]; images: string[]; styles: { id: string; name: string }[] }>({ templates: [], images: [], styles: [] });
async function loadChoices() {
  try {
    choices.value = await ctx.route(FILES);
  } catch {
    // Off, or the host away: none to choose.
  }
}
/** The choices, with the one kept even where it is not (yet) among them. */
const withKept = (list: string[], kept: string) => (kept && !list.includes(kept) ? [kept, ...list] : list);

/** What is left out of it: every path left out under it. */
const leftOut = computed(() => {
  const f = folder.value;
  if (f === null) return [];
  return excludedPaths(known.value).filter((p) => !f || p.startsWith(`${f}/`));
});
const busy = computed(() => state.value?.state === 'rendering');
// While the book is made, to be saved once done: Escape and a click outside leave the dialog open (its × still closes it).
watch(busy, (on) => props.surface.hold(on), { immediate: true });
/** The book's words (0094): its documents' that are in it. */
const total = computed(() => outline.value.reduce((n, r) => n + (r.kind === 'document' && r.included ? r.words ?? 0 : 0), 0));
/** The book's target, as kept for the folder; the field as typed, saved when left. */
const bookTarget = computed(() => (folder.value === null ? null : settingsOf(folder.value)?.target ?? null));
const targetField = ref('');
watch(bookTarget, (t) => (targetField.value = t ? String(t) : ''), { immediate: true });
/** The day it is to be reached by (1159), and the words a day that reach it. */
const bookDate = computed(() => (folder.value === null ? null : settingsOf(folder.value)?.targetDate ?? null));
const aDay = computed(() => {
  const now = new Date();
  const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  return bookTarget.value && bookDate.value ? wordsADay(total.value, bookTarget.value, bookDate.value, today) : null;
});
function saveTarget() {
  const n = Number(targetField.value.replace(/[,_ ]/g, ''));
  const target = Number.isFinite(n) && n >= 1 ? Math.round(n) : null;
  void keepTarget(target, target === null ? null : bookDate.value);
}
async function keepTarget(target: number | null, by: string | null) {
  const f = folder.value;
  if (f === null || (target === bookTarget.value && by === bookDate.value)) return;
  try {
    await ctx.route(TARGET, { body: { folder: f, target, by } });
  } catch (e) {
    error.value = ctx.explain(e).text;
  }
  await load(ctx);
}

const NUMBERING_CHOICES = ['none', ...NUMBERINGS] as const;

const outputName = (f: CompileFormat) => `${(folder.value ? folder.value.split('/').pop() : 'book') || 'book'}.${f}`;

/** The fields as kept for the folder: all of them (another folder chosen), or those this person has not changed here. */
function fill(all: boolean) {
  const f = folder.value;
  if (f === null) return;
  if (all) for (const k of Object.keys(edited) as Edited[]) edited[k] = false;
  const s = settingsOf(f);
  if (!edited.title) title.value = s?.title ?? shownName.value;
  if (!edited.format) format.value = s?.format ?? 'docx';
  if (!edited.subtitle) subtitle.value = s?.subtitle ?? '';
  if (!edited.author) author.value = s?.author ?? '';
  const free = (k: keyof CompileSettings) => all || !keeping[k];
  if (free('toc')) toc.value = s?.toc ?? false;
  if (free('lof')) lof.value = s?.lof ?? false;
  if (free('lot')) lot.value = s?.lot ?? false;
  if (free('numbering')) numbering.value = s?.numbering ?? 'none';
  if (free('chapterWords')) chapterWords.value = s?.chapterWords ?? false;
  if (free('chapterLine')) chapterLine.value = s?.chapterLine ?? false;
  if (free('figuresByChapter')) figuresByChapter.value = s?.figuresByChapter ?? false;
  if (free('parts')) parts.value = s?.parts ?? false;
  if (free('statuses')) statuses.value = [...(s?.statuses ?? [])];
  if (!edited.separator) separator.value = s?.separator ?? '';
  if (free('referenceDoc')) referenceDoc.value = s?.referenceDoc ?? '';
  if (free('cover')) cover.value = s?.cover ?? '';
  if (free('style')) style.value = s?.style ?? '';
}
// What is kept for the folders read again (first read after the panel opened, or someone changed it): shown (0136).
watch(known, () => fill(false));

// Another folder chosen: its title and format as last compiled, and how its renders stand.
watch(folder, (f) => {
  asked++;
  clearTimeout(timer);
  state.value = null;
  error.value = null;
  saved.value = null;
  info.value = null;
  if (f === null) return;
  fill(true);
  void follow(false);
  void loadContents();
  void loadChoices();
}, { immediate: true });

/**
 * How the folder's render in a format stands (the chosen one, or the one compiled to): followed while it runs, and saved
 * once it is done if `save`. A compile follows the format it asked for, not the radio's, which a choice kept meanwhile
 * (read back from the folder) may change: else the format before it would be saved in its place.
 */
async function follow(save: boolean, f: CompileFormat = format.value) {
  const p = renderPath.value;
  const n = asked;
  if (!p) return;
  clearTimeout(timer);
  try {
    const next = await ctx.service(KURAA_RENDERS).info(p);
    if (n !== asked) return;
    info.value = next;
    const r = next.renders.find((x) => x.format === f) ?? null;
    if (save || r?.state === 'rendering') state.value = r;
    if (r?.state === 'rendering') {
      timer = setTimeout(() => void follow(save, f), 700);
      return;
    }
    if (save && r?.state === 'done') await saveOutput(r.format as CompileFormat);
  } catch (e) {
    if (n === asked) error.value = ctx.explain(e).text;
  }
}

async function saveOutput(f: CompileFormat) {
  try {
    // Saved where the person says (0369).
    await ctx.platform('save')?.save({ name: outputName(f), data: await ctx.service(KURAA_RENDERS).output(renderPath.value!, f) });
    saved.value = S.saved(outputName(f));
  } catch (e) {
    error.value = ctx.explain(e).text;
  }
}

async function compile() {
  const f = folder.value;
  const p = renderPath.value;
  if (f === null || !p) return;
  error.value = null;
  saved.value = null;
  const t = title.value.trim() || shownName.value;
  try {
    // Kept for the folder, for next time (and the mark by its name): the format compiled to, and the title only where
    // it was changed here (0136: as it stood when this panel was opened, it would undo a title someone has set since).
    await ctx.route(SETTINGS, { body: { folder: f, format: format.value, ...(edited.title ? { title: t === shownName.value ? null : t } : {}) } });
    // Shown as kept once read back: until then, a read begun before (another field's keep) does not put back the old ones.
    void load(ctx).finally(() => {
      edited.title = false;
      edited.format = false;
    });
  } catch (e) {
    // Not kept (someone may not change the folder): compiled all the same.
    console.warn('[kuraa] Compile could not keep its settings', e);
  }
  try {
    const under = (x: string) => !f || x === f || x.startsWith(`${f}/`);
    const frontMatter = frontMatterPaths(known.value).filter(under);
    const request: CompileRequest = {
      exclude: leftOut.value,
      ...(statuses.value.length ? { statuses: statuses.value } : {}),
      noHeading: noHeadingPaths(known.value).filter((x) => x !== f && under(x)),
      noTitles: noTitlesPaths(known.value).filter(under),
      ...(frontMatter.length ? { frontMatter } : {}),
      title: t,
      ...(subtitle.value.trim() ? { subtitle: subtitle.value.trim() } : {}),
      ...(author.value.trim() ? { author: author.value.trim() } : {}),
      toc: toc.value,
      ...(lof.value ? { lof: true } : {}),
      ...(lot.value ? { lot: true } : {}),
      ...(numbering.value !== 'none' ? { numbering: numbering.value } : {}),
      ...(numbering.value === 'chapters' && chapterWords.value ? { chapterWords: true } : {}),
      ...(numbering.value === 'chapters' && chapterLine.value ? { chapterLine: true } : {}),
      ...(numbering.value !== 'none' && figuresByChapter.value ? { figuresByChapter: true } : {}),
      ...(parts.value ? { parts: true } : {}),
      ...(separator.value.trim() ? { separator: separator.value.trim() } : {}),
      ...(style.value ? { style: style.value } : {}),
      ...(referenceDoc.value ? { referenceDoc: referenceDoc.value } : {}),
      ...(cover.value ? { cover: cover.value } : {}),
      ...(format.value === 'docx' && comments.value !== 'none' ? { comments: comments.value } : {}),
    };
    const compiled = format.value;
    state.value = await ctx.service(KURAA_RENDERS).render(p, compiled, request as unknown as Json);
    if (state.value.state !== 'failed') await follow(true, compiled);
  } catch (e) {
    error.value = ctx.explain(e).text;
  }
}

// ── Devices (0181): the book compiled as a PDF sent to one paired here (a reMarkable), as it was compiled.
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
const sending = ref(false);

async function sendTo(d: DeviceView) {
  const p = renderPath.value;
  if (!p) return;
  sending.value = true;
  error.value = null;
  saved.value = S.sending(d.label);
  try {
    const r = await deviceService!.send(d.id, p);
    saved.value = S.sent(d.label, r.name, ['Kuraa', ...r.folder].join(' / '));
  } catch (e) {
    saved.value = null;
    error.value = ctx.explain(e).text;
  } finally {
    sending.value = false;
  }
}

onBeforeUnmount(() => {
  asked++;
  clearTimeout(timer);
  stopDevices?.();
});
</script>

<template>
  <div class="compile-panel" data-testid="compile-panel">
    <header class="compile-head">
      <h2 class="compile-folder" data-testid="compile-folder">{{ S.compileVerb }} <template v-if="folder !== null"><strong v-if="folder" class="compile-folder-name">“{{ shownName }}”</strong><template v-else>{{ shownName }}</template></template></h2>
      <button type="button" class="compile-close" :title="S.close" :aria-label="S.close" data-testid="compile-close" @click="surface.close()">×</button>
    </header>
    <p v-if="folder === null" class="compile-about compile-nothing">{{ S.nothingChosen }}</p>
    <template v-else>
      <div class="compile-body">
        <div class="compile-settings">
          <label class="compile-field">
            <span>{{ S.bookTitle }}</span>
            <input v-model="title" type="text" data-testid="compile-title" :disabled="busy" @input="edited.title = true" />
          </label>
          <label class="compile-field">
            <span>{{ S.subtitle }}</span>
            <input v-model="subtitle" type="text" data-testid="compile-subtitle" :disabled="busy" @input="edited.subtitle = true" @change="keep({ subtitle })" />
          </label>
          <label class="compile-field">
            <span>{{ S.author }}</span>
            <input v-model="author" type="text" data-testid="compile-author" :disabled="busy" @input="edited.author = true" @change="keep({ author })" />
          </label>
          <fieldset class="compile-formats" :disabled="busy">
            <legend>{{ S.format }}</legend>
            <label v-for="f in FORMATS" :key="f"><input v-model="format" type="radio" name="compile-format" :value="f" :data-testid="`compile-format:${f}`" @change="edited.format = true" /> {{ S.formats[f] }}</label>
          </fieldset>
          <label class="compile-field" :title="S.styleTitle">
            <span>{{ S.style }}</span>
            <select v-model="style" data-testid="compile-style" :disabled="busy" @change="keep({ style: style || null })">
              <option value="">{{ S.styleDefault }}</option>
              <option v-for="s in choices.styles" :key="s.id" :value="s.id">{{ s.name }}</option>
              <option v-if="style && style !== 'none' && !choices.styles.some((s) => s.id === style)" :value="style">{{ style }}</option>
              <option value="none">{{ S.noStyle }}</option>
            </select>
          </label>
          <label v-if="format === 'docx'" class="compile-field" :title="S.templateTitle">
            <span>{{ S.template }}</span>
            <select v-model="referenceDoc" data-testid="compile-template" :disabled="busy" @change="keep({ referenceDoc: referenceDoc || null })">
              <option value="">{{ choices.templates.length || referenceDoc ? S.none : S.noTemplates }}</option>
              <option v-for="t in withKept(choices.templates, referenceDoc)" :key="t" :value="t">{{ t }}</option>
            </select>
          </label>
          <label v-if="format === 'docx'" class="compile-field" :title="S.commentsTitle">
            <span>{{ S.comments }}</span>
            <select v-model="comments" :disabled="busy" data-testid="compile-comments">
              <option v-for="(name, w) in S.whoseComments" :key="w" :value="w">{{ name }}</option>
            </select>
          </label>
          <label v-if="format === 'epub'" class="compile-field">
            <span>{{ S.cover }}</span>
            <select v-model="cover" data-testid="compile-cover" :disabled="busy" @change="keep({ cover: cover || null })">
              <option value="">{{ choices.images.length || cover ? S.none : S.noImages }}</option>
              <option v-for="i in withKept(choices.images, cover)" :key="i" :value="i">{{ i }}</option>
            </select>
          </label>
          <label class="compile-check">
            <input v-model="toc" type="checkbox" :disabled="busy" data-testid="compile-toc" @change="keep({ toc })" />
            {{ S.toc }}
          </label>
          <label class="compile-check" :title="S.listsTitle">
            <input v-model="lof" type="checkbox" :disabled="busy" data-testid="compile-lof" @change="keep({ lof })" />
            {{ S.lof }}
          </label>
          <label class="compile-check" :title="S.listsTitle">
            <input v-model="lot" type="checkbox" :disabled="busy" data-testid="compile-lot" @change="keep({ lot })" />
            {{ S.lot }}
          </label>
          <label class="compile-field" :title="S.numberingTitle">
            <span>{{ S.numbering }}</span>
            <select v-model="numbering" data-testid="compile-numbering" :disabled="busy" @change="keep({ numbering: numbering === 'none' ? null : numbering })">
              <option v-for="n in NUMBERING_CHOICES" :key="n" :value="n">{{ S.numberings[n] }}</option>
            </select>
          </label>
          <template v-if="numbering === 'chapters'">
            <label class="compile-check" :title="S.chapterWordsTitle">
              <input v-model="chapterWords" type="checkbox" :disabled="busy" data-testid="compile-chapter-words" @change="keep({ chapterWords })" />
              {{ S.chapterWords }}
            </label>
            <label class="compile-check" :title="S.chapterLineTitle">
              <input v-model="chapterLine" type="checkbox" :disabled="busy" data-testid="compile-chapter-line" @change="keep({ chapterLine })" />
              {{ S.chapterLine }}
            </label>
          </template>
          <label v-if="numbering !== 'none'" class="compile-check" :title="S.figuresByChapterTitle">
            <input v-model="figuresByChapter" type="checkbox" :disabled="busy" data-testid="compile-figures-by-chapter" @change="keep({ figuresByChapter })" />
            {{ S.figuresByChapter }}
          </label>
          <label class="compile-field" :title="S.separatorTitle">
            <span>{{ S.separator }}</span>
            <input v-model="separator" type="text" :placeholder="S.separatorPlaceholder" data-testid="compile-separator" :disabled="busy" @input="edited.separator = true" @change="keep({ separator })" />
          </label>
          <label class="compile-field compile-target">
            <span>{{ S.target }}</span>
            <input v-model="targetField" type="text" inputmode="numeric" :placeholder="S.noTarget" :disabled="busy" data-testid="compile-target" @change="saveTarget" @keydown.enter="saveTarget" />
          </label>
          <label v-if="bookTarget" class="compile-field compile-target">
            <span>{{ S.targetDate }}</span>
            <input type="date" :value="bookDate ?? ''" :disabled="busy" data-testid="compile-target-date" @change="keepTarget(bookTarget, ($event.target as HTMLInputElement).value || null)" />
          </label>
        </div>
        <div class="compile-contents">
          <div class="compile-contents-head">
            <span>{{ S.contents }}</span>
            <span class="compile-total" data-testid="compile-total">{{ S.total(total, bookTarget) }}<template v-if="aDay"> · {{ S.aDay(aDay) }}</template></span>
          </div>
          <div v-if="bookTarget" class="compile-progress"><span :style="{ width: `${Math.min(100, Math.round((total / bookTarget) * 100))}%` }" /></div>
          <fieldset v-if="statusChoices.length" class="compile-formats" :disabled="busy">
            <legend>{{ S.onlyStatus }}</legend>
            <label v-for="s in statusChoices" :key="s"><input v-model="statuses" type="checkbox" :value="s" :data-testid="`compile-status:${s}`" @change="keep({ statuses })" /> {{ s }}</label>
          </fieldset>
          <p v-if="!outline.length" class="compile-about">{{ S.empty }}</p>
          <ul v-else class="compile-outline" data-testid="compile-outline">
            <li
              v-for="r in outline"
              :key="r.path"
              :class="['compile-row', `compile-row-${r.kind}`, { 'compile-row-out': !r.included }]"
              :style="{ paddingLeft: `${(r.depth - 1) * 14}px` }"
              :data-testid="`compile-row:${r.path}`"
            >
              <input
                type="checkbox"
                :checked="r.included"
                :disabled="busy || r.byParent || r.byStatus"
                :title="r.byParent ? S.outWithFolder : r.byStatus ? S.outByStatus : S.inBook"
                :aria-label="`${S.inBook}: ${r.title}`"
                :data-testid="`compile-include:${r.path}`"
                @change="setIncluded(r.path, ($event.target as HTMLInputElement).checked)"
              />
              <span v-if="r.part" class="compile-level" :title="S.partTitle">{{ S.part }}</span>
              <span v-else class="compile-level" :title="r.headed ? S.levelTitle(Math.min(6, r.level)) : S.noHeadingTitle">{{ r.headed ? '#'.repeat(Math.min(6, Math.max(1, r.level))) : '–' }}</span>
              <span class="compile-name">{{ r.title }}</span>
              <span v-if="r.words !== undefined" class="compile-words" :data-testid="`compile-words:${r.path}`">{{ r.words.toLocaleString() }}</span>
              <label v-if="r.kind === 'folder'" class="compile-heading" :title="S.headingTitle">
                <input
                  type="checkbox"
                  :checked="r.headed"
                  :disabled="busy || !r.included"
                  :data-testid="`compile-heading:${r.path}`"
                  @change="setHeading(r.path, ($event.target as HTMLInputElement).checked)"
                />{{ S.heading }}
              </label>
              <label v-if="r.kind === 'folder'" class="compile-heading" :title="S.titlesTitle">
                <input
                  type="checkbox"
                  :checked="r.titles"
                  :disabled="busy || !r.included"
                  :data-testid="`compile-titles:${r.path}`"
                  @change="setTitles(r.path, ($event.target as HTMLInputElement).checked)"
                />{{ S.titles }}
              </label>
              <label v-if="r.kind === 'document'" class="compile-heading" :title="S.frontMatterTitle">
                <input
                  type="checkbox"
                  :checked="r.front"
                  :disabled="busy || !r.included"
                  :data-testid="`compile-front:${r.path}`"
                  @change="setFront(r.path, ($event.target as HTMLInputElement).checked)"
                />{{ S.frontMatter }}
              </label>
            </li>
          </ul>
          <label v-if="outline.some((r) => r.kind === 'document' && r.depth === 1)" class="compile-check" :title="S.titlesTitle">
            <input type="checkbox" :checked="topTitles" :disabled="busy" data-testid="compile-top-titles" @change="setTitles(folder ?? '', ($event.target as HTMLInputElement).checked)" />
            {{ S.topTitles }}
          </label>
          <label v-if="outline.some((r) => r.kind === 'folder')" class="compile-check" :title="S.partsTitle">
            <input v-model="parts" type="checkbox" :disabled="busy" data-testid="compile-parts" @change="keep({ parts })" />
            {{ S.parts }}
          </label>
        </div>
      </div>
      <footer class="compile-foot">
        <p v-if="info?.unavailable" class="compile-warn" data-testid="compile-unavailable">{{ info.unavailable }}</p>
        <p v-if="busy" class="compile-status" data-testid="compile-status">{{ state?.progress || state?.message }}</p>
        <p v-else-if="saved" class="compile-status" data-testid="compile-saved">{{ saved }}</p>
        <template v-else-if="state?.state === 'failed'">
          <p class="compile-warn" data-testid="compile-failed">{{ state.message }}</p>
          <details v-if="state.log"><summary>{{ S.details }}</summary><pre class="compile-log">{{ state.log }}</pre></details>
        </template>
        <p v-if="error" class="compile-warn">{{ error }}</p>
        <div class="compile-actions">
          <button
            v-for="d in state?.state === 'done' && state.format === 'pdf' && saved ? devices : []"
            :key="`device:${d.id}`"
            type="button"
            :disabled="sending"
            :title="S.sendToTitle(d.label)"
            :data-testid="`compile-send-to-${d.id}`"
            @click="sendTo(d)"
          >{{ S.sendTo(d.label) }}</button>
          <button v-if="state?.state === 'done' && saved" type="button" data-testid="compile-save-again" @click="saveOutput(state.format as CompileFormat)">{{ S.saveAgain }}</button>
          <button type="button" class="primary" data-testid="compile-button" :disabled="busy || !!info?.unavailable" @click="compile">{{ busy ? S.compiling : S.compile }}</button>
        </div>
      </footer>
    </template>
  </div>
</template>
