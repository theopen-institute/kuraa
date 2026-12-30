<script setup lang="ts">
// A document set as a board (1116): a column for each value of the choice it is grouped by (./board), a card in it for
// each document, its title and its other values as they read. A card is dragged to another column, or moved there by
// Alt+Shift+←/→ (Alt+←, elsewhere than on a Mac, is the page's Back), which gives its document that column's value; and
// within its column, or by Alt+↑/↓, arranged as the list's rows are. A click on it opens its document, ✎ shows its fields
// in a sheet. A picture or a PDF stays in its column, its fields its settings' to change (1115). It says what is asked of
// it; what is done is SetView's, as for the list. It scrolls sideways in itself, at any width.
import { computed, onBeforeUnmount, onMounted, ref, watch, type Directive } from 'vue';
import type { PageDrag } from '@kuraa-writer/page-kit';
import { useArranging } from './arrange.js';
import { columnOf, takesDocuments, type BoardColumn } from './board.js';
import type { Chip } from './chips.js';
import SetChips from './SetChips.vue';
import type { Property } from './set.js';
import type { SetItem } from './values.js';
import { S } from './strings.js';

const props = defineProps<{
  drag: PageDrag;
  /** The choice it is grouped by. */
  by: Property;
  columns: readonly BoardColumn[];
  title: string;
  titleOf: (i: SetItem) => string;
  chipsFor: (i: SetItem) => readonly Chip[];
  finished: (i: SetItem) => boolean;
  fresh: (i: SetItem) => boolean;
  /** Whether the person may change its documents: a card is moved, and one added, only then. */
  mayChange: boolean;
  /** Whether its order is the folder's, to arrange: not while it is sorted. */
  arrangeable: boolean;
  /** Those being added, each in its column. */
  adding: readonly { key: number; title: string; column?: string | null }[];
  /** The column a new document's title is typed in, in the slot; none where undefined. */
  addingTo: string | null | undefined;
}>();
const emit = defineEmits<{
  move: [item: SetItem, value: string | null];
  arrange: [path: string, by: string, side: 'before' | 'after'];
  /** Alt+↑/↓ on a card: past the one above or below it, among those of its column. */
  nudge: [e: KeyboardEvent, item: SetItem, among: readonly SetItem[]];
  open: [path: string, e: MouseEvent];
  fields: [item: SetItem, e: MouseEvent];
  menu: [path: string, e: MouseEvent];
  add: [value: string | null];
}>();

const itemOf = computed(() => new Map(props.columns.flatMap((c) => c.items.map((i) => [i.path, i] as const))));
/** Whether a card can be put in a column: its own always, another where that changes its document's value. */
function takes(path: string, value: string | null): boolean {
  const i = itemOf.value.get(path);
  return !!i && props.mayChange && (columnOf(i, props.by) === value || (!i.file && takesDocuments(props.by, value)));
}
// All of the board takes its cards (vAll): one dropped where no column does stays, and is not opened beside the set.
const { vArrange, vAll, dragging, dropClass, keyIn } = useArranging(props.drag, 'vertical', (path, by, side) => emit('arrange', path, by, side), {
  files: true,
  takes: (path, by) => {
    const [i, other] = [itemOf.value.get(path), itemOf.value.get(by)];
    return props.arrangeable && props.mayChange && !!i && !!other && columnOf(i, props.by) === columnOf(other, props.by);
  },
});
/** The columns shown: the one without a value too while a card that could go there is dragged. */
const shownColumns = computed(() => {
  const path = dragging.value;
  if (path === null || props.columns.some((c) => c.value === null) || !takes(path, null)) return props.columns;
  return [...props.columns, { value: null, items: [] }];
});
const labelOf = (value: string | null) => value ?? S.noValue(props.by.name);

/** The column a card of another is over, to drop it there. */
const over = ref<{ value: string | null } | null>(null);
const valueAt = new WeakMap<HTMLElement, string | null>();
const stops = new WeakMap<HTMLElement, () => void>();
const vColumn: Directive<HTMLElement, string | null> = {
  mounted(el, { value }) {
    valueAt.set(el, value);
    stops.set(el, props.drag.target(el, {
      accepts: (d) => {
        const path = keyIn(d);
        return path !== null && takes(path, valueAt.get(el)!);
      },
      over: (where, d) => {
        const i = d && itemOf.value.get(keyIn(d) ?? '');
        const to = valueAt.get(el)!;
        if (where && i && columnOf(i, props.by) !== to) over.value = { value: to };
        else if (over.value?.value === to) over.value = null;
      },
      drop: (d) => {
        const i = itemOf.value.get(keyIn(d) ?? '');
        const to = valueAt.get(el)!;
        if (i && columnOf(i, props.by) !== to) emit('move', i, to);
      },
    }));
  },
  updated(el, { value }) {
    valueAt.set(el, value);
  },
  beforeUnmount(el) {
    stops.get(el)?.();
  },
};
const root = ref<HTMLElement>();
let stopScroll = () => {};
onMounted(() => (stopScroll = props.drag.scroll(root.value!)));
onBeforeUnmount(() => stopScroll());

/** Where a card is, to tell when it has been moved: its column and its place in it. */
function placeOf(path: string): string | null {
  for (const c of props.columns) {
    const at = c.items.findIndex((i) => i.path === path);
    if (at >= 0) return JSON.stringify([c.value, at]);
  }
  return null;
}
/** The card moved from the keyboard: moved in the page, it loses the focus, given back once it is drawn where it goes. */
let keyed: { path: string; from: string | null } | null = null;
watch(() => props.columns, () => {
  if (!keyed || placeOf(keyed.path) === keyed.from) return;
  const { path } = keyed;
  keyed = null;
  // Only where the focus is nowhere: never taken from where the person has since gone.
  if (document.activeElement && document.activeElement !== document.body) return;
  const button = root.value?.querySelector<HTMLElement>(`[data-path="${CSS.escape(path)}"] .sets-board-title`);
  button?.focus();
}, { flush: 'post' });
function onKey(e: KeyboardEvent, i: SetItem, column: BoardColumn) {
  if (!e.altKey || e.ctrlKey || e.metaKey || !props.mayChange) return;
  const across = e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight');
  if (!across && (e.shiftKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown'))) return;
  e.preventDefault();
  keyed = { path: i.path, from: placeOf(i.path) };
  if (!across) return emit('nudge', e, i, column.items);
  // The next column that way it can be put in, the one without a value among them though it is not shown yet.
  const values = props.columns.map((c) => c.value);
  if (!values.includes(null)) values.push(null);
  const from = values.indexOf(column.value);
  const next = e.key === 'ArrowLeft' ? values.slice(0, from).reverse() : values.slice(from + 1);
  const to = next.find((v) => takes(i.path, v));
  if (to !== undefined) emit('move', i, to);
}
</script>

<template>
  <div ref="root" v-all class="sets-board" role="group" :aria-label="title" data-testid="set-board">
    <section
      v-for="c in shownColumns"
      :key="c.value ?? ' none'"
      v-column="c.value"
      :class="['sets-board-column', { 'sets-board-over': over && over.value === c.value }]"
      :data-testid="`set-board-column:${c.value ?? ''}`"
    >
      <header class="sets-board-head">
        <h3 :class="{ 'sets-muted': c.value === null }">{{ labelOf(c.value) }}</h3>
        <span class="sets-summary" aria-hidden="true">{{ c.items.length }}</span>
        <button
          v-if="mayChange && takesDocuments(by, c.value)"
          type="button"
          class="sets-x sets-board-add"
          :title="S.addIn(labelOf(c.value))"
          :aria-label="S.addIn(labelOf(c.value))"
          :data-testid="`set-board-add:${c.value ?? ''}`"
          @click="emit('add', c.value)"
        >＋</button>
      </header>
      <slot v-if="addingTo === c.value" name="new" />
      <ul class="sets-board-cards" :aria-label="S.column(c.value === null ? labelOf(null) : `${by.name}: ${c.value}`, c.items.length, c.items.some((i) => i.file))" :title="mayChange ? S.boardHint(by.name) : undefined">
        <li v-for="a in adding.filter((x) => x.column === c.value).reverse()" :key="`adding:${a.key}`" class="sets-board-card sets-fresh sets-adding" :title="S.adding" aria-busy="true" :data-testid="`set-adding:${a.title}`">{{ a.title }}</li>
        <li
          v-for="i in c.items"
          :key="i.path"
          v-arrange="i.path"
          :class="['sets-board-card', dropClass(i.path), { 'sets-dragging': dragging === i.path, 'sets-board-finished': finished(i), 'sets-fresh': fresh(i) }]"
          :data-testid="`set-board-card:${i.path}`"
          :data-path="i.path"
          @click="emit('open', i.path, $event)"
          @contextmenu.prevent="emit('menu', i.path, $event)"
          @keydown="onKey($event, i, c)"
        >
          <!-- Its click is the card's. -->
          <button type="button" class="sets-board-title" :aria-keyshortcuts="mayChange && !i.file ? 'Alt+Shift+ArrowLeft Alt+Shift+ArrowRight' : undefined">{{ titleOf(i) }}</button>
          <button
            v-if="mayChange && !i.file"
            type="button"
            class="sets-x sets-board-fields"
            :title="S.fieldsOf(titleOf(i))"
            :aria-label="S.fieldsOf(titleOf(i))"
            :data-testid="`set-board-fields:${i.path}`"
            @click.stop="emit('fields', i, $event)"
          >✎</button>
          <div v-if="chipsFor(i).length" class="sets-card-values sets-card-read"><SetChips :chips="chipsFor(i)" /></div>
        </li>
      </ul>
    </section>
  </div>
</template>
