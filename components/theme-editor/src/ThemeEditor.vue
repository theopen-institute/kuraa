<script setup lang="ts">
// The theme editor (0212): a theme's name, then in three sections (0555) its fonts, its sizes and spacing, and its
// colours for light and for dark, grouped as people think of them; the app shown in it as it is made (ctx.preview),
// in the scheme being edited; whether every pair the legibility check compares is readable, as it goes. Kept as one of the person's own as it changes (0405:
// ctx.save, checked again by the core), with Undo, Redo and Revert, or saved as a file. A colour or a scheme left as
// Kuraa's is not written into the theme.
// Based on a theme (0566): what it changes from that one marked, each value put back to that one's (Reset), all at once
// (Reset all), and another chosen, what was changed kept and the rest taken from it. The theme never names it: the core
// keeps it beside the theme (ctx.save's `base`).
import { strToU8, zipSync } from 'fflate';
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { droppedFiles, type PageDrag, type PickedFile, type PlatformFile, type ThemeEditorContext } from '@kuraa-writer/page-kit';
import { BUNDLED_FACES, DEFAULT_AXES, DEFAULT_COLOURS, DEFAULT_FONTS, FACE_FALLBACKS, DEFAULT_SIZES, DEFAULT_WEIGHTS, FONT_FILE_LIMITS, THEME_FONTS, THEME_SIZES, axesValue, coloursOf, offeredRange, fontNames, isFontFile, legibility, themeProblem, withFontFiles, type FaceAxis, type FaceKind, type ThemeColour, type ThemeFont, type ThemeSize } from '@kuraa-writer/theme-kit';
import { GROUPS, SIZE_GROUPS, changedFrom, draftOf, familiesOf, rebase, resetTo, fileName, fontFileFrom, fontsToAdd, isColour, isFont, isFontName, isSize, longHex, splitFaces, themeOf, themeText, unicodeRangeOf, withBroughtFirst, withoutFamily, type BroughtFamily, type Draft } from './model.js';
import { readFont } from './read.js';
import { Steps, historyKey } from './steps.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: ThemeEditorContext; drag: PageDrag; saveFile: (file: PlatformFile) => Promise<void>; pickFiles: (o: { accept?: string[]; multiple?: boolean }) => Promise<PickedFile[]>; pickFolder?: () => Promise<PickedFile[]> }>();

const draft = reactive(draftOf(props.ctx.start.theme));
/**
 * The scheme being edited: the one the page is in as it opens (0563), so it stays as it was until the other is picked;
 * from a core that does not say (before shell.theme-editor 1.2), the system's.
 */
const systemDark = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
const scheme = ref<'light' | 'dark'>(props.ctx.start.scheme ?? (systemDark ? 'dark' : 'light'));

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

// ── The theme it is based on (0566): Kuraa's own where the core says none (or, before shell.theme-editor 1.3, nothing).
const bases = props.ctx.bases ?? [];
const startBase = props.ctx.start.base ?? null;
/** Its base, gone (not among those offered): Kuraa's own compared in its place, said so, and kept unless another is chosen. */
const goneBase = startBase && !bases.some((b) => b.key === startBase.key) ? startBase : null;
const baseKey = ref(startBase?.key ?? '');
const KURAAS = draftOf({ label: S.kuraasOwn });
/** The bases had so far, by key, as drafts, with a way to their fonts. */
const had = new Map<string, { draft: Draft; fonts: () => Promise<ArrayBuffer[]> }>([['', { draft: KURAAS, fonts: () => Promise.resolve([]) }]]);
async function baseFor(key: string) {
  if (had.has(key)) return had.get(key)!;
  const got = await props.ctx.base?.(key).catch(() => null);
  if (!got) return null;
  const b = { draft: draftOf(got.theme), fonts: got.fonts };
  had.set(key, b);
  return b;
}
/** The base's values, as a draft: what is shown changed from, and put back to. */
const baseDraft = shallowRef<Draft>(KURAAS);
if (!goneBase && baseKey.value) {
  const key = baseKey.value;
  void baseFor(key).then((b) => {
    if (b && baseKey.value === key) baseDraft.value = b.draft;
  });
}
const baseLabel = computed(() => (goneBase && baseKey.value === goneBase.key ? S.kuraasOwn : (bases.find((b) => b.key === baseKey.value)?.label ?? S.kuraasOwn)));
/** The bases offered, in the groups the chooser lists them in, in its order. */
const baseGroups = computed(() => {
  const out: { label: string | undefined; items: typeof bases }[] = [];
  for (const b of bases) {
    let g = out.find((x) => x.label === b.group);
    if (!g) out.push((g = { label: b.group, items: [] }));
    g.items.push(b);
  }
  return out;
});
/** The values it changes from its base, by key (`light:bg`, `font:serif`, `size:doc-text`, `axes:serif`, `marks`). */
const changed = computed(() => changedFrom(draft, baseDraft.value));
const isChanged = (k: string) => changed.value.has(k);
/** A draft shown in place of the one being edited: what was half typed forgotten. */
function assign(d: Draft) {
  for (const k of Object.keys(d) as (keyof Draft)[]) (draft as Record<keyof Draft, unknown>)[k] = d[k];
  for (const k of Object.keys(typed)) delete typed[k];
  naming.clear();
  fontProblems.value = [];
  fontNotes.value = [];
}
/** The fonts a base brings, or null where they are not to be had (it is taken without them). */
const fontsOfBase = async (b: { draft: Draft; fonts: () => Promise<ArrayBuffer[]> }) => (b.draft.fontFiles.length ? b.fonts().catch(() => null) : []);
/** Another base chosen: what it changes from the one before kept, every other value the new one's. A step of its own. */
async function chooseBase(key: string) {
  const to = await baseFor(key);
  if (!to) return;
  const bytes = await fontsOfBase(to);
  steps.apart();
  const r = rebase(draft, fontBytes.value, baseDraft.value, bytes ? to.draft : { ...to.draft, fontFiles: [] }, bytes ?? []);
  baseKey.value = key;
  baseDraft.value = to.draft;
  assign(r.draft);
  fontBytes.value = r.fonts;
}
/** Every value its base's again (its name and description its own): a step of its own. */
async function resetAll() {
  const b = goneBase && baseKey.value === goneBase.key ? had.get('')! : await baseFor(baseKey.value);
  if (!b) return;
  const bytes = await fontsOfBase(b);
  steps.apart();
  const r = rebase(draft, fontBytes.value, draft, bytes ? b.draft : { ...b.draft, fontFiles: [] }, bytes ?? []);
  assign(r.draft);
  fontBytes.value = r.fonts;
}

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
/** A colour back to its base's (0566): a step of its own to undo. */
function resetColour(c: ThemeColour) {
  steps.apart();
  resetTo(draft, baseDraft.value, key(c));
  delete typed[key(c)];
}
const badColour = (c: ThemeColour) => typed[key(c)] !== undefined && typed[key(c)]!.trim() !== '' && !isColour(typed[key(c)]!.trim());
function leftColour(c: ThemeColour) {
  if (!badColour(c)) delete typed[key(c)];
}

// ── Fonts: by name, each shown in itself where it is a list of names.
/** A title that follows the text's face (0567): the theme names one for its text and none for its title. */
const titleAsText = () => !draft.fonts.title?.trim() && !!draft.fonts.serif?.trim();
const fontShown = (f: ThemeFont): string => {
  const v = draft.fonts[f]?.trim();
  if (v && isFont(v)) return v;
  return f === 'title' && titleAsText() ? fontShown('serif') : DEFAULT_FONTS[f];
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
  // A title the theme does not give, where it gives the text's: the text's (0567; else Kuraa Default's, Literata).
  if (f === 'title' && titleAsText()) return 'text';
  // The app's own words in the system's face, written out (0567: given none, they are in Kuraa Default's, Inter).
  if (f === 'font' && fontNames(draft.fonts.font ?? '')[0]?.toLowerCase() === 'system-ui') return 'system';
  const first = fontNames(fontShown(f))[0]?.toLowerCase();
  const family = f !== 'font' ? familyNames.value.find((x) => x.toLowerCase() === first) : undefined;
  if (family) return BROUGHT + family;
  // One family may be offered under two names (Recursive and Recursive Mono, 0561): the one whose settings it has.
  const faces = BUNDLED_FACES.filter((x) => x.family.toLowerCase() === first && KINDS[f].includes(x.kind));
  const face = faces.find((x) => x.preset && Object.entries(x.preset).every(([tag, n]) => axisOf(f, tag) === n)) ?? faces[0];
  return face?.id ?? '';
}
/** Fonts whose list is being written by hand: chosen so, or none of what the list offers. */
const naming = reactive(new Set<ThemeFont>());
const byName = (f: ThemeFont) => naming.has(f) || faceShown(f) === '';
/** A list to put a brought font first in: the font's own, or (a title the theme does not give) the text's. */
const listOf = (f: 'serif' | 'title' | 'mono') => draft.fonts[f] ?? (f === 'title' && titleAsText() ? draft.fonts.serif! : DEFAULT_FONTS[f]);
function chooseFace(f: ThemeFont, id: string) {
  steps.apart();
  if (id === '') return void naming.add(f);
  naming.delete(f);
  // Another face, another face's axes: its own settings, or none (0561).
  const face = BUNDLED_FACES.find((x) => x.id === id);
  if (face?.preset) draft.axes[f] = { ...face.preset };
  else delete draft.axes[f];
  // The title as the text: none given, where the theme gives the text's; else the text's own written out, with its axes.
  if (id === 'text') {
    if (draft.fonts.serif?.trim()) return setFont(f, '');
    if (DEFAULT_AXES.serif) draft.axes.title = Object.fromEntries(Object.entries(DEFAULT_AXES.serif).filter(([tag]) => tag !== 'wght'));
    return setFont(f, DEFAULT_FONTS.serif);
  }
  // The system's face for the app's own words, written out (0567).
  if (id === 'system') return setFont(f, FACE_FALLBACKS.sans);
  if (id.startsWith(BROUGHT) && f !== 'font') return setFont(f, withBroughtFirst(listOf(f), id.slice(BROUGHT.length), familyNames.value));
  if (face) setFont(f, face.stack);
}

/** A font, with its axes, back to its base's (0566): a step of its own. */
function resetFont(f: ThemeFont) {
  steps.apart();
  naming.delete(f);
  resetTo(draft, baseDraft.value, `font:${f}`);
  resetTo(draft, baseDraft.value, `axes:${f}`);
}

// ── A variable face's axes (0561): for one of Kuraa's faces chosen, its axes, each a slider as a size is; the weight
// of a document's fonts alone, as the interface's weights are its own. Within the face's own bounds; the weight offered
// where text still reads well and bold stays bolder (300 to 700; headings 400 and up).
/** The face of Kuraa's chosen for a font, if any. */
const faceFor = (f: ThemeFont) => BUNDLED_FACES.find((x) => x.id === faceShown(f));
const axesFor = (f: ThemeFont): readonly FaceAxis[] => (faceFor(f)?.axes ?? []).filter((a) => a.tag !== 'wght' || f !== 'font');
/** An axis where the theme sets none: Kuraa Default's own face's setting where the font is left as its (0567), else the face's own. */
const axisDefault = (f: ThemeFont, tag: string): number => {
  const kuraas = !draft.fonts[f]?.trim() && !(f === 'title' && titleAsText()) ? DEFAULT_AXES[f]?.[tag] : undefined;
  if (kuraas !== undefined) return kuraas;
  return tag === 'wght' && f !== 'font' ? DEFAULT_WEIGHTS[f] : BUNDLED_FACES.flatMap((x) => x.axes ?? []).find((a) => a.tag === tag)?.default ?? 0;
};
/** An axis's value for a font: the theme's, else the face's own. */
const axisOf = (f: ThemeFont, tag: string): number => draft.axes[f]?.[tag] ?? axisDefault(f, tag);
function axisRange(f: ThemeFont, a: FaceAxis): [number, number] {
  if (a.tag !== 'wght') return [a.least, a.most];
  return f === 'title' ? [Math.max(a.least, 400), a.most] : [Math.max(a.least, 300), Math.min(a.most, 700)];
}
/** An axis set otherwise than its base sets it (0566). */
const axisChanged = (f: ThemeFont, tag: string) => draft.axes[f]?.[tag] !== baseDraft.value.axes[f]?.[tag];
/** An axis set (null: back to its base's, 0566, a step of its own). */
function setAxis(f: ThemeFont, tag: string, n: number | null) {
  if (n === null) steps.apart();
  const set = { ...draft.axes[f] };
  const back = n === null ? baseDraft.value.axes[f]?.[tag] : n;
  if (back === undefined) delete set[tag];
  else set[tag] = back;
  if (Object.keys(set).length) draft.axes[f] = set;
  else delete draft.axes[f];
}
/** A font's sample drawn with its axes, as the page will draw it. */
function sampleStyle(f: ThemeFont): Record<string, string> {
  // Kuraa Default's own settings where the font is left as its (0567).
  const { settings, weight } = axesValue(draft.axes[f] ?? (!draft.fonts[f]?.trim() && !(f === 'title' && titleAsText()) ? DEFAULT_AXES[f] : undefined));
  return { fontFamily: f === 'font' ? fontShown(f) : withFontFiles(fontShown(f), draft.fontFiles), fontVariationSettings: settings, fontWeight: String(f === 'font' ? 400 : weight ?? DEFAULT_WEIGHTS[f]) };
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
// Dropped: files, or a folder walked to its files, taken through the page's drags (`ctx.drag`, 0426 H4), which read
// them while the drop goes on, as `droppedItems` does.
const dropOver = ref(false);
const brought = useTemplateRef<HTMLElement>('brought');
let stopDrop = () => {};
onMounted(() => {
  stopDrop = props.drag.target(brought.value!, {
    outside: true,
    accepts: (d) => d.outside && fontsReady.value && !adding.value,
    effect: 'copy',
    over: (where) => (dropOver.value = where !== null),
    drop: (d) => void droppedFiles(d.items).then((found) => addFonts(found.map((f) => ({ name: f.file.name, path: f.path, data: f.file })))),
  });
});
onBeforeUnmount(() => stopDrop());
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
/** Whether a family brought is in any of a document's lists: one in none is kept, marked so, and not loaded (0556). */
const used = (family: string) => (['serif', 'title', 'mono'] as const).some((f) => fontNames(draft.fonts[f] ?? '').some((n) => n.toLowerCase() === family.toLowerCase()));
/** A family's styles, as people name them: "Regular, Italic, Bold", a variable font's weights "100–900". */
const stylesOf = (family: BroughtFamily) => family.styles.map(({ weight, italic }) => {
  const named = weight.includes(' ') ? S.variable(...(weight.split(' ').map(Number) as [number, number])) : (S.weights[weight] ?? weight);
  return italic ? (weight === '400' ? S.italic : S.withItalic(named)) : named;
}).join(', ');

// ── Sizes (0212, step 2): a document's text, the same in light and dark; Kuraa's own where none is given.
const sizeOf = (z: ThemeSize) => draft.sizes[z] ?? DEFAULT_SIZES[z];
function setSize(z: ThemeSize, n: number | null) {
  // Back to its base's (0566): a step of its own; a slider's moves, one step while it moves.
  if (n === null) {
    steps.apart();
    resetTo(draft, baseDraft.value, `size:${z}`);
  } else if (!isSize(z, n)) delete draft.sizes[z];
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
/**
 * Why it cannot be in use (the core's check, the same any theme passes): null where it can. Kept all the same where
 * only its colours cannot be read (0559): those held back as its draft, the app in the colours it could read meanwhile.
 */
const problem = computed(() => themeProblem(theme.value));
/** Why the last save was refused, where it was (the theme's store not reached, say): tried again after a while. */
const saveProblem = ref<string | null>(null);

// ── Saved as it changes (0405): a moment after the last change, whatever it is (0559: colours that cannot be read held
// back by the core as a draft); at once as the editor is left (Done, the way back, Settings closed) or the page goes.
// Nothing is kept until something is changed, so a theme not of one's own becomes one only then. One save at a time,
// so a theme made anew is made once. A save refused but for the check is tried again after a while.
const SETTLE_MS = 400;
const RETRY_MS = 3000;
let retry: ReturnType<typeof setTimeout> | null = null;
/** The editor left: nothing tried again after. */
let left = false;
/** What was last kept (at first, what it started from): its theme as written, and its fonts' bytes. */
let keptText = '';
let keptFonts: ArrayBuffer[] = [];
/** The base kept with it last (at first, the one it started on, 0566). */
let keptBase = baseKey.value;
const sameFonts = (a: readonly ArrayBuffer[], b: readonly ArrayBuffer[]) => a.length === b.length && a.every((x, n) => x === b[n]);
const differs = () => themeText(theme.value) !== keptText || !sameFonts(fontBytes.value, keptFonts) || baseKey.value !== keptBase;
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
const atStart = () => themeText(theme.value) === startText && sameFonts(fontBytes.value, startFonts) && baseKey.value === (startBase?.key ?? '');
/** A theme of one's own made here, not since forgotten. */
let made = false;
/** What is to be done now: the theme saved, the theme made here forgotten, or nothing. */
function wanted(): 'save' | 'forget' | null {
  if (!fontsReady.value) return null;
  if (!props.ctx.start.own && atStart()) return made ? 'forget' : null;
  return differs() ? 'save' : null;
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
      keptBase = startBase?.key ?? '';
      saveProblem.value = null;
      return;
    }
    const base = baseKey.value;
    const r = await props.ctx.save(t, fonts, base);
    if ('problem' in r) {
      saveProblem.value = r.problem;
      // Not the check's word (which a change answers): the store not reached, say. Tried again while open.
      if (r.problem !== themeProblem(t) && !left) retry = setTimeout(() => ((retry = null), settle()), RETRY_MS);
      return;
    }
    keptText = themeText(t);
    keptFonts = fonts;
    keptBase = base;
    saveProblem.value = null;
    saved.value = true;
    if (!props.ctx.start.own) made = true;
  })().finally(() => (running = null));
  await running;
}
function settle() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (retry) clearTimeout(retry);
  retry = null;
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
/** What waits (or waits to be tried again), saved now. */
function flush() {
  if (!timer && !retry) return;
  if (timer) clearTimeout(timer);
  if (retry) clearTimeout(retry);
  timer = null;
  retry = null;
  void keep();
}

// ── Undo, Redo, Revert (0405): the draft and its fonts' bytes after each step, from where it started.
interface State { draft: string; fonts: ArrayBuffer[]; base: string }
const steps = new Steps<State>((a, b) => a.draft === b.draft && sameFonts(a.fonts, b.fonts) && a.base === b.base);
const stateNow = (): State => ({ draft: JSON.stringify(draft), fonts: fontBytes.value, base: baseKey.value });
const canUndo = ref(false);
const canRedo = ref(false);
const canRevert = ref(false);
function stepsChanged() {
  canUndo.value = steps.canUndo;
  canRedo.value = steps.canRedo;
  const first = steps.first;
  canRevert.value = !!first && (first.draft !== JSON.stringify(draft) || !sameFonts(first.fonts, fontBytes.value) || first.base !== baseKey.value);
}
/**
 * Changes it cannot keep, and why: what "Not saved yet" says below. The core told as it changes, so that Settings' Done
 * says so rather than leaving without them (0557); none once the editor is gone.
 */
const unsavedWhy = computed(() => saveProblem.value);
/**
 * Why what is shown is not in use (0559): a scheme too hard to read, kept as a draft as it changes, said so. Not for a
 * theme refused for anything else, which is not saved at all (a new theme before its first colour, say).
 */
const hardToRead = computed(() => (['light', 'dark'] as const).some((s) => theme.value[s] !== undefined && legibility(theme.value, s).some((x) => !x.ok)));
const heldWhy = computed(() => (saveProblem.value || !hardToRead.value ? null : problem.value));
watch(unsavedWhy, (why) => props.ctx.unsaved?.(why), { immediate: true });
onBeforeUnmount(() => props.ctx.unsaved?.(null));
/** A state shown again: the draft, its fonts and its base as they were, what was half typed forgotten. */
function show(s: State) {
  baseKey.value = s.base;
  baseDraft.value = (goneBase && s.base === goneBase.key ? null : had.get(s.base)?.draft) ?? KURAAS;
  assign(JSON.parse(s.draft) as Draft);
  fontBytes.value = s.fonts;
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
watch([() => JSON.stringify(draft), fontBytes, baseKey], () => {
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
  left = true;
});

/**
 * The theme saved to a file where the person says (0369: the desktop app asks where): its JSON, or where it brings
 * fonts a .zip of it with them beside it, as New theme…'s file and a host's package take it.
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
  <div ref="root" class="theme-editor-panel" data-testid="theme-editor" @beforeinput="onBeforeInput">
    <!-- Each part a card (0560), as Settings draws its own: its name, then the fonts, sizes and spacing, colours, and
         Markdown, as a theme is made from its type out; what it does with them all at the foot, under the cards. -->
    <div class="pref-card theme-editor-names" data-testid="theme-editor-section-names">
      <label class="theme-editor-field">
        <span>{{ S.name }}</span>
        <input v-model="draft.label" type="text" maxlength="60" data-testid="theme-editor-name" />
      </label>
      <label class="theme-editor-field">
        <span>{{ S.about }}</span>
        <input v-model="draft.description" type="text" maxlength="200" data-testid="theme-editor-description" />
      </label>
      <!-- Based on (0566): what it changes from, said, and put back all at once. -->
      <div v-if="bases.length" class="theme-editor-field" data-testid="theme-editor-based">
        <label for="te-base">{{ S.basedOn }}</label>
        <select id="te-base" :value="baseKey" data-testid="theme-editor-base" @change="chooseBase(($event.target as HTMLSelectElement).value)">
          <option v-if="goneBase" :value="goneBase.key" disabled>{{ S.baseGone(goneBase.label) }}</option>
          <template v-for="g in baseGroups" :key="g.label ?? ''">
            <optgroup v-if="g.label" :label="g.label">
              <option v-for="b in g.items" :key="b.key" :value="b.key">{{ b.label }}</option>
            </optgroup>
            <template v-else>
              <option v-for="b in g.items" :key="b.key" :value="b.key">{{ b.label }}</option>
            </template>
          </template>
        </select>
        <p class="menu-facts theme-editor-changes">
          <span data-testid="theme-editor-changes">{{ S.changes(changed.size, baseLabel) }}</span>
          <button type="button" class="theme-editor-reset" :disabled="!changed.size" :title="S.resetAllAbout(baseLabel)" data-testid="theme-editor-reset-all" @click="resetAll">{{ S.resetAll }}</button>
        </p>
        <p v-if="!ctx.start.own && !saved" class="menu-facts" data-testid="theme-editor-not-yours">{{ S.notYours(startBase?.label ?? S.kuraasOwn) }}</p>
        <p v-if="goneBase && baseKey === goneBase.key" class="menu-facts" data-testid="theme-editor-base-gone">{{ S.baseGoneAbout(goneBase.label) }}</p>
      </div>
    </div>

    <section class="pref-card theme-editor-section" aria-labelledby="te-section-fonts" data-testid="theme-editor-section-fonts">
      <h3 id="te-section-fonts" class="theme-editor-heading">{{ S.sections.fonts }}</h3>
      <fieldset class="pref-group theme-editor-group" data-testid="theme-editor-fonts">
        <legend>{{ S.fontsUsed }}</legend>
        <p class="menu-facts">{{ S.fontsAbout }}</p>
        <div v-for="f in THEME_FONTS" :key="f" class="theme-editor-font">
          <label :for="`te-font-${f}`" class="theme-editor-colour-name">{{ S.fonts[f] }}</label>
          <div class="theme-editor-font-pick">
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
            <button
              type="button"
              class="theme-editor-reset"
              :disabled="!isChanged(`font:${f}`) && !isChanged(`axes:${f}`)"
              :title="S.resetAbout(S.fonts[f], baseLabel)"
              :data-testid="`theme-editor-font-reset-${f}`"
              @click="resetFont(f)"
            >{{ S.reset }}</button>
            <input
              v-if="byName(f)"
              :id="`te-font-${f}`"
              type="text"
              :value="draft.fonts[f] ?? ''"
              :placeholder="f === 'title' && titleAsText() ? S.titleAsText : DEFAULT_FONTS[f]"
              spellcheck="false"
              maxlength="200"
              :aria-invalid="!!draft.fonts[f]?.trim() && !isFont(draft.fonts[f]!.trim())"
              :data-testid="`theme-editor-font-${f}`"
              @input="setFont(f, ($event.target as HTMLInputElement).value)"
            />
          </div>
          <span class="theme-editor-sample" :style="sampleStyle(f)" :data-testid="`theme-editor-sample-${f}`">{{ S.sample[f] }}</span>
          <!-- A variable face's axes (0561): its weight, and its own (Recursive's casual, cursive and monospace). -->
          <div v-if="axesFor(f).length" class="theme-editor-axes" role="group" :aria-label="S.axes(S.fonts[f])" :data-testid="`theme-editor-axes-${f}`">
            <div v-for="a in axesFor(f)" :key="a.tag" class="theme-editor-size" :data-testid="`theme-editor-axis-${f}-${a.tag}`">
              <label :for="`te-axis-${f}-${a.tag}`" class="theme-editor-colour-name">{{ S.axisNames[a.tag] ?? a.tag }}</label>
              <input
                :id="`te-axis-${f}-${a.tag}`"
                type="range"
                :min="axisRange(f, a)[0]"
                :max="axisRange(f, a)[1]"
                :step="a.step"
                :value="axisOf(f, a.tag)"
                :title="S.axisAbout(S.axisNames[a.tag] ?? a.tag)"
                :data-testid="`theme-editor-axis-range-${f}-${a.tag}`"
                @input="setAxis(f, a.tag, Number(($event.target as HTMLInputElement).value))"
                @dblclick="setAxis(f, a.tag, null)"
              />
              <output :for="`te-axis-${f}-${a.tag}`" :class="{ 'theme-editor-given': axisChanged(f, a.tag) }">{{ S.axisShown[a.tag]?.(axisOf(f, a.tag)) ?? axisOf(f, a.tag) }}</output>
              <button
                type="button"
                class="theme-editor-reset"
                :disabled="!axisChanged(f, a.tag)"
                :title="S.resetAbout(S.axisNames[a.tag] ?? a.tag, baseLabel)"
                :data-testid="`theme-editor-axis-reset-${f}-${a.tag}`"
                @click="setAxis(f, a.tag, null)"
              >{{ S.reset }}</button>
            </div>
          </div>
        </div>
      </fieldset>

      <!-- Fonts it brings (0212, step 3; 0407): by family, once, for any of a document's fonts; added from files, a
           folder, or dropped here. -->
      <fieldset class="pref-group theme-editor-group" data-testid="theme-editor-fonts-brought">
        <legend>{{ S.broughtLegend }}</legend>
        <div
          ref="brought"
          class="theme-editor-brought"
          :class="{ 'theme-editor-over': dropOver }"
          data-testid="theme-editor-brought"
        >
          <div class="theme-editor-brought-list">
            <ul v-if="families.length" class="theme-editor-families">
              <li v-for="(x, i) in families" :key="x.family" class="theme-editor-family" :data-testid="`theme-editor-family-${i}`">
                <span class="theme-editor-family-name" :style="{ fontFamily: `${withFontFiles(x.family.includes(' ') ? `'${x.family}'` : x.family, draft.fontFiles)}, var(--font)` }">{{ x.family }}</span>
                <span class="theme-editor-family-styles">{{ stylesOf(x) }}<template v-if="x.files.length > x.styles.length"> · {{ S.filesOf(x.files.length) }}</template><span v-if="!used(x.family)" class="theme-editor-family-unused" :title="S.notUsedAbout"> · {{ S.notUsed }}</span></span>
                <button type="button" class="theme-editor-reset" :title="S.removeFontAbout(x.family)" :data-testid="`theme-editor-remove-family-${i}`" @click="removeFamily(x.family)">{{ S.removeFont }}</button>
              </li>
            </ul>
            <p v-else class="menu-facts">{{ S.broughtAbout }}</p>
            <div class="theme-editor-brought-add">
              <button type="button" class="theme-editor-reset" :title="S.addFontsAbout" :disabled="!fontsReady || adding" data-testid="theme-editor-add-fonts" @click="askFonts">{{ S.addFonts }}</button>
              <button v-if="pickFolder" type="button" class="theme-editor-reset" :title="S.addFontFolderAbout" :disabled="!fontsReady || adding" data-testid="theme-editor-add-font-folder" @click="askFontFolder">{{ S.addFontFolder }}</button>
              <span class="menu-facts">{{ S.dropFonts }}</span>
            </div>
          </div>
        </div>
        <p v-for="(note, i) in fontNotes" :key="`n${i}`" class="menu-facts" data-testid="theme-editor-font-note">{{ note }}</p>
        <p v-for="(problem, i) in fontProblems" :key="`p${i}`" class="theme-editor-warn" role="alert" data-testid="theme-editor-font-problem">{{ problem }}</p>
        <p v-if="fontsMissing" class="theme-editor-warn" data-testid="theme-editor-fonts-missing">{{ S.fontsMissing }}</p>
      </fieldset>

    </section>

    <section class="pref-card theme-editor-section" aria-labelledby="te-section-sizes" data-testid="theme-editor-section-sizes">
      <h3 id="te-section-sizes" class="theme-editor-heading">{{ S.sections.sizes }}</h3>
      <!-- A document's sizes and the interface's apart, so that the app's (the sidebar's text) are not taken for a document's. -->
      <fieldset v-for="group in SIZE_GROUPS" :key="group.id" class="pref-group theme-editor-group" :data-testid="`theme-editor-sizes-${group.id}`">
        <legend>{{ S.sizeGroups[group.id] }}</legend>
        <p class="menu-facts">{{ S.sizeGroupsAbout[group.id] }}</p>
        <div v-for="z in group.sizes" :key="z" class="theme-editor-size" :data-testid="`theme-editor-size-${z}`">
          <label :for="`te-size-${z}`" class="theme-editor-colour-name">{{ S.sizes[z] }}</label>
          <input
            :id="`te-size-${z}`"
            type="range"
            :min="offeredRange(z)[0]"
            :max="offeredRange(z)[1]"
            :step="THEME_SIZES[z].step"
            :value="sizeOf(z)"
            :title="S.sizeAbout(S.sizes[z], baseLabel)"
            :data-testid="`theme-editor-range-${z}`"
            @input="setSize(z, Number(($event.target as HTMLInputElement).value))"
            @dblclick="setSize(z, null)"
          />
          <output :for="`te-size-${z}`" :class="{ 'theme-editor-given': isChanged(`size:${z}`) }">{{ S.sizeShown[z](sizeOf(z)) }}</output>
          <button
            type="button"
            class="theme-editor-reset"
            :disabled="!isChanged(`size:${z}`)"
            :title="S.resetAbout(S.sizes[z], baseLabel)"
            :data-testid="`theme-editor-reset-${z}`"
            @click="setSize(z, null)"
          >{{ S.reset }}</button>
        </div>
      </fieldset>
    </section>

    <section class="pref-card theme-editor-section" aria-labelledby="te-section-colours" data-testid="theme-editor-section-colours">
      <h3 id="te-section-colours" class="theme-editor-heading">{{ S.sections.colours }}</h3>
      <div class="theme-editor-scheme" role="radiogroup" :aria-label="S.scheme">
        <span class="theme-editor-scheme-label">{{ S.scheme }}</span>
        <button
          v-for="s in (['light', 'dark'] as const)"
          :key="s"
          type="button"
          role="radio"
          :aria-checked="scheme === s"
          :class="{ 'theme-editor-active': scheme === s }"
          :data-testid="`theme-editor-scheme-${s}`"
          @click="scheme = s"
        >{{ S[s] }}</button>
      </div>
      <p class="menu-facts">{{ S.schemeAbout }}</p>

      <fieldset v-for="g in GROUPS" :key="g.id" class="pref-group theme-editor-group" :data-testid="`theme-editor-group-${g.id}`">
        <legend>{{ S.groups[g.id] }}</legend>
        <div v-for="c in g.colours" :key="c" class="theme-editor-colour" :data-testid="`theme-editor-colour-${c}`">
          <span class="theme-editor-colour-name">{{ S.colours[c] }}</span>
          <input
            type="color"
            :value="longHex(shownOf(c))"
            :aria-label="S.colours[c]"
            :data-testid="`theme-editor-pick-${c}`"
            @input="pickColour(c, ($event.target as HTMLInputElement).value)"
          />
          <input
            type="text"
            class="theme-editor-hex"
            :class="{ 'theme-editor-bad': badColour(c), 'theme-editor-given': isChanged(key(c)) }"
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
            class="theme-editor-reset"
            :disabled="!isChanged(key(c))"
            :title="S.resetAbout(S.colours[c], baseLabel)"
            :data-testid="`theme-editor-reset-${c}`"
            @click="resetColour(c)"
          >{{ S.reset }}</button>
        </div>
      </fieldset>

      <fieldset class="pref-group theme-editor-group" data-testid="theme-editor-readable">
        <legend>{{ S.readable }}</legend>
        <p v-if="!unreadable.length" class="menu-facts" data-testid="theme-editor-readable-all">{{ S.readableAll(checks.length) }}</p>
        <template v-else>
          <p class="theme-editor-warn">{{ S.readableNot(unreadable.length) }}</p>
          <ul class="theme-editor-pairs" data-testid="theme-editor-unreadable">
            <li v-for="x in unreadable" :key="`${x.fore}/${x.back}`">
              <span class="theme-editor-pair" :style="{ color: colours[x.fore], backgroundColor: colours[x.back] }">Aa</span>
              {{ S.pair(S.colours[x.fore], S.colours[x.back]) }}: {{ S.ratio(x.ratio, x.least) }}
            </li>
          </ul>
        </template>
      </fieldset>
    </section>

    <!-- A document's Markdown marks shown (0274, step 7): drawn by the page's CSS where the theme says so; last, a
         section of its own, as it is neither a font, a size nor a colour (0560). -->
    <section class="pref-card theme-editor-section" aria-labelledby="te-section-markdown" data-testid="theme-editor-marks">
      <h3 id="te-section-markdown" class="theme-editor-heading">{{ S.sections.markdown }}</h3>
      <label class="pref-check">
        <input type="checkbox" :checked="draft.marks" data-testid="theme-editor-marks-shown" @change="showMarks(($event.target as HTMLInputElement).checked)" />
        <span>{{ S.marks }}</span>
      </label>
      <p class="menu-facts">{{ S.marksAbout }}</p>
    </section>

    <!-- A save refused, and why; else colours that cannot be read, kept as a draft (0559), as from a draft it starts from. -->
    <p v-if="unsavedWhy" class="theme-editor-warn" role="status" data-testid="theme-editor-problem">{{ S.notSaved(unsavedWhy, saved || !!ctx.start.own) }}</p>
    <p v-else-if="heldWhy" class="theme-editor-warn" role="status" data-testid="theme-editor-held">{{ S.held(heldWhy) }}</p>
    <p v-else class="menu-facts theme-editor-kept" role="status" data-testid="theme-editor-kept">{{ pending ? S.saving : saved ? S.saved : S.asYouGo }}</p>
    <div class="menu-actions">
      <button type="button" :disabled="!canUndo" :title="S.undoAbout" data-testid="theme-editor-undo" @click="undo">{{ S.undo }}</button>
      <button type="button" :disabled="!canRedo" :title="S.redoAbout" data-testid="theme-editor-redo" @click="redo">{{ S.redo }}</button>
      <button type="button" :disabled="!canRevert" :title="S.revertAbout" data-testid="theme-editor-revert" @click="revert">{{ S.revert }}</button>
      <span class="theme-editor-gap" />
      <button type="button" :disabled="!!problem || !fontsReady" :title="S.saveFileAbout" data-testid="theme-editor-save-file" @click="saveToFile">{{ S.saveFile }}</button>
    </div>
  </div>
</template>
