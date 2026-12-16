<script setup lang="ts">
// A project's codes' own page (0609), as qualitative software keeps a code system (MAXQDA's Code System, ATLAS.ti's Code
// Manager, NVivo's Codes): every code under the project's, as arranged (folded, a folded code's uses with those under
// it) or by uses or by name, each with its uses (pressed: Retrieve), its synonyms, and its concept map (one, none to
// write, several or named otherwise to put right). Concept maps naming no code, at the foot.
//
// Arranged as an outline is (0841): what changes nothing but where codes sit is done at once and undone at once (a code
// dragged onto another goes under it, between two beside them; several chosen and moved together, or grouped under a
// new code; ⌘] and ⌘[ from the keyboard), each said in the undo bar with Undo, and ⌘Z. What changes the coding is asked
// first and said in full: a merge (dragged with ⌥, onto a row's Merge…, or chosen), beside it the way that changes
// nothing (put under instead); a delete of a code in use. A merge is undone by separating the code again (its synonym
// on the row), as nothing it coded was rewritten.
import { computed, createApp, h, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import type { PageContext, PageTabFrame } from '@kuraa-writer/page-kit';
import type { CodebookCode } from '@kuraa-writer/coding/contract';
import MergeDialog from './MergeDialog.vue';
import PassageSorter from './PassageSorter.vue';
import { codeBefore, codeOut, codeRows, dropParent, highest, mayGoUnder, mergeable, mismatched, rangeOf, rowsShown, zoneAt, type CodeFilter, type CodeInTree, type CodeOrder, type CodeRow, type DropZone } from './codes.js';
import { LINES, mapCode } from './method.js';
import { useProject, type Moved } from './project.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; tab: PageTabFrame }>();
const arg = (props.tab.arg() ?? {}) as { folder?: unknown };
const folder = typeof arg.folder === 'string' ? arg.folder : '';
const p = useProject(props.ctx, folder, props.tab.navigation);
const { data } = p;
const concepts = LINES.find((l) => l.id === 'concepts')!;

const filter = ref<CodeFilter>('all');
const order = ref<CodeOrder>('tree');
const text = ref('');
const folded = ref(new Set<string>());
const rows = computed(() => codeRows(p.codes.value, p.counts.value, p.ofKind('concept-map')));
const shown = computed(() => rowsShown(rows.value, { filter: filter.value, order: order.value, folded: folded.value, text: text.value }));
const flat = computed(() => order.value !== 'tree' || filter.value !== 'all' || !!text.value.trim());
const shownIds = computed(() => shown.value.map((r) => r.code.id));
const codeOf = (id: string) => p.codes.value.find((c) => c.id === id) ?? null;
const labelOf = (id: string | null) => (id ? (codeOf(id)?.label ?? (id === p.root.value?.id ? null : id)) : null);
/** Concept maps naming none of the project's codes. */
const loose = computed(() => (p.root.value ? p.ofKind('concept-map').filter((m) => !mapCode(m, p.codes.value)) : []));

function toggle(id: string) {
  const next = new Set(folded.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  folded.value = next;
}
const isOpen = (r: CodeRow) => !flat.value && r.children > 0 && !folded.value.has(r.code.id);

// ── Undo (0841): what this page changed, latest last; each said in the undo bar, undone by its button or ⌘Z ──────────
interface Done { said: string; undo: () => Promise<unknown>; label: string }
const history = ref<Done[]>([]);
const last = computed(() => history.value[history.value.length - 1] ?? null);
const undoing = ref(false);
function remember(said: string, undo: () => Promise<unknown>, label: string = S.undo) {
  history.value = [...history.value.slice(-29), { said, undo, label }];
}
async function undo() {
  const d = last.value;
  if (!d || undoing.value) return;
  undoing.value = true;
  history.value = history.value.slice(0, -1);
  try {
    await d.undo();
  } finally {
    undoing.value = false;
  }
}

/** How some codes are named in what is said: one by its name, several counted. */
const what = (ids: readonly string[]) => (ids.length === 1 ? S.dragOne(labelOf(ids[0]!) ?? '') : S.dragMany(ids.length));

// ── Choosing codes: a click, ⌘-click or its box adds one, ⇧-click a range; the codes chosen are moved together ──────
const selected = ref(new Set<string>());
const anchor = ref<string | null>(null);
const focusId = ref<string | null>(null);
const chosen = computed(() => p.codes.value.filter((c) => selected.value.has(c.id)).map((c) => c.id));
const rowEls = new Map<string, HTMLElement>();
const rowRef = (id: string) => (el: unknown) => {
  if (el instanceof HTMLElement) rowEls.set(id, el);
  else rowEls.delete(id);
};
function choose(ids: Iterable<string>) {
  selected.value = new Set(ids);
}
function pressRow(r: CodeRow, e: MouseEvent) {
  const t = e.target as HTMLElement;
  if (t.closest('button, input, select, a')) return;
  const id = r.code.id;
  focusId.value = id;
  if (e.shiftKey && anchor.value) choose(new Set([...selected.value, ...rangeOf(shownIds.value, anchor.value, id)]));
  else if (e.metaKey || e.ctrlKey) {
    const next = new Set(selected.value);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    choose(next);
    anchor.value = id;
  } else {
    choose([id]);
    anchor.value = id;
  }
}
function tick(id: string) {
  const next = new Set(selected.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  choose(next);
  anchor.value = id;
}
/** The codes an action from a row is for: those chosen, where it is one of them; else it alone. */
const targetsOf = (id: string) => (selected.value.has(id) && selected.value.size > 1 ? chosen.value : [id]);

// ── Moving: under a code, beside one, in a level or out ─────────────────────────────────────────────────────────────
async function move(ids: string[], under: string | null) {
  const moved = await p.moveCodes(ids, under);
  if (!moved.length) return;
  const to = under === p.root.value?.id ? null : under;
  remember(S.moved(what(moved.map((m) => m.id)), labelOf(to)), () => p.moveBack(moved));
  if (to && folded.value.has(to)) toggle(to);
}
async function moveIn(ids: string[]) {
  const top = highest(p.codes.value, ids);
  const before = top[0] ? codeBefore(p.codes.value, top[0]) : null;
  if (before && !top.includes(before)) await move(top, before);
}
async function moveOut(ids: string[]) {
  const all: Moved[] = [];
  for (const id of highest(p.codes.value, ids)) {
    const to = p.root.value ? codeOut(p.codes.value, id, p.root.value.id) : null;
    if (to) all.push(...(await p.moveCodes([id], to)));
  }
  if (all.length) remember(S.moved(what(all.map((m) => m.id)), labelOf(codeOf(all[0]!.id)?.broader ?? null)), () => p.moveBack(all));
}
async function chooseUnder(ids: string[], at: HTMLElement) {
  const blocked = new Set(p.codes.value.filter((c) => !mayGoUnder(p.codes.value, ids, c.id)).map((c) => c.id));
  const top = p.root.value!.id;
  const items = [{ label: S.projectTop, value: top, disabled: !mayGoUnder(p.codes.value, ids, top) }, ...p.codes.value.map((x) => ({ label: indented(x), value: x.id, swatch: x.color, disabled: blocked.has(x.id) }))];
  const to = await p.ctx.window.choose<string>(items, { at });
  if (to !== null) await move(ids, to);
}
const indented = (c: { label: string; depth: number }) => `${' '.repeat(c.depth * 2)}${c.label}`;

// ── Grouping: codes chosen bundled under a new code ─────────────────────────────────────────────────────────────────
const grouping = ref(false);
const groupName = ref('');
const groupField = ref<HTMLInputElement | null>(null);
async function startGroup() {
  grouping.value = true;
  groupName.value = '';
  await nextTick();
  groupField.value?.focus();
}
async function group() {
  const name = groupName.value.trim();
  grouping.value = false;
  if (!name || !chosen.value.length) return;
  const r = await p.groupCodes(chosen.value, name);
  if (!r) return;
  remember(S.grouped(what(r.moved.map((m) => m.id)), name), async () => {
    await p.moveBack(r.moved);
    await p.codebook?.remove(r.id);
  });
  choose([r.id]);
  anchor.value = r.id;
  focusId.value = r.id;
}

// ── Merging: always asked first, in full, with the way that changes nothing beside it ──────────────────────────────
async function askMerge(ids: string[], into: CodebookCode) {
  const from = mergeable(p.codes.value, ids, into.id);
  if (!from) return p.ctx.notify(S.dropNot, 'warn');
  const codes = from.map(codeOf).filter((c): c is CodeInTree => !!c);
  const under = mayGoUnder(p.codes.value, from, into.id);
  const answer = await new Promise<'merge' | 'under' | null>((resolve) => {
    let said: 'merge' | 'under' | null = null;
    const facts = p.mergeFacts(codes, into);
    const dialog = p.ctx.window.dialog((box, shown) => {
      const done = (a: 'merge' | 'under' | null) => {
        said = a;
        shown.close();
      };
      const app = createApp({ render: () => h(MergeDialog, { facts, from: codes.map((c) => c.label), into: into.label, under, already: already(from, into.id), onMerge: () => done('merge'), onUnder: () => done('under'), onCancel: () => done(null) }) });
      app.mount(box);
      return () => app.unmount();
    }, { label: S.mergeTitle(codes.map((c) => c.label), into.label), testid: 'khaani-merge-dialog', className: 'khaani-dialog', alert: true });
    void dialog.closed.then(() => resolve(said));
  });
  if (answer === 'under') return move(from, into.id);
  if (answer !== 'merge') return;
  const r = await p.mergeCodes(codes, into);
  if (!r.merged.length) return;
  choose([into.id]);
  remember(r.said, async () => {
    for (const id of [...r.merged].reverse()) await p.separateCode(id);
  }, S.separateAgain);
}
async function chooseMerge(ids: string[], at: HTMLElement) {
  const blocked = new Set(p.codes.value.filter((c) => !mergeable(p.codes.value, ids, c.id)).map((c) => c.id));
  const id = await p.ctx.window.choose<string>(p.codes.value.map((x) => ({ label: indented(x), value: x.id, swatch: x.color, disabled: blocked.has(x.id) })), { at });
  const into = id ? codeOf(id) : null;
  if (into) await askMerge(ids, into);
}
/** A synonym separated again: the code merged into this one made its own again. */
async function separate(s: { id: string; label: string }, into: CodebookCode) {
  if (!(await p.ctx.window.confirm(S.separateAbout(s.label, into.label), S.separateOk))) return;
  if (!(await p.separateCode(s.id))) return;
  remember(`${S.separated(s.label)} ${S.separatedNot}`, () => p.codebook!.merge(s.id, into.id));
}
async function synonymMenu(r: CodeRow, at: HTMLElement) {
  const merged = r.code.merged ?? [];
  if (!merged.length) return;
  await p.ctx.window.menu(at, merged.map((s) => ({ label: S.separateItem(s.label), run: () => void separate(s, r.code), testid: `khaani-separate:${s.label}` })));
}

// ── Deleting: at once where it codes nothing and explains nothing, else asked; brought back by Undo ────────────────
async function remove(r: CodeRow) {
  const c = r.code;
  if ((r.total || r.children || r.maps.length) && !(await p.ctx.window.confirm(S.deleteAsk(c.label, r.total, r.children, r.maps.length), S.deleteOk, true))) return;
  const children = await p.deleteCode(c);
  if (!children) return;
  selected.value.delete(c.id);
  remember(S.deleted(c.label), () => p.restoreCode(c.id, children));
}

// ── Renaming in the row: Enter keeps it, Escape lets it go, leaving the field keeps it ─────────────────────────────
const renaming = ref<string | null>(null);
const draft = ref('');
const field = ref<HTMLInputElement[]>([]);
async function startRename(c: CodebookCode) {
  renaming.value = c.id;
  draft.value = c.label;
  await nextTick();
  field.value[0]?.focus();
  field.value[0]?.select();
}
async function endRename(c: CodebookCode, keep: boolean) {
  if (renaming.value !== c.id) return;
  renaming.value = null;
  const was = c.label;
  const now = draft.value.trim();
  if (keep && now && now !== was) {
    const map = p.mapsNaming(c).length === 1;
    if (await p.renameCode(c, now)) {
      remember(S.renamed(was, now, map), async () => {
        const back = codeOf(c.id);
        if (back) await p.renameCode(back, was);
      });
    }
  }
  focusRow(c.id);
}

// ── A new code: at the project's top (＋), or under one (its menu) ──────────────────────────────────────────────────
const adding = ref<{ under: string | null } | null>(null);
const newName = ref('');
let newField: HTMLInputElement | null = null;
const newRef = (el: unknown) => (newField = el instanceof HTMLInputElement ? el : newField);
async function startAdd(under: string | null) {
  adding.value = { under };
  newName.value = '';
  if (under && folded.value.has(under)) toggle(under);
  await nextTick();
  newField?.focus();
}
async function add() {
  const label = newName.value.trim();
  const under = adding.value?.under ?? null;
  adding.value = null;
  newName.value = '';
  if (!label || !p.codebook || !p.root.value) return;
  const id = await p.codebook.add(label, { broader: under ?? p.root.value.id });
  if (id) remember(S.codeMade(label), () => p.codebook!.remove(id));
}

// ── A code split: the new codes' names, and where they go; then its passages sorted among them ─────────────────────
const splitting = ref<string | null>(null);
const splitNames = ref<string[]>(['', '']);
const splitUnder = ref(true);
function startSplit(c: CodebookCode) {
  sorting.value = null;
  splitting.value = c.id;
  splitNames.value = ['', ''];
  splitUnder.value = true;
}
async function split(c: CodebookCode) {
  const ids = await p.splitCode(c, splitNames.value, splitUnder.value);
  splitting.value = null;
  if (ids.length) sorting.value = { code: c.id, into: ids };
}
/** The code whose passages are being sorted, and the codes offered for them (those made by a split, else those under it). */
const sorting = ref<{ code: string; into: string[] } | null>(null);
function startSort(c: CodebookCode) {
  splitting.value = null;
  sorting.value = { code: c.id, into: p.codes.value.filter((x) => x.broader === c.id).map((x) => x.id) };
}
const sortInto = computed(() => (sorting.value ? sorting.value.into.map(codeOf).filter((x): x is CodeInTree => !!x) : []));

async function actions(r: CodeRow, at: HTMLElement) {
  const c = r.code;
  const ids = targetsOf(c.id);
  const many = ids.length > 1;
  const before = codeBefore(p.codes.value, c.id);
  const out = p.root.value ? codeOut(p.codes.value, c.id, p.root.value.id) : null;
  await p.ctx.window.menu(at, [
    { label: S.rename, run: () => void startRename(c), keys: 'Enter', disabled: many },
    { label: S.newUnder, run: () => void startAdd(c.id), disabled: many },
    { label: S.moveUnder, run: () => void chooseUnder(ids, at), divided: true, testid: 'khaani-code-put-under' },
    { label: S.moveIn, run: () => void moveIn(ids), keys: 'Mod-]', disabled: !before || many },
    { label: S.moveOut, run: () => void moveOut(ids), keys: 'Mod-[', disabled: !out },
    { label: S.mergeInto, run: () => void chooseMerge(ids, at), divided: true, testid: 'khaani-code-merge' },
    { label: S.split, run: () => startSplit(c), disabled: many },
    { label: S.sortPassages, run: () => startSort(c), disabled: !r.own || many },
    { label: S.showPassages, run: () => p.codebook?.retrieve(c.id), divided: true },
    { label: S.deleteCode, run: () => void remove(r), danger: true, divided: true, disabled: many, testid: 'khaani-code-delete' },
  ]);
}

// ── Dragged: onto a code, under it; at its top or foot edge, beside it; onto the head, at the project's top; with ⌥,
// or onto a row's Merge…, merged (asked first) ──────────────────────────────────────────────────────────────────────
/** Where a drag is over, and whether it may be dropped there (`same`: not, as the codes are all there already). */
type Over = { id: string; zone: DropZone | 'merge' | 'top'; ok: boolean; same?: boolean };
const already = (ids: readonly string[], parent: string) => ids.every((id) => codeOf(id)?.broader === parent);
const dragged = ref<string[] | null>(null);
const over = ref<Over | null>(null);
function dragStart(r: CodeRow, e: DragEvent) {
  if (!selected.value.has(r.code.id)) {
    choose([r.code.id]);
    anchor.value = r.code.id;
  }
  const ids = highest(p.codes.value, chosen.value.length ? chosen.value : [r.code.id]);
  dragged.value = ids;
  if (!e.dataTransfer) return;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', ids.map((id) => labelOf(id)).join(', '));
  // What is dragged, drawn as one pill: its name, or how many.
  const pill = document.createElement('div');
  pill.className = 'khaani-drag-pill';
  pill.textContent = ids.length === 1 ? (labelOf(ids[0]!) ?? '') : S.dragMany(ids.length);
  document.body.append(pill);
  e.dataTransfer.setDragImage(pill, 12, 12);
  setTimeout(() => pill.remove());
}
function dragEnd() {
  dragged.value = null;
  over.value = null;
}
function overRow(r: CodeRow, e: DragEvent) {
  const ids = dragged.value;
  if (!ids || !p.root.value) return;
  const el = e.currentTarget as HTMLElement;
  const box = el.getBoundingClientRect();
  let zone: Over['zone'] = e.altKey ? 'merge' : zoneAt(e.clientY, box.top, box.height, !flat.value);
  // Just below a code whose codes are shown under it: the first of them, so under it.
  if (zone === 'after' && isOpen(r)) zone = 'into';
  const parent = dropParent(r.code, zone === 'merge' ? 'into' : zone, p.root.value.id);
  const ok = zone === 'merge' ? !!mergeable(p.codes.value, ids, r.code.id) && !(ids.length === 1 && ids[0] === r.code.id) : mayGoUnder(p.codes.value, ids, parent);
  over.value = { id: r.code.id, zone, ok, same: zone !== 'merge' && already(ids, parent) };
  if (ok) e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = ok ? 'move' : 'none';
}
function overMerge(r: CodeRow, e: DragEvent) {
  const ids = dragged.value;
  if (!ids) return;
  const ok = !!mergeable(p.codes.value, ids, r.code.id);
  over.value = { id: r.code.id, zone: 'merge', ok };
  if (ok) e.preventDefault();
}
function overTop(e: DragEvent) {
  const ids = dragged.value;
  if (!ids || !p.root.value) return;
  const ok = mayGoUnder(p.codes.value, ids, p.root.value.id);
  over.value = { id: '', zone: 'top', ok, same: already(ids, p.root.value.id) };
  if (ok) e.preventDefault();
}
/** Out of the table altogether: no drop to say. */
function leave(e: DragEvent) {
  const to = e.relatedTarget as Node | null;
  if (!to || !(e.currentTarget as HTMLElement).contains(to)) over.value = null;
}
async function drop() {
  const ids = dragged.value;
  const o = over.value;
  dragEnd();
  if (!ids || !o || !o.ok || !p.root.value) return;
  if (o.zone === 'top') return move(ids, p.root.value.id);
  const target = codeOf(o.id);
  if (!target) return;
  if (o.zone === 'merge') return askMerge(ids, target);
  await move(ids, dropParent(target, o.zone, p.root.value.id));
}
/** What the drop would do, said while dragging. */
const dropSaid = computed(() => {
  const ids = dragged.value;
  if (!ids) return '';
  const o = over.value;
  const w = what(ids);
  if (!o) return S.dragHint;
  if (!o.ok) return o.same ? S.dropSame : S.dropNot;
  if (o.zone === 'top') return S.dropTop(w);
  const t = codeOf(o.id);
  if (!t) return '';
  if (o.zone === 'merge') return S.dropMerge(w, t.label);
  if (o.zone === 'into') return S.dropInto(w, t.label);
  return S.dropBeside(w, t.label, labelOf(t.broader === p.root.value?.id ? null : (t.broader ?? null)));
});

// ── The keyboard, as an outline's: ↑↓ move, Space chooses, ←→ fold, Enter renames, ⌘] ⌘[ arrange, ⌘Z undoes ────────
async function focusRow(id: string | null) {
  focusId.value = id;
  await nextTick();
  if (id) rowEls.get(id)?.focus();
}
async function onKey(e: KeyboardEvent) {
  const t = e.target as HTMLElement;
  const mod = e.metaKey || e.ctrlKey;
  if (mod && !e.shiftKey && e.key.toLowerCase() === 'z' && !t.closest('input, textarea, select')) {
    if (!last.value) return;
    e.preventDefault();
    return undo();
  }
  if (!t.classList.contains('khaani-code-tr')) return;
  const id = focusId.value;
  const r = shown.value.find((x) => x.code.id === id);
  if (!id || !r) return;
  const at = shownIds.value.indexOf(id);
  const go = async (to: string | undefined) => {
    if (!to) return;
    await focusRow(to);
    if (e.shiftKey && anchor.value) choose(rangeOf(shownIds.value, anchor.value, to));
  };
  if (mod && (e.key === ']' || e.key === '[')) {
    e.preventDefault();
    return e.key === ']' ? moveIn(targetsOf(id)) : moveOut(targetsOf(id));
  }
  if (mod && e.key.toLowerCase() === 'a') {
    e.preventDefault();
    return choose(shownIds.value);
  }
  switch (e.key) {
    case 'ArrowDown':
      e.preventDefault();
      if (!e.shiftKey) anchor.value = shownIds.value[at + 1] ?? anchor.value;
      return go(shownIds.value[at + 1]);
    case 'ArrowUp':
      e.preventDefault();
      if (!e.shiftKey) anchor.value = shownIds.value[at - 1] ?? anchor.value;
      return go(shownIds.value[at - 1]);
    case 'Home':
      e.preventDefault();
      return go(shownIds.value[0]);
    case 'End':
      e.preventDefault();
      return go(shownIds.value[shownIds.value.length - 1]);
    case 'ArrowRight':
      e.preventDefault();
      if (!flat.value && r.children && folded.value.has(id)) return toggle(id);
      if (isOpen(r)) return go(shownIds.value[at + 1]);
      return;
    case 'ArrowLeft':
      e.preventDefault();
      if (isOpen(r)) return toggle(id);
      if (!flat.value && r.code.broader && shownIds.value.includes(r.code.broader)) return go(r.code.broader);
      return;
    case ' ':
      e.preventDefault();
      return tick(id);
    case 'Enter':
    case 'F2':
      e.preventDefault();
      return startRename(r.code);
    case 'Escape':
      if (selected.value.size) {
        e.preventDefault();
        choose([]);
      }
      return;
  }
}
onMounted(() => window.addEventListener('dragend', dragEnd));
onBeforeUnmount(() => window.removeEventListener('dragend', dragEnd));
</script>

<template>
  <div class="khaani-view khaani-page khaani-codes-page" data-testid="khaani-codes-page" @keydown="onKey">
    <header class="khaani-page-head" data-line="concepts">
      <nav class="khaani-crumbs" :aria-label="S.where">
        <button type="button" class="khaani-link" data-testid="khaani-crumb:dashboard" @click="p.showDashboard($event)">{{ p.name }}</button>
        <span aria-hidden="true">›</span>
        <button type="button" class="khaani-link" data-testid="khaani-crumb:concepts" @click="p.showLine('concepts', $event)">{{ concepts.label }}</button>
      </nav>
      <div class="khaani-head">
        <h2>{{ S.codes }} <span v-if="p.root.value" class="khaani-count">{{ p.codes.value.length }}</span></h2>
        <input v-model="text" class="khaani-filter" type="search" :placeholder="S.filterCodes" :aria-label="S.filterCodes" />
      </div>
      <p class="khaani-about">{{ S.codesAbout }}</p>
    </header>

    <p v-if="!data" class="khaani-muted">{{ S.loading }}</p>
    <p v-else-if="!data.project" class="khaani-muted">{{ S.notProject }}</p>
    <p v-else-if="!p.codebook" class="khaani-muted">{{ S.codingOff }}</p>
    <p v-else-if="!p.root.value" class="khaani-muted">{{ data.project.code ? S.codeGone : S.noCode }}</p>
    <template v-else>
      <div class="khaani-codes-bar">
        <label>{{ S.show }}
          <select v-model="filter" class="khaani-kind-choice" data-testid="khaani-codes-filter">
            <option v-for="(label, f) in S.codeFilters" :key="f" :value="f">{{ label }}</option>
          </select>
        </label>
        <label>{{ S.order }}
          <select v-model="order" class="khaani-kind-choice" data-testid="khaani-codes-order">
            <option v-for="(label, o) in S.codeOrders" :key="o" :value="o">{{ label }}</option>
          </select>
        </label>
        <button type="button" class="khaani-add" :title="S.addCode(p.root.value.label)" :aria-label="S.addCode(p.root.value.label)" data-testid="khaani-codes-add" @click="startAdd(null)">＋</button>
      </div>

      <!-- The codes chosen, and what may be done with them together. -->
      <div v-if="selected.size > 1" class="khaani-codes-chosen" data-testid="khaani-codes-chosen">
        <span class="khaani-codes-chosen-count">{{ S.selected(selected.size) }}</span>
        <template v-if="!grouping">
          <button type="button" class="khaani-step-do" data-testid="khaani-chosen-group" @click="startGroup">{{ S.groupUnder }}</button>
          <button type="button" class="khaani-step-do" data-testid="khaani-chosen-under" @click="chooseUnder(chosen, $event.currentTarget as HTMLElement)">{{ S.moveUnder }}</button>
          <button type="button" class="khaani-step-do" data-testid="khaani-chosen-merge" @click="chooseMerge(chosen, $event.currentTarget as HTMLElement)">{{ S.mergeInto }}</button>
        </template>
        <form v-else class="khaani-codes-group" @submit.prevent="group">
          <input ref="groupField" v-model="groupName" class="khaani-new" :placeholder="S.groupName" data-testid="khaani-group-name" @keydown.escape.prevent.stop="grouping = false" />
          <button type="submit" class="khaani-step-do" :disabled="!groupName.trim()">{{ S.groupOk }}</button>
          <button type="button" class="khaani-link" @click="grouping = false">{{ S.cancel }}</button>
        </form>
        <button type="button" class="khaani-link khaani-codes-clear" @click="choose([])">{{ S.clearSelection }}</button>
      </div>

      <input v-if="adding && adding.under === null" :ref="newRef" v-model="newName" class="khaani-new" :placeholder="S.codePlaceholder" data-testid="khaani-code-new" @keydown.enter.prevent="add" @keydown.escape.prevent="adding = null" @blur="add" />

      <div class="khaani-code-table" :class="{ 'khaani-choosing': selected.size > 0 }" role="treegrid" :aria-label="S.codes" :aria-multiselectable="true" @drop.prevent="drop" @dragleave="leave">
        <div
          class="khaani-code-tr khaani-code-th"
          role="row"
          :class="{ 'khaani-drop': over?.id === '' && over.ok }"
          @dragover="overTop"
        >
          <span />
          <span role="columnheader">{{ dragged ? S.projectTop : S.codeHead }}</span>
          <span role="columnheader" class="khaani-code-uses">{{ S.usesHead }}</span>
          <span role="columnheader">{{ S.mapHead }}</span>
          <span />
        </div>
        <p v-if="!shown.length" class="khaani-muted">{{ rows.length ? S.noMatch : S.noCodes }}</p>
        <template v-for="r in shown" :key="r.code.id">
          <div
            :ref="rowRef(r.code.id)"
            class="khaani-code-tr"
            role="row"
            :tabindex="focusId === r.code.id || (!focusId && r === shown[0]) ? 0 : -1"
            :aria-level="flat ? 1 : r.code.depth + 1"
            :aria-expanded="!flat && r.children ? !folded.has(r.code.id) : undefined"
            :aria-selected="selected.has(r.code.id)"
            :class="{
              'khaani-chosen': selected.has(r.code.id),
              'khaani-dragged': dragged?.includes(r.code.id),
              'khaani-drop': over?.id === r.code.id && over.ok && over.zone === 'into',
              'khaani-drop-before': over?.id === r.code.id && over.ok && over.zone === 'before',
              'khaani-drop-after': over?.id === r.code.id && over.ok && over.zone === 'after',
              'khaani-drop-merge': over?.id === r.code.id && over.ok && over.zone === 'merge',
            }"
            :style="{ '--khaani-indent': flat ? '0px' : `${r.code.depth * 18}px` }"
            :data-testid="`khaani-code-row:${r.code.label}`"
            :draggable="renaming !== r.code.id"
            @click="pressRow(r, $event)"
            @focus="focusId = r.code.id"
            @dragstart="dragStart(r, $event)"
            @dragend="dragEnd"
            @dragover="overRow(r, $event)"
          >
            <span role="gridcell" class="khaani-code-tick">
              <input type="checkbox" tabindex="-1" :checked="selected.has(r.code.id)" :aria-label="S.selectRow(r.code.label)" data-testid="khaani-code-choose" @click.stop="tick(r.code.id)" />
            </span>
            <span role="gridcell" class="khaani-code-name">
              <button v-if="!flat && r.children" type="button" tabindex="-1" class="khaani-fold" :aria-expanded="!folded.has(r.code.id)" :title="folded.has(r.code.id) ? S.unfold(r.code.label) : S.fold(r.code.label)" @click="toggle(r.code.id)">{{ folded.has(r.code.id) ? '▸' : '▾' }}</button>
              <span v-else class="khaani-fold" aria-hidden="true" />
              <span class="khaani-code-swatch" :style="{ backgroundColor: r.code.color ?? 'var(--muted)' }" />
              <input
                v-if="renaming === r.code.id"
                ref="field"
                v-model="draft"
                class="khaani-new khaani-code-rename"
                data-testid="khaani-code-rename"
                @keydown.enter.prevent.stop="endRename(r.code, true)"
                @keydown.escape.prevent.stop="endRename(r.code, false)"
                @blur="endRename(r.code, true)"
              />
              <span v-else class="khaani-code-label" @dblclick="startRename(r.code)">{{ r.code.label }}</span>
              <button
                v-if="r.code.synonyms?.length"
                type="button"
                tabindex="-1"
                class="khaani-link khaani-muted khaani-code-synonyms"
                :title="S.synonymsAbout"
                data-testid="khaani-code-synonyms"
                @click="synonymMenu(r, $event.currentTarget as HTMLElement)"
              >{{ S.synonyms(r.code.synonyms) }}</button>
            </span>
            <span role="gridcell" class="khaani-code-uses">
              <button type="button" tabindex="-1" class="khaani-link" :class="{ 'khaani-quiet': !r.own }" :title="S.usesAbout(r.code.label)" data-testid="khaani-code-uses" @click="p.codebook?.retrieve(r.code.id)">{{ S.uses(r.own) }}</button>
              <span v-if="r.children && (flat || folded.has(r.code.id)) && r.total !== r.own" class="khaani-muted"> · {{ S.inAll(r.total) }}</span>
            </span>
            <span role="gridcell" class="khaani-code-map">
              <template v-if="r.maps.length === 1">
                <button type="button" tabindex="-1" class="khaani-item-link" data-testid="khaani-code-map" @click="p.open(r.maps[0]!.path, $event)">{{ r.maps[0]!.title }}</button>
                <span v-if="mismatched(r)" class="khaani-warn khaani-code-mismatch" data-testid="khaani-code-mismatch">
                  <button type="button" tabindex="-1" class="khaani-link" data-testid="khaani-map-as-code" @click="p.nameMap(r.maps[0]!.path, r.code.label, r.code.id)">{{ S.nameMapAsCode }}</button>
                  ·
                  <button type="button" tabindex="-1" class="khaani-link" data-testid="khaani-code-as-map" @click="p.renameCode(r.code, r.maps[0]!.title)">{{ S.nameCodeAsMap }}</button>
                </span>
              </template>
              <template v-else-if="r.maps.length > 1">
                <span class="khaani-warn">{{ S.severalMaps(r.maps.length) }}</span>
                <button v-for="m in r.maps" :key="m.path" type="button" tabindex="-1" class="khaani-item-link" @click="p.open(m.path, $event)">{{ m.title }}</button>
              </template>
              <template v-else>
                <span class="khaani-muted">{{ S.noMap }}</span>
                <button type="button" tabindex="-1" class="khaani-link" :title="S.writeMapAbout(r.code.label)" data-testid="khaani-code-write-map" @click="p.writeMap(r.code)">{{ S.writeMap }}</button>
              </template>
            </span>
            <span role="gridcell" class="khaani-code-end">
              <!-- While dragging, a row's own place to drop for a merge (MAXQDA's Merge): asked first. -->
              <span
                v-if="dragged && !dragged.includes(r.code.id) && over?.id === r.code.id"
                class="khaani-merge-here"
                :class="{ 'khaani-merge-here-on': over.zone === 'merge' && over.ok }"
                data-testid="khaani-merge-here"
                @dragover.stop="overMerge(r, $event)"
              >{{ S.mergeHere }}</span>
              <button v-else type="button" tabindex="-1" class="khaani-link khaani-code-more" :aria-label="S.actions(r.code.label)" :title="S.actions(r.code.label)" data-testid="khaani-code-actions" @click="actions(r, $event.currentTarget as HTMLElement)">⋯</button>
            </span>
          </div>

          <input
            v-if="adding && adding.under === r.code.id"
            :ref="newRef"
            v-model="newName"
            class="khaani-new khaani-code-new-under"
            :style="{ marginLeft: `${(r.code.depth + 1) * 18 + 40}px` }"
            :placeholder="S.codePlaceholder"
            data-testid="khaani-code-new"
            @keydown.enter.prevent.stop="add"
            @keydown.escape.prevent.stop="adding = null"
            @blur="add"
          />
          <form v-if="splitting === r.code.id" class="khaani-code-panel" data-testid="khaani-code-split" @submit.prevent="split(r.code)">
            <p class="khaani-code-panel-head">{{ S.splitHead(r.code.label) }}</p>
            <input v-for="(_, k) in splitNames" :key="k" v-model="splitNames[k]" class="khaani-new" :placeholder="S.splitName(k + 1)" :autofocus="k === 0" />
            <button type="button" class="khaani-link" @click="splitNames.push('')">{{ S.splitAnother }}</button>
            <label><input v-model="splitUnder" type="radio" :value="true" /> {{ S.splitUnder(r.code.label) }}</label>
            <label><input v-model="splitUnder" type="radio" :value="false" /> {{ S.splitBeside(r.code.label) }}</label>
            <div class="khaani-code-panel-actions">
              <button type="submit" class="khaani-step-do" :disabled="!splitNames.some((x) => x.trim())">{{ S.splitOk }}</button>
              <button type="button" class="khaani-link" @click="splitting = null">{{ S.cancel }}</button>
            </div>
          </form>
          <PassageSorter v-if="sorting?.code === r.code.id" :p="p" :code="r.code" :into="sortInto" @done="sorting = null" />
        </template>
      </div>
      <!-- What was last changed here, and Undo; or, while dragging, what the drop would do. -->
      <div class="khaani-codes-status" :class="{ 'khaani-codes-status-on': dragged || last }" aria-live="polite">
        <p v-if="dragged" class="khaani-drop-said" :class="{ 'khaani-drop-bad': over && !over.ok && !over.same, 'khaani-drop-same': over?.same && !over.ok }" data-testid="khaani-drop-said">{{ dropSaid }}</p>
        <p v-else-if="last" class="khaani-undo-bar" data-testid="khaani-undo-bar">
          <span>{{ last.said }}</span>
          <button type="button" class="khaani-link" :disabled="undoing" :title="S.undoAbout" data-testid="khaani-undo" @click="undo">{{ last.label }}</button>
        </p>
      </div>

      <p class="khaani-muted khaani-codes-keys">{{ S.keysHelp }}</p>

      <section v-if="loose.length" class="khaani-kind" data-kind="concept-map">
        <h4>{{ S.mapsWithoutCode }} <span class="khaani-count">{{ loose.length }}</span></h4>
        <ul class="khaani-items">
          <li v-for="m in loose" :key="m.path" class="khaani-item">
            <button type="button" class="khaani-item-link" @click="p.open(m.path, $event)">{{ m.title }}</button>
            <button type="button" class="khaani-link" @click="p.codeForMap(m)">{{ S.makeItsCode }}</button>
            <select class="khaani-kind-choice" :aria-label="S.chooseCode" @change="p.setMapCode(m.path, ($event.target as HTMLSelectElement).value)">
              <option value="">{{ S.chooseCode }}</option>
              <option v-for="c in p.codes.value" :key="c.id" :value="c.id">{{ indented(c) }}</option>
            </select>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>
