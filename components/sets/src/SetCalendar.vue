<script setup lang="ts">
// A document set as a calendar (1117): a month at a time, each document on the day one of its dates says (./calendar),
// those without one listed under it. One dragged to another day, or moved there by Alt+Shift+←/→ (a day) and ↑/↓ (a week),
// is given that date, its time of day kept; ＋ on a day adds one with it. A click on one opens it, ✎ shows its fields in a
// sheet. A picture or a PDF stays on its day, its fields its settings' to change (1115). Where it is narrow (a phone, a
// slim pane), a day shows how many it has, and the one chosen has its documents under the month. The arrows go from day
// to day, Tab into the day's documents. It says what is asked of it; what is done is SetView's, as for the board.
import { computed, nextTick, ref, watch } from 'vue';
import type { PageDrag } from '@kuraa-writer/page-kit';
import { addDays, addMonths, dayString, firstDayOfWeek, monthGrid, monthStart, weekOf } from '@kuraa-writer/feature-kit';
import { useArranging, usePlaces } from './arrange.js';
import { takesDocuments } from './board.js';
import { byDay, dayIn, timeIn } from './calendar.js';
import type { Chip } from './chips.js';
import SetEntry from './SetEntry.vue';
import type { Property } from './set.js';
import { calendarAt } from './store.js';
import type { SetItem } from './values.js';
import { S } from './strings.js';

const props = defineProps<{
  drag: PageDrag;
  folder: string;
  /** The date it is by. */
  by: Property;
  items: readonly SetItem[];
  /** Whether a sort orders them: else a day's are by their time of day. */
  sorted: boolean;
  /** Drawn for a narrow width: the days' documents counted, the chosen day's listed under the month. */
  narrow: boolean;
  title: string;
  titleOf: (i: SetItem) => string;
  chipsFor: (i: SetItem) => readonly Chip[];
  finished: (i: SetItem) => boolean;
  fresh: (i: SetItem) => boolean;
  /** Whether the person may change its documents: one is moved, and one added, only then. */
  mayChange: boolean;
  /** Those being added, each on its day. */
  adding: readonly { key: number; title: string; column?: string | null }[];
  /** The day a new document's title is typed on, in the slot; none where undefined. */
  addingTo: string | null | undefined;
}>();
const emit = defineEmits<{
  move: [item: SetItem, day: string | null];
  open: [path: string, e: MouseEvent];
  fields: [item: SetItem, e: MouseEvent];
  menu: [path: string, e: MouseEvent];
  add: [day: string];
}>();

/** A day shows this many documents, and those without a date this many; the rest are "N more", shown as it is pressed. */
const IN_A_DAY = 3;
const UNDATED = 12;

const today = ref(dayString(new Date()));
/** The month shown, by its first day; and the day in it the keyboard is at, chosen where it is narrow. As they were left here. */
const left = calendarAt.get(props.folder);
const month = ref(left?.month ?? monthStart(today.value));
const day = ref(left?.day ?? today.value);
watch([month, day], () => calendarAt.set(props.folder, { month: month.value, day: day.value }));

const firstDay = firstDayOfWeek();
const placed = computed(() => byDay(props.items, props.by, !props.sorted));
// A list left open past midnight says today as it is by its next answer.
watch(placed, () => (today.value = dayString(new Date())));
const on = (d: string): SetItem[] => placed.value.days.get(d) ?? [];
const weeks = computed(() => monthGrid(month.value, firstDay));

const said = (d: string, o: Intl.DateTimeFormatOptions) => {
  const [y, m, n] = d.split('-').map(Number);
  return new Date(y!, m! - 1, n!).toLocaleDateString(undefined, o);
};
const label = computed(() => said(month.value, { month: 'long', year: 'numeric' }));
const weekdays = computed(() => weekOf(today.value, firstDay).map((d) => said(d, { weekday: props.narrow ? 'narrow' : 'short' })));
const fullDay = (d: string) => said(d, { weekday: 'long', day: 'numeric', month: 'long' });

/** The month before or after, the day of the month kept; or today's (nought). */
function go(n: number) {
  today.value = dayString(new Date());
  goTo(n ? addMonths(`${month.value.slice(0, 8)}${day.value.slice(8)}`, n) : today.value);
}

/** The days, and the documents without one (null), whose every document is shown. */
const unfolded = ref<ReadonlySet<string | null>>(new Set());
function fold(d: string | null, open: boolean) {
  const next = new Set(unfolded.value);
  if (open) next.add(d);
  else next.delete(d);
  unfolded.value = next;
}
const shownOf = (list: SetItem[], d: string | null, most: number) => (unfolded.value.has(d) ? list : list.slice(0, most));

const itemOf = computed(() => new Map(props.items.map((i) => [i.path, i])));
/** Whether a document can be put on a day (null: without one): its own always, another where that changes its date. */
function takes(path: string, to: string | null): boolean {
  const i = itemOf.value.get(path);
  return !!i && props.mayChange && (dayIn(i, props.by) === to || (!i.file && takesDocuments(props.by, to)));
}
// Not arranged within a day: only days take them. All of the calendar does too (vAll): one dropped where no day does stays.
const { vArrange, vAll, dragging, keyIn } = useArranging(props.drag, 'vertical', () => {}, { files: true, takes: () => false });
const { vPlace, isOver } = usePlaces(props.drag, {
  keyIn,
  valueOf: (path) => {
    const i = itemOf.value.get(path);
    return i && dayIn(i, props.by);
  },
  takes,
  move: (path, to) => put(itemOf.value.get(path)!, to),
});
/** A document moved, in sight where it goes however many are there. */
function put(i: SetItem, to: string | null) {
  fold(to, true);
  emit('move', i, to);
}
/** Those without a date: listed where there are some, or while one that could be is dragged. */
const undatedShown = computed(() => placed.value.undated.length > 0 || (dragging.value !== null && takes(dragging.value, null)));

const root = ref<HTMLElement>();
const focusIn = async (selector: string) => {
  await nextTick();
  root.value?.querySelector<HTMLElement>(selector)?.focus();
};
const focusEntry = (path: string) => focusIn(`[data-path="${CSS.escape(path)}"] .sets-entry-title`);
/** A day gone to, its month shown. */
function goTo(d: string) {
  day.value = d;
  month.value = monthStart(d);
}
function focusDay(d: string) {
  goTo(d);
  void focusIn(`[data-day="${d}"]`);
}
/** How many days each arrow goes. */
const ARROWS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
const plain = (e: KeyboardEvent) => !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey;
/** On a day: the arrows to another, Home and End to its week's first and last, Page Up and Down to its month before and after. */
function onDayKey(e: KeyboardEvent, d: string) {
  if (!plain(e)) return;
  const week = weekOf(d, firstDay);
  const to = e.key in ARROWS ? addDays(d, ARROWS[e.key]!) : e.key === 'Home' ? week[0] : e.key === 'End' ? week[6] : e.key === 'PageUp' ? addMonths(d, -1) : e.key === 'PageDown' ? addMonths(d, 1) : undefined;
  if (!to) return;
  e.preventDefault();
  focusDay(to);
}
/** On a document: ↑ and ↓ to the one above or below it, ← and → to the day before or after; with Alt and Shift, it goes there itself, a day or a week. */
async function onEntryKey(e: KeyboardEvent, i: SetItem, among: readonly SetItem[]) {
  if (!(e.key in ARROWS)) return;
  const at = dayIn(i, props.by);
  if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    const to = at && addDays(at, ARROWS[e.key]!);
    if (!to || !takes(i.path, to)) return;
    put(i, to);
    goTo(to);
    await focusEntry(i.path);
    // Hidden there by a filter: its day.
    if (!root.value?.contains(document.activeElement)) focusDay(to);
    return;
  }
  if (!plain(e)) return;
  e.preventDefault();
  const across = e.key === 'ArrowLeft' || e.key === 'ArrowRight';
  if (across && at) return focusDay(addDays(at, ARROWS[e.key]!));
  const next = among[among.indexOf(i) + Math.sign(ARROWS[e.key]!)];
  if (next) await focusEntry(next.path);
  else if (at && e.key === 'ArrowUp') focusDay(at);
}
/** What an entry is drawn with, and what is done on it, wherever it is. */
const entry = (i: SetItem, among: readonly SetItem[], stop: boolean) => ({
  item: i,
  title: props.titleOf(i),
  time: timeIn(i, props.by),
  chips: props.chipsFor(i),
  finished: props.finished(i),
  mayChange: props.mayChange,
  stop,
  class: { 'sets-dragging': dragging.value === i.path, 'sets-fresh': props.fresh(i) },
  onClick: (e: MouseEvent) => emit('open', i.path, e),
  onContextmenu: (e: MouseEvent) => {
    e.preventDefault();
    emit('menu', i.path, e);
  },
  onKeydown: (e: KeyboardEvent) => void onEntryKey(e, i, among),
  onFields: (e: MouseEvent) => emit('fields', i, e),
});
const addingOn = (d: string) => props.adding.filter((a) => a.column === d).reverse();
</script>

<template>
  <div ref="root" v-all class="sets-calendar" role="group" :aria-label="title" data-testid="set-calendar">
    <header class="sets-calendar-head">
      <div class="sets-calendar-nav">
        <button type="button" :title="S.monthBack" :aria-label="S.monthBack" data-testid="set-calendar-back" @click="go(-1)">‹</button>
        <button type="button" data-testid="set-calendar-today" @click="go(0)">{{ S.today }}</button>
        <button type="button" :title="S.monthOn" :aria-label="S.monthOn" data-testid="set-calendar-on" @click="go(1)">›</button>
      </div>
      <strong aria-live="polite" data-testid="set-calendar-label">{{ label }}</strong>
    </header>

    <div :class="['sets-month', { 'sets-month-narrow': narrow }]" role="grid" :aria-label="label" :title="mayChange && !narrow ? S.calendarHint(by.name) : undefined">
      <div class="sets-week" role="row">
        <span v-for="(w, n) in weekdays" :key="n" class="sets-weekday" role="columnheader">{{ w }}</span>
      </div>
      <div v-for="week in weeks" :key="week[0]" class="sets-week" role="row">
        <div
          v-for="d in week"
          :key="d"
          v-place="d"
          role="gridcell"
          :class="['sets-day', { 'sets-day-out': monthStart(d) !== month, 'sets-day-today': d === today, 'sets-day-chosen': narrow && d === day, 'sets-day-over': isOver(d) }]"
          :tabindex="d === day ? 0 : -1"
          :aria-label="S.day(fullDay(d), on(d).length, on(d).some((i) => i.file))"
          :aria-current="d === today ? 'date' : undefined"
          :aria-selected="narrow ? d === day : undefined"
          :data-day="d"
          :data-testid="`set-day:${d}`"
          @focusin="day = d"
          @click="narrow && (day = d)"
          @keydown.self="onDayKey($event, d)"
        >
          <span class="sets-day-number">{{ Number(d.slice(8)) }}</span>
          <template v-if="narrow">
            <span v-if="on(d).length" class="sets-day-count" aria-hidden="true">
              <template v-if="on(d).length > IN_A_DAY">{{ on(d).length }}</template>
              <i v-for="n in on(d).length" v-else :key="n" />
            </span>
          </template>
          <template v-else>
            <button v-if="mayChange" type="button" class="sets-x sets-day-add" :tabindex="d === day ? undefined : -1" :title="S.addIn(fullDay(d))" :aria-label="S.addIn(fullDay(d))" :data-testid="`set-day-add:${d}`" @click="emit('add', d)">＋</button>
            <slot v-if="addingTo === d" name="new" />
            <ul v-if="on(d).length || addingOn(d).length" class="sets-entries">
              <li v-for="a in addingOn(d)" :key="`adding:${a.key}`" class="sets-entry sets-fresh sets-adding" :title="S.adding" aria-busy="true" :data-testid="`set-adding:${a.title}`"><span class="sets-entry-title">{{ a.title }}</span></li>
              <SetEntry v-for="i in shownOf(on(d), d, IN_A_DAY)" :key="i.path" v-arrange="i.path" v-bind="entry(i, on(d), d === day)" />
            </ul>
            <button v-if="on(d).length > IN_A_DAY" type="button" class="sets-link sets-entries-more" :tabindex="d === day ? undefined : -1" :aria-expanded="unfolded.has(d)" :data-testid="`set-day-more:${d}`" @click="fold(d, !unfolded.has(d))">{{ unfolded.has(d) ? S.fewer : S.more(on(d).length - IN_A_DAY) }}</button>
          </template>
        </div>
      </div>
    </div>

    <!-- Narrow: the documents of the day chosen. -->
    <section v-if="narrow" class="sets-day-list" data-testid="set-day-list">
      <header class="sets-board-head">
        <h3 aria-live="polite">{{ fullDay(day) }}</h3>
        <button v-if="mayChange" type="button" class="sets-x sets-board-add" :title="S.addIn(fullDay(day))" :aria-label="S.addIn(fullDay(day))" :data-testid="`set-day-add:${day}`" @click="emit('add', day)">＋</button>
      </header>
      <slot v-if="addingTo === day" name="new" />
      <ul v-if="on(day).length || addingOn(day).length" class="sets-entries">
        <li v-for="a in addingOn(day)" :key="`adding:${a.key}`" class="sets-entry sets-entry-full sets-fresh sets-adding" :title="S.adding" aria-busy="true" :data-testid="`set-adding:${a.title}`"><span class="sets-entry-title">{{ a.title }}</span></li>
        <SetEntry v-for="i in on(day)" :key="i.path" v-arrange="i.path" full v-bind="entry(i, on(day), true)" />
      </ul>
    </section>

    <section v-if="undatedShown" v-place="null" :class="['sets-undated', { 'sets-day-over': isOver(null) }]" data-testid="set-undated">
      <header class="sets-board-head">
        <h3 class="sets-muted">{{ S.noValue(by.name) }}</h3>
        <span class="sets-summary">{{ placed.undated.length }}</span>
      </header>
      <ul class="sets-entries">
        <SetEntry v-for="i in shownOf(placed.undated, null, UNDATED)" :key="i.path" v-arrange="i.path" v-bind="entry(i, placed.undated, true)" />
      </ul>
      <button v-if="placed.undated.length > UNDATED" type="button" class="sets-link sets-entries-more" :aria-expanded="unfolded.has(null)" data-testid="set-undated-more" @click="fold(null, !unfolded.has(null))">{{ unfolded.has(null) ? S.fewer : S.more(placed.undated.length - UNDATED) }}</button>
    </section>
  </div>
</template>
