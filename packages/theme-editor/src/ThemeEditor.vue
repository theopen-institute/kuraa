<script setup lang="ts">
// The theme editor (0212): a theme's name, its colours for light and for dark, grouped as people think of them, and
// its fonts by name; the app shown in it as it is made (ctx.preview), in the scheme being edited; whether every pair
// the legibility check compares is readable, as it goes. Kept as one of the person's own as it changes (0405:
// ctx.save, checked again by the core), with Undo, Redo and Revert, or saved as a file. A colour or a scheme left as
// Kuraa's is not written into the theme.
import { strToU8, zipSync } from 'fflate';
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { droppedFiles, droppedItems, type PickedFile, type PlatformFile, type ThemeEditorContext } from '@kuraa-writer/feature-kit/client';
import { BUNDLED_FACES, DEFAULT_COLOURS, DEFAULT_FONTS, DEFAULT_SIZES, FONT_FILE_LIMITS, THEME_FONTS, THEME_SIZES, coloursOf, fontNames, isFontFile, legibility, themeProblem, withFontFiles, type FaceKind, type ThemeColour, type ThemeFont, type ThemeSize } from '@kuraa-writer/feature-kit/theme';
import { GROUPS, draftOf, familiesOf, fileName, fontFileFrom, fontsToAdd, isColour, isFont, isFontName, isSize, longHex, splitFaces, themeOf, themeText, unicodeRangeOf, withBroughtFirst, withoutFamily, type BroughtFamily, type Draft } from './model.js';
import { readFont } from './read.js';
import { Steps, historyKey } from './steps.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: ThemeEditorContext; saveFile: (file: PlatformFile) => Promise<void>; pickFiles: (o: { accept?: string[]; multiple?: boolean }) => Promise<PickedFile[]>; pickFolder?: () => Promise<PickedFile[]> }>();

const draft = reactive(draftOf(props.ctx.start.theme));
/** The scheme being edited: the theme's only one, if it gives one alone; else the system's. */
const systemDark = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
const scheme = ref<'light' | 'dark'>(Object.keys(draft.dark).length && !Object.keys(draft.light).length ? 'dark' : Object.keys(draft.light).length && !Object.keys(draft.dark).length ? 'light' : systemDark ? 'dark' : 'light');

const theme = computed(() => themeOf(draft));
/** The bytes of the fonts it brings, in its fontFiles' order (0212, step 3): had from where its start is kept, or added here. */
const fontBytes = shallowRef<ArrayBuffer[]>([]);
const fontsMissing = ref(false);
const fontsReady = ref(!draft.fontFiles.length);
if (draft.fontFiles.length) {
  props.ctx.start.fonts().then((bytes) => {
    fontBytes.value = bytes;
  }, () => {
    // Not to be had here (a shared computer keeps none): shown, and kept, without them.
    draft.fontFiles = [];
    fontsMissing.value = true;
  }).finally(() => (fontsReady.value = true));
}
watch([theme, scheme, fontBytes], () => props.ctx.preview(theme.value, scheme.value, fontBytes.value), { immediate: true });

// ── Colours: each a picker and its value written out, as it is typed; what is not yet a colour kept here until it is.
const typed = reactive<Record<string, string>>({});
const key = (c: ThemeColour) => `${scheme.value}:${c}`;
const valueOf = (c: ThemeColour) => draft[scheme.value][c];
const shownOf = (c: ThemeColour) => valueOf(c) ?? DEFAULT_COLOURS[scheme.value][c];
function setColour(c: ThemeColour, v: string) {
  if (v) draft[scheme.value][c] = v.toLowerCase();
  else delete draft[scheme.value][c];
}
function typedColour(c: ThemeColour, v: string) {
  typed[key(c)] = v;
  const t = v.trim();
  if (!t || isColour(t)) setColour(c, t);
}
/** A colour picked (or '' for Kuraa's own): what was typed for it forgotten. */
function pickColour(c: ThemeColour, v: string) {
  setColour(c, v);
  delete typed[key(c)];
}
/** A colour back to Kuraa's own: a step of its own to undo. */
function resetColour(c: ThemeColour) {
  steps.apart();
  pickColour(c, '');
}
const badColour = (c: ThemeColour) => typed[key(c)] !== undefined && typed[key(c)]!.trim() !== '' && !isColour(typed[key(c)]!.trim());
function leftColour(c: ThemeColour) {
  if (!badColour(c)) delete typed[key(c)];
}

// ── Fonts: by name, each shown in itself where it is a list of names.
const fontShown = (f: ThemeFont) => {
  const v = draft.fonts[f]?.trim();
  return v && isFont(v) ? v : DEFAULT_FONTS[f];
};
function setFont(f: ThemeFont, v: string) {
  if (v.trim()) draft.fonts[f] = v;
  else delete draft.fonts[f];
}

// ── Kuraa's own faces (0274, step 8), offered beside each font: the app's own words in a sans serif, a document's
// text in any, its code in a monospaced one; and the fonts the theme brings (0407), for a document's alone. Chosen,
// the font's list is the face's; a font it brings put first in it, before the rest. "Another, by name…" shows the
// list itself, to write; it is shown, too, wherever the list is none of these.
const KINDS: Record<ThemeFont, FaceKind[]> = { font: ['sans'], serif: ['mono', 'serif', 'sans'], title: ['mono', 'serif', 'sans'], mono: ['mono'] };
const facesOf = (kind: FaceKind) => BUNDLED_FACES.filter((x) => x.kind === kind);
/** The fonts the theme brings, by family (0407). */
const families = computed(() => familiesOf(draft.fontFiles));
const familyNames = computed(() => families.value.map((x) => x.family));
const BROUGHT = 'brought:';
/** The font a list is in now, by the first name in it: a family brought, one of Kuraa's faces, or '' for another. */
function faceShown(f: ThemeFont): string {
  // A title the theme does not give: the text's.
  if (f === 'title' && !draft.fonts.title?.trim()) return 'text';
  // The app's own words the theme does not give: the system's (Kuraa's own, none of its faces).
  if (f === 'font' && !draft.fonts.font?.trim()) return 'system';
  const first = fontNames(fontShown(f))[0]?.toLowerCase();
  const family = f !== 'font' ? familyNames.value.find((x) => x.toLowerCase() === first) : undefined;
  if (family) return BROUGHT + family;
  const face = BUNDLED_FACES.find((x) => x.family.toLowerCase() === first && KINDS[f].includes(x.kind));
  return face?.id ?? '';
}
/** Fonts whose list is being written by hand: chosen so, or none of what the list offers. */
const naming = reactive(new Set<ThemeFont>());
const byName = (f: ThemeFont) => naming.has(f) || faceShown(f) === '';
/** A list to put a brought font first in: the font's own, or (a title the theme does not give) the text's. */
const listOf = (f: 'serif' | 'title' | 'mono') => draft.fonts[f] ?? (f === 'title' ? (draft.fonts.serif ?? DEFAULT_FONTS.serif) : DEFAULT_FONTS[f]);
function chooseFace(f: ThemeFont, id: string) {
  steps.apart();
  if (id === '') return void naming.add(f);
  naming.delete(f);
  if (id === 'text' || id === 'system') return setFont(f, '');
  if (id.startsWith(BROUGHT) && f !== 'font') return setFont(f, withBroughtFirst(listOf(f), id.slice(BROUGHT.length), familyNames.value));
  const face = BUNDLED_FACES.find((x) => x.id === id);
  if (face) setFont(f, face.stack);
}

// ── Fonts it brings (0212, step 3; 0407): files, several at once, a folder's, or dropped; for a document's text,
// title or code, never the app's own. Each read for what it says of itself (read.ts), checked as the core checks
// them; a family new to the theme chosen at once for a document's text, or its code where it is monospaced.
const fontProblems = ref<string[]>([]);
const fontNotes = ref<string[]>([]);
const adding = ref(false);
const FONT_TYPES = ['.woff2', '.ttf', '.otf', 'font/woff2', 'font/ttf', 'font/otf'];
/** Names said once, the first few: "a.ttf, b.ttf and 3 more". */
function namesOf(names: string[]): string {
  const MOST = 3;
  return names.length > MOST ? S.andMore(names.slice(0, MOST).join(', '), names.length - MOST) : names.join(', ');
}
/** Files to add as fonts: their names, their paths in a folder ('' for files on their own) and their bytes. */
async function addFonts(given: { name: string; path: string; data: { arrayBuffer(): Promise<ArrayBuffer> } }[]) {
  fontProblems.value = [];
  fontNotes.value = [];
  if (!given.length) return;
  const fonts = given.filter((g) => isFontName(g.name));
  if (!fonts.length) {
    fontProblems.value = [S.noFonts];
    return;
  }
  adding.value = true;
  try {
    // Read first, all of them: which a variable font covers is known only then.
    const read = await Promise.all(fonts.map(async (g) => {
      const bytes = await g.data.arrayBuffer();
      const isFont = isFontFile(new Uint8Array(bytes, 0, Math.min(4, bytes.byteLength)));
      return { ...g, bytes, isFont, facts: isFont ? await readFont(bytes) : null };
    }));
    const { add, again, covered } = fontsToAdd(read);
    const refused = new Map<string, string[]>();
    const refuse = (why: string, name: string) => refused.set(why, [...(refused.get(why) ?? []), name]);
    const newFamilies: { family: string; fixed: boolean }[] = [];
    // One step for all of them (0405): undone together.
    steps.apart();
    for (const g of add) {
      const why = !g.isFont ? S.notFont
        : g.bytes.byteLength > FONT_FILE_LIMITS.bytes ? S.tooLarge(FONT_FILE_LIMITS.bytes / 1e6)
        : draft.fontFiles.length >= FONT_FILE_LIMITS.files ? S.tooMany(FONT_FILE_LIMITS.files)
        : fontBytes.value.reduce((n, b) => n + b.byteLength, g.bytes.byteLength) > FONT_FILE_LIMITS.total ? S.tooMuch(FONT_FILE_LIMITS.total / 1e6) : null;
      if (why) {
        refuse(why, g.name);
        continue;
      }
      const file = fontFileFrom(g.name, g.facts, draft.fontFiles.map((x) => x.file));
      if (!familyNames.value.some((x) => x.toLowerCase() === file.family.toLowerCase()) && !newFamilies.some((x) => x.family.toLowerCase() === file.family.toLowerCase())) newFamilies.push({ family: file.family, fixed: !!g.facts?.fixed });
      draft.fontFiles.push(file);
      fontBytes.value = [...fontBytes.value, g.bytes];
      ranges.set(file.file, g.facts?.codePoints ?? null);
    }
    await withRanges();
    // A family new to the theme, used at once: chosen for a document's code where it is monospaced, else its text,
    // put first in its list (what it began with kept after it). One each: a second new family for the same is left
    // to be chosen, and said to be.
    const chosen = new Set<'serif' | 'mono'>();
    for (const { family, fixed } of newFamilies) {
      const to = fixed ? 'mono' : 'serif';
      if (used(family) || chosen.has(to)) continue;
      chosen.add(to);
      naming.delete(to);
      setFont(to, withBroughtFirst(listOf(to), family, []));
      fontNotes.value.push(S.addedAs(family, to));
    }
    if (again.length) fontNotes.value.push(S.again(again.length));
    if (covered.length) fontNotes.value.push(S.covered(covered.length));
    fontProblems.value = [...refused].map(([why, names]) => S.fontNotTaken(namesOf(names), names.length, why));
  } finally {
    adding.value = false;
  }
}
/**
 * Each file's characters, as read when it was added (null where they could not be): a face in several files (split by
 * script, as Fontsource gives them) says each file's (`unicodeRange`), else only one of them would be drawn.
 */
const ranges = new Map<string, readonly number[] | null>();
async function withRanges() {
  for (const n of splitFaces(draft.fontFiles)) {
    const file = draft.fontFiles[n]!;
    if (file.unicodeRange) continue;
    // One added before, in another sitting: read again.
    if (!ranges.has(file.file)) ranges.set(file.file, fontBytes.value[n] ? (await readFont(fontBytes.value[n]!))?.codePoints ?? null : null);
    const range = unicodeRangeOf(ranges.get(file.file) ?? []);
    if (range) draft.fontFiles[n] = { ...file, unicodeRange: range };
  }
}
/** Files chosen with the system's picker (0369), as many as are wanted. */
async function askFonts() {
  await addFonts((await props.pickFiles({ accept: FONT_TYPES, multiple: true })).map((f) => ({ name: f.name, path: '', data: f.data })));
}
/** A folder's files, where the device chooses folders (0369: `pick.folderFiles`). */
async function askFontFolder() {
  if (props.pickFolder) await addFonts((await props.pickFolder()).map((f) => ({ name: f.name, path: f.path ?? f.name, data: f.data })));
}
// Dropped: files, or a folder walked to its files.
const dropOver = ref(false);
const carriesFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
function dragOver(e: DragEvent) {
  if (!carriesFiles(e) || !fontsReady.value || adding.value) return;
  e.preventDefault();
  e.dataTransfer!.dropEffect = 'copy';
  dropOver.value = true;
}
function dropped(e: DragEvent) {
  dropOver.value = false;
  if (!carriesFiles(e) || !fontsReady.value || adding.value) return;
  e.preventDefault();
  // Taken now, while the drop goes on: whether each is a folder is known only meanwhile.
  const items = droppedItems(e.dataTransfer!.items);
  void droppedFiles(items).then((found) => addFonts(found.map((d) => ({ name: d.file.name, path: d.path, data: d.file }))));
}
/** A family taken out of the theme: its files, and its name from every list of a document's fonts. */
function removeFamily(family: string) {
  steps.apart();
  const gone = new Set(draft.fontFiles.flatMap((f, n) => (f.family.toLowerCase() === family.toLowerCase() ? [n] : [])));
  draft.fontFiles = draft.fontFiles.filter((_, n) => !gone.has(n));
  fontBytes.value = fontBytes.value.filter((_, n) => !gone.has(n));
  for (const f of ['serif', 'title', 'mono'] as const) if (draft.fonts[f] !== undefined) setFont(f, withoutFamily(draft.fonts[f]!, family));
  fontProblems.value = [];
  fontNotes.value = [];
}
/** Whether a family brought is in any of a document's lists: the theme check refuses one that is in none. */
const used = (family: string) => (['serif', 'title', 'mono'] as const).some((f) => fontNames(draft.fonts[f] ?? '').some((n) => n.toLowerCase() === family.toLowerCase()));
/** A family's styles, as people name them: "Regular, Italic, Bold", a variable font's weights "100–900". */
const stylesOf = (family: BroughtFamily) => family.styles.map(({ weight, italic }) => {
  const named = weight.includes(' ') ? S.variable(...(weight.split(' ').map(Number) as [number, number])) : (S.weights[weight] ?? weight);
  return italic ? (weight === '400' ? S.italic : S.withItalic(named)) : named;
}).join(', ');

// ── Sizes (0212, step 2): a document's text, the same in light and dark; Kuraa's own where none is given.
const sizeOf = (z: ThemeSize) => draft.sizes[z] ?? DEFAULT_SIZES[z];
function setSize(z: ThemeSize, n: number | null) {
  // Back to Kuraa's: a step of its own; a slider's moves, one step while it moves.
  if (n === null) steps.apart();
  if (n === null || !isSize(z, n)) delete draft.sizes[z];
  else draft.sizes[z] = n;
}

/** A document's Markdown marks shown, or not: a step of its own. */
function showMarks(on: boolean) {
  steps.apart();
  draft.marks = on;
}

// ── Readable: every pair the check compares, in the scheme being edited.
const checks = computed(() => legibility(theme.value, scheme.value));
const colours = computed(() => coloursOf(theme.value, scheme.value));
const unreadable = computed(() => checks.value.filter((x) => !x.ok));
/** Why it cannot be kept (the core's check, the same any theme passes): null where it can. */
const problem = computed(() => themeProblem(theme.value));
const saveProblem = ref<string | null>(null);

// ── Saved as it changes (0405): a moment after the last change, once it can be kept; at once as the editor is left
// (Done, the way back, Settings closed) or the page goes. Nothing is kept until something is changed, so a theme not
// of one's own becomes one only then. One save at a time, so a theme made anew is made once.
const SETTLE_MS = 400;
/** What was last kept (at first, what it started from): its theme as written, and its fonts' bytes. */
let keptText = '';
let keptFonts: ArrayBuffer[] = [];
const sameFonts = (a: readonly ArrayBuffer[], b: readonly ArrayBuffer[]) => a.length === b.length && a.every((x, n) => x === b[n]);
const differs = () => themeText(theme.value) !== keptText || !sameFonts(fontBytes.value, keptFonts);
/** Kept at least once while open. */
const saved = ref(false);
/** A save waiting for the changes to settle, or under way. */
const pending = ref(false);
let timer: ReturnType<typeof setTimeout> | null = null;
let running: Promise<void> | null = null;
// A theme made here (it started from none of one's own: New theme…, or a copy), forgotten once it is back where it
// started, by Revert or Undo (0409): as if nothing had been changed, the theme chosen before chosen again.
let startText = '';
let startFonts: ArrayBuffer[] = [];
const atStart = () => themeText(theme.value) === startText && sameFonts(fontBytes.value, startFonts);
/** A theme of one's own made here, not since forgotten. */
let made = false;
/** What is to be done now: the theme saved, the theme made here forgotten, or nothing. */
function wanted(): 'save' | 'forget' | null {
  if (!fontsReady.value) return null;
  if (!props.ctx.start.own && atStart()) return made ? 'forget' : null;
  return problem.value || !differs() ? null : 'save';
}

async function keep(): Promise<void> {
  while (running) await running;
  const want = wanted();
  if (!want) return;
  const t = theme.value;
  const fonts = fontBytes.value;
  running = (async () => {
    if (want === 'forget') {
      await props.ctx.forget();
      made = false;
      saved.value = false;
      keptText = startText;
      keptFonts = startFonts;
      saveProblem.value = null;
      return;
    }
    const r = await props.ctx.save(t, fonts);
    if ('problem' in r) {
      saveProblem.value = r.problem;
      return;
    }
    keptText = themeText(t);
    keptFonts = fonts;
    saveProblem.value = null;
    saved.value = true;
    if (!props.ctx.start.own) made = true;
  })().finally(() => (running = null));
  await running;
}
function settle() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!wanted()) {
    pending.value = !!running;
    return;
  }
  pending.value = true;
  timer = setTimeout(() => {
    timer = null;
    void keep().finally(() => (pending.value = !!timer || !!running));
  }, SETTLE_MS);
}
/** What waits, saved now. */
function flush() {
  if (!timer) return;
  clearTimeout(timer);
  timer = null;
  void keep();
}

// ── Undo, Redo, Revert (0405): the draft and its fonts' bytes after each step, from where it started.
interface State { draft: string; fonts: ArrayBuffer[] }
const steps = new Steps<State>((a, b) => a.draft === b.draft && sameFonts(a.fonts, b.fonts));
const stateNow = (): State => ({ draft: JSON.stringify(draft), fonts: fontBytes.value });
const canUndo = ref(false);
const canRedo = ref(false);
const canRevert = ref(false);
function stepsChanged() {
  canUndo.value = steps.canUndo;
  canRedo.value = steps.canRedo;
  const first = steps.first;
  canRevert.value = !!first && (first.draft !== JSON.stringify(draft) || !sameFonts(first.fonts, fontBytes.value));
}
/** A state shown again: the draft and its fonts as they were, what was half typed forgotten. */
function show(s: State) {
  const d = JSON.parse(s.draft) as Draft;
  for (const k of Object.keys(d) as (keyof Draft)[]) (draft as Record<keyof Draft, unknown>)[k] = d[k];
  fontBytes.value = s.fonts;
  for (const k of Object.keys(typed)) delete typed[k];
  naming.clear();
  fontProblems.value = [];
  fontNotes.value = [];
}
function undo() {
  const s = steps.undo();
  if (s) show(s);
  stepsChanged();
}
function redo() {
  const s = steps.redo();
  if (s) show(s);
  stepsChanged();
}
/** As it was when opened: a step of its own, so Undo brings the changes back. */
function revert() {
  const first = steps.first;
  if (!first) return;
  steps.apart();
  show(first);
}

/** Where it starts, once the fonts it brings are had (or known not to be): nothing kept until it changes from this. */
function begin() {
  keptText = startText = themeText(theme.value);
  keptFonts = startFonts = fontBytes.value;
  steps.start(stateNow());
  stepsChanged();
}
if (fontsReady.value) begin();
else watch(fontsReady, (ready) => ready && begin(), { once: true });
watch([() => JSON.stringify(draft), fontBytes], () => {
  if (!steps.started) return;
  steps.record(stateNow());
  stepsChanged();
  settle();
});

// ⌘Z and ⇧⌘Z in the editor, its fields included (its fields are parts of one theme, undone as one), or with nothing
// focused while it is shown; and the system's undo (Edit › Undo, a phone's shake), which asks by beforeinput.
const root = useTemplateRef<HTMLElement>('root');
const shown = () => !!root.value && root.value.getClientRects().length > 0;
function onKey(e: KeyboardEvent) {
  const asked = historyKey(e);
  if (!asked || e.defaultPrevented || !shown()) return;
  const t = e.target as Node | null;
  if (!(t && root.value!.contains(t)) && t !== document.body && t !== document.documentElement) return;
  e.preventDefault();
  if (asked === 'undo') undo();
  else redo();
}
function onBeforeInput(e: InputEvent) {
  if (e.inputType !== 'historyUndo' && e.inputType !== 'historyRedo') return;
  e.preventDefault();
  if (e.inputType === 'historyUndo') undo();
  else redo();
}
onMounted(() => {
  window.addEventListener('keydown', onKey);
  window.addEventListener('pagehide', flush);
});
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey);
  window.removeEventListener('pagehide', flush);
  flush();
});

/**
 * The theme saved to a file where the person says (0369: the desktop app asks where): its JSON, or where it brings
 * fonts a .zip of it with them beside it, as Add a theme from a file… and a host's package take it.
 */
function saveToFile() {
  const t = theme.value;
  const zipped = !!t.fontFiles?.length;
  const data = zipped
    ? zipSync({ 'theme.json': strToU8(themeText(t)), ...Object.fromEntries(t.fontFiles!.map((f, n) => [f.file, new Uint8Array(fontBytes.value[n]!)])) }, { level: 0 })
    : strToU8(themeText(t));
  void props.saveFile({ name: fileName(t, zipped ? 'zip' : 'json'), type: zipped ? 'application/zip' : 'application/json', data });
}
</script>

<template>
  <div ref="root" class="theme-editor" data-testid="theme-editor" @beforeinput="onBeforeInput">
    <div class="te-names">
      <label class="te-field">
        <span>{{ S.name }}</span>
        <input v-model="draft.label" type="text" maxlength="60" data-testid="theme-editor-name" />
      </label>
      <label class="te-field">
        <span>{{ S.about }}</span>
        <input v-model="draft.description" type="text" maxlength="200" data-testid="theme-editor-description" />
      </label>
    </div>

    <div class="te-scheme" role="radiogroup" :aria-label="S.scheme">
      <span class="te-scheme-label">{{ S.scheme }}</span>
      <button
        v-for="s in (['light', 'dark'] as const)"
        :key="s"
        type="button"
        role="radio"
        :aria-checked="scheme === s"
        :class="{ active: scheme === s }"
        :data-testid="`theme-editor-scheme-${s}`"
        @click="scheme = s"
      >{{ S[s] }}</button>
    </div>
    <p class="menu-facts">{{ S.schemeAbout }}</p>

    <fieldset v-for="g in GROUPS" :key="g.id" class="pref-group te-group" :data-testid="`theme-editor-group-${g.id}`">
      <legend>{{ S.groups[g.id] }}</legend>
      <div v-for="c in g.colours" :key="c" class="te-colour" :data-testid="`theme-editor-colour-${c}`">
        <span class="te-colour-name">{{ S.colours[c] }}</span>
        <input
          type="color"
          :value="longHex(shownOf(c))"
          :aria-label="S.colours[c]"
          :data-testid="`theme-editor-pick-${c}`"
          @input="pickColour(c, ($event.target as HTMLInputElement).value)"
        />
        <input
          type="text"
          class="te-hex"
          :class="{ bad: badColour(c), given: !!valueOf(c) }"
          :value="typed[key(c)] ?? valueOf(c) ?? ''"
          :placeholder="DEFAULT_COLOURS[scheme][c]"
          :title="badColour(c) ? S.notColour : valueOf(c) ? undefined : S.kuraas(DEFAULT_COLOURS[scheme][c])"
          :aria-label="S.colours[c]"
          :aria-invalid="badColour(c)"
          spellcheck="false"
          maxlength="7"
          :data-testid="`theme-editor-hex-${c}`"
          @input="typedColour(c, ($event.target as HTMLInputElement).value)"
          @blur="leftColour(c)"
        />
        <button
          type="button"
          class="te-reset"
          :disabled="!valueOf(c)"
          :title="S.resetAbout(S.colours[c])"
          :data-testid="`theme-editor-reset-${c}`"
          @click="resetColour(c)"
        >{{ S.reset }}</button>
      </div>
    </fieldset>

    <fieldset class="pref-group te-group" data-testid="theme-editor-fonts">
      <legend>{{ S.fontsLegend }}</legend>
      <p class="menu-facts">{{ S.fontsAbout }}</p>
      <div v-for="f in THEME_FONTS" :key="f" class="te-font">
        <label :for="`te-font-${f}`" class="te-colour-name">{{ S.fonts[f] }}</label>
        <div class="te-font-pick">
          <select
            :value="faceShown(f)"
            :aria-label="S.faceOf(S.fonts[f])"
            :data-testid="`theme-editor-face-${f}`"
            @change="chooseFace(f, ($event.target as HTMLSelectElement).value)"
          >
            <option v-if="f === 'title'" value="text">{{ S.titleAsText }}</option>
            <option v-if="f === 'font'" value="system">{{ S.systemFont }}</option>
            <optgroup v-if="f !== 'font' && families.length" :label="S.broughtGroup">
              <option v-for="x in families" :key="x.family" :value="BROUGHT + x.family">{{ x.family }}</option>
            </optgroup>
            <optgroup v-for="kind in KINDS[f]" :key="kind" :label="S.faceKinds[kind]">
              <option v-for="x in facesOf(kind)" :key="x.id" :value="x.id">{{ x.label }}</option>
            </optgroup>
            <option value="">{{ S.faceOther }}</option>
          </select>
          <input
            v-if="byName(f)"
            :id="`te-font-${f}`"
            type="text"
            :value="draft.fonts[f] ?? ''"
            :placeholder="f === 'title' ? S.titleAsText : DEFAULT_FONTS[f]"
            spellcheck="false"
            maxlength="200"
            :aria-invalid="!!draft.fonts[f]?.trim() && !isFont(draft.fonts[f]!.trim())"
            :data-testid="`theme-editor-font-${f}`"
            @input="setFont(f, ($event.target as HTMLInputElement).value)"
          />
        </div>
        <span class="te-sample" :style="{ fontFamily: f === 'font' ? fontShown(f) : withFontFiles(fontShown(f), draft.fontFiles) }">{{ S.sample[f] }}</span>
      </div>
      <!-- Fonts it brings (0212, step 3; 0407): by family, once, for any of a document's fonts; added from files, a
           folder, or dropped here. -->
      <div
        class="te-brought"
        :class="{ over: dropOver }"
        data-testid="theme-editor-brought"
        @dragover="dragOver"
        @dragleave="dropOver = false"
        @drop="dropped"
      >
        <div class="te-colour-name">{{ S.broughtLegend }}</div>
        <div class="te-brought-list">
          <ul v-if="families.length" class="te-families">
            <li v-for="(x, i) in families" :key="x.family" class="te-family" :data-testid="`theme-editor-family-${i}`">
              <span class="te-family-name" :style="{ fontFamily: `${withFontFiles(x.family.includes(' ') ? `'${x.family}'` : x.family, draft.fontFiles)}, var(--font)` }">{{ x.family }}</span>
              <span class="te-family-styles">{{ stylesOf(x) }}<template v-if="x.files.length > x.styles.length"> · {{ S.filesOf(x.files.length) }}</template><span v-if="!used(x.family)" class="te-family-unused" :title="S.notUsedAbout"> · {{ S.notUsed }}</span></span>
              <button type="button" class="te-reset" :title="S.removeFontAbout(x.family)" :data-testid="`theme-editor-remove-family-${i}`" @click="removeFamily(x.family)">{{ S.removeFont }}</button>
            </li>
          </ul>
          <p v-else class="menu-facts">{{ S.broughtAbout }}</p>
          <div class="te-brought-add">
            <button type="button" class="te-reset" :title="S.addFontsAbout" :disabled="!fontsReady || adding" data-testid="theme-editor-add-fonts" @click="askFonts">{{ S.addFonts }}</button>
            <button v-if="pickFolder" type="button" class="te-reset" :title="S.addFontFolderAbout" :disabled="!fontsReady || adding" data-testid="theme-editor-add-font-folder" @click="askFontFolder">{{ S.addFontFolder }}</button>
            <span class="menu-facts">{{ S.dropFonts }}</span>
          </div>
        </div>
      </div>
      <p v-for="(note, i) in fontNotes" :key="`n${i}`" class="menu-facts" data-testid="theme-editor-font-note">{{ note }}</p>
      <p v-for="(problem, i) in fontProblems" :key="`p${i}`" class="te-warn" role="alert" data-testid="theme-editor-font-problem">{{ problem }}</p>
      <p v-if="fontsMissing" class="te-warn" data-testid="theme-editor-fonts-missing">{{ S.fontsMissing }}</p>
    </fieldset>

    <fieldset class="pref-group te-group" data-testid="theme-editor-sizes">
      <legend>{{ S.sizesLegend }}</legend>
      <p class="menu-facts">{{ S.sizesAbout }}</p>
      <div v-for="(bounds, z) in THEME_SIZES" :key="z" class="te-size" :data-testid="`theme-editor-size-${z}`">
        <label :for="`te-size-${z}`" class="te-colour-name">{{ S.sizes[z] }}</label>
        <input
          :id="`te-size-${z}`"
          type="range"
          :min="bounds.least"
          :max="bounds.most"
          :step="bounds.step"
          :value="sizeOf(z)"
          :data-testid="`theme-editor-range-${z}`"
          @input="setSize(z, Number(($event.target as HTMLInputElement).value))"
        />
        <output :for="`te-size-${z}`" :class="{ given: draft.sizes[z] !== undefined }">{{ S.sizeShown[z](sizeOf(z)) }}</output>
        <button
          type="button"
          class="te-reset"
          :disabled="draft.sizes[z] === undefined"
          :title="S.resetAbout(S.sizes[z])"
          :data-testid="`theme-editor-reset-${z}`"
          @click="setSize(z, null)"
        >{{ S.reset }}</button>
      </div>
    </fieldset>

    <!-- A document's Markdown marks shown (0274, step 7): drawn by the page's CSS where the theme says so. -->
    <fieldset class="pref-group te-group" data-testid="theme-editor-marks">
      <legend>{{ S.marksLegend }}</legend>
      <label class="check">
        <input type="checkbox" :checked="draft.marks" data-testid="theme-editor-marks-shown" @change="showMarks(($event.target as HTMLInputElement).checked)" />
        <span>{{ S.marks }}</span>
      </label>
      <p class="menu-facts">{{ S.marksAbout }}</p>
    </fieldset>

    <fieldset class="pref-group te-group" data-testid="theme-editor-readable">
      <legend>{{ S.readable }}</legend>
      <p v-if="!unreadable.length" class="menu-facts" data-testid="theme-editor-readable-all">{{ S.readableAll(checks.length) }}</p>
      <template v-else>
        <p class="te-warn">{{ S.readableNot(unreadable.length) }}</p>
        <ul class="te-pairs" data-testid="theme-editor-unreadable">
          <li v-for="x in unreadable" :key="`${x.fore}/${x.back}`">
            <span class="te-pair" :style="{ color: colours[x.fore], background: colours[x.back] }">Aa</span>
            {{ S.pair(S.colours[x.fore], S.colours[x.back]) }}: {{ S.ratio(x.ratio, x.least) }}
          </li>
        </ul>
      </template>
    </fieldset>

    <!-- What it starts from is not said to be wrong (a new theme gives nothing yet): only once something is changed. -->
    <p v-if="(problem && canRevert) || saveProblem" class="te-warn" role="status" data-testid="theme-editor-problem">{{ S.notSaved(saveProblem ?? problem!, saved || !!ctx.start.own) }}</p>
    <p v-else class="menu-facts te-kept" role="status" data-testid="theme-editor-kept">{{ pending ? S.saving : saved ? S.saved : S.asYouGo }}</p>
    <div class="menu-actions">
      <button type="button" :disabled="!canUndo" :title="S.undoAbout" data-testid="theme-editor-undo" @click="undo">{{ S.undo }}</button>
      <button type="button" :disabled="!canRedo" :title="S.redoAbout" data-testid="theme-editor-redo" @click="redo">{{ S.redo }}</button>
      <button type="button" :disabled="!canRevert" :title="S.revertAbout" data-testid="theme-editor-revert" @click="revert">{{ S.revert }}</button>
      <span class="te-gap" />
      <button type="button" :disabled="!!problem || !fontsReady" :title="S.saveFileAbout" data-testid="theme-editor-save-file" @click="saveToFile">{{ S.saveFile }}</button>
    </div>
  </div>
</template>

<style scoped>
.theme-editor { display: grid; gap: var(--sp-10); min-width: 0; }
.te-names { display: grid; gap: var(--sp-8); }
.te-field { display: grid; gap: var(--sp-3); font-size: var(--fs-13); }
.te-field input { width: 100%; }
.te-scheme { display: flex; align-items: center; gap: var(--sp-6); flex-wrap: wrap; }
.te-scheme-label { font-weight: 600; margin-right: 4px; }
.te-group { gap: var(--sp-4); }
.te-colour { display: grid; grid-template-columns: minmax(0, 1fr) 34px 11ch auto; gap: var(--sp-6); align-items: center; font-size: var(--fs-13); }
.te-colour-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.te-colour input[type='color'] { width: 34px; height: 24px; padding: 0 var(--sp-2); border: 1px solid var(--border); border-radius: var(--r-5); background: var(--surface); cursor: pointer; }
.te-hex { font: 12.5px var(--mono); width: 100%; min-width: 0; padding: var(--sp-2) var(--sp-5); }
.te-hex:not(.given) { color: var(--muted); }
.te-hex.bad { outline: 2px solid var(--warn); outline-offset: -1px; }
.te-reset { font-size: var(--fs-12); padding: var(--sp-1) var(--sp-7); }
.te-font { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2fr); gap: var(--sp-2) var(--sp-8); align-items: center; font-size: var(--fs-13); }
.te-font-pick { display: grid; gap: var(--sp-2); min-width: 0; }
.te-font-pick select { width: 100%; min-width: 0; }
.te-font input { width: 100%; min-width: 0; font: 12.5px var(--mono); }
.te-font input[aria-invalid='true'] { outline: 2px solid var(--warn); outline-offset: -1px; }
.te-size { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr) 9ch auto; gap: var(--sp-6); align-items: center; font-size: var(--fs-13); }
.te-size input[type='range'] { width: 100%; min-width: 0; accent-color: var(--accent); }
.te-size output { font: 12.5px var(--mono); color: var(--muted); white-space: nowrap; }
.te-size output.given { color: var(--text); }
.te-brought { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2fr); gap: var(--sp-2) var(--sp-8); align-items: start; margin-top: var(--sp-4); padding: var(--sp-6) 0; font-size: var(--fs-13); border-radius: var(--r-5); }
.te-brought.over { outline: 2px dashed var(--accent); outline-offset: 2px; background: var(--accent-soft); }
.te-brought-list { display: grid; gap: var(--sp-6); min-width: 0; }
.te-families { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-4); }
.te-family { display: grid; grid-template-columns: minmax(0, auto) minmax(0, 1fr) auto; gap: var(--sp-8); align-items: baseline; }
.te-family-name { font-size: var(--fs-15); color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.te-family-styles { font-size: var(--fs-12_5); color: var(--muted); }
.te-family-unused { color: var(--warn); }
.te-brought-add { display: flex; flex-wrap: wrap; gap: var(--sp-4) var(--sp-8); align-items: center; }
.te-brought-add .menu-facts { margin: 0; }
.te-sample { grid-column: 2; font-size: var(--fs-15); color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.te-kept { margin: 0; }
.te-gap { flex: 1; }
.te-warn { margin: 0; font-size: var(--fs-13); color: var(--warn); overflow-wrap: anywhere; }
.te-pairs { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-4); font-size: var(--fs-13); }
.te-pair { display: inline-grid; place-items: center; width: 2.2em; border: 1px solid var(--border); border-radius: var(--r-4); font-weight: 600; margin-right: 6px; }
@media (max-width: 420px) {
  .te-colour { grid-template-columns: minmax(0, 1fr) 34px 11ch; }
  .te-reset { display: none; }
}
</style>
