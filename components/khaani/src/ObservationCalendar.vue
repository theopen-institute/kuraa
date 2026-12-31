<script setup lang="ts">
// A Khaani project's observations on a calendar, on its Field page (0604, 0606): each on the day it was
// observed (`khaani-date`, 0598; else the day its header names), a month or a week at a time, a click
// opening one, and ＋ on a day making one observed then (1108); under them, quieter, the field memos written from that
// day's observations (1134). The days are worked out in ./calendar.ts; weeks begin on the language's first day (feature-kit's days).
import { computed, ref } from 'vue';
import { dayString, firstDayOfWeek, monthGrid, weekOf } from '@kuraa-writer/feature-kit';
import { byDay, CALENDAR_VIEWS, memosByDay, span, step, type CalendarView, type Placed } from './calendar.js';
import type { KhaaniDocument } from './method.js';
import type { ProjectView } from './project.js';
import { S } from './strings.js';

const props = defineProps<{ p: ProjectView }>();
const p = props.p;

/** A month's day shows this many observations; the rest are "N more", shown in its week. */
const IN_A_DAY = 3;

const today = ref(dayString(new Date()));
const cursor = ref(today.value);
const view = ref<CalendarView>('month');
const firstDay = firstDayOfWeek();

const placed = computed(() => byDay(p.ofKind('observation')));
const on = (day: string): Placed<KhaaniDocument>[] => placed.value.days.get(day) ?? [];
const memos = computed(() => memosByDay(p.ofKind('field-memo'), (path) => (p.kindOf(path) === 'observation' ? p.byPath.value.get(path) : null)));
const memosOn = (day: string): KhaaniDocument[] => memos.value.get(day) ?? [];
/** How many memos a month's day has room for, after its observations. */
const memosShown = (day: string) => memosOn(day).slice(0, Math.max(0, IN_A_DAY - on(day).length));
/** How many of a day's a month leaves for its week. */
const left = (day: string) => Math.max(0, on(day).length - IN_A_DAY) + memosOn(day).length - memosShown(day).length;

const asDate = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y!, m! - 1, d!);
};
const said = (day: string, o: Intl.DateTimeFormatOptions) => asDate(day).toLocaleDateString(undefined, o);

const shown = computed(() => span(view.value, cursor.value, firstDay));
const label = computed(() => {
  const { from, to } = shown.value;
  if (view.value !== 'week') return said(from, { month: 'long', year: 'numeric' });
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  return `${said(from, { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) })} – ${said(to, { day: 'numeric', month: 'short', year: 'numeric' })}`;
});
const weekdays = computed(() => weekOf(today.value, firstDay).map((d) => said(d, { weekday: 'short' })));
const weeks = computed(() => monthGrid(cursor.value, firstDay));
const week = computed(() => weekOf(cursor.value, firstDay));
const month = computed(() => cursor.value.slice(0, 7));

function go(n: number) {
  today.value = dayString(new Date());
  cursor.value = n === 0 ? today.value : step(view.value, cursor.value, n);
}
/** A day seen closer: its week. */
function showWeek(day: string) {
  cursor.value = day;
  view.value = 'week';
}
const fullDay = (day: string) => said(day, { weekday: 'long', day: 'numeric', month: 'long' });
/** ＋ on a day (1108): an observation dated that day, its title asked, opened to be written. */
async function add(day: string) {
  const title = (await p.ctx.window.ask(S.calendarAddAsk(fullDay(day)), '', S.calendarAddOk))?.trim();
  if (title) await p.make('observation', title, { date: day });
}
const entryTitle = (x: Placed<KhaaniDocument>) => [x.doc.title, x.time, x.doc.location].filter(Boolean).join(' · ');
</script>

<template>
  <section class="khaani-calendar" data-kind="observation" data-testid="khaani-calendar" :aria-label="S.calendar">
    <header class="khaani-calendar-head">
      <h3>{{ S.calendar }}</h3>
      <div class="khaani-calendar-nav">
        <button type="button" :aria-label="S.calendarBack(view)" data-testid="khaani-calendar-back" @click="go(-1)">‹</button>
        <button type="button" data-testid="khaani-calendar-today" @click="go(0)">{{ S.calendarToday }}</button>
        <button type="button" :aria-label="S.calendarOn(view)" data-testid="khaani-calendar-on" @click="go(1)">›</button>
      </div>
      <strong class="khaani-calendar-label" aria-live="polite" data-testid="khaani-calendar-label">{{ label }}</strong>
      <div class="khaani-views" role="group" :aria-label="S.calendarView">
        <button v-for="v in CALENDAR_VIEWS" :key="v" type="button" :aria-pressed="v === view" :data-testid="`khaani-calendar-view:${v}`" @click="view = v">{{ S.calendarViews[v] }}</button>
      </div>
    </header>

    <!-- A month: its weeks, each day's first few observations. -->
    <div v-if="view === 'month'" class="khaani-month" data-testid="khaani-calendar-month">
      <span v-for="(w, i) in weekdays" :key="`h${i}`" class="khaani-weekday">{{ w }}</span>
      <template v-for="wk in weeks" :key="wk[0]">
        <div v-for="d in wk" :key="d" class="khaani-day" :class="{ 'khaani-day-out': d.slice(0, 7) !== month, 'khaani-day-today': d === today }" :data-day="d">
          <button type="button" class="khaani-day-number" :aria-label="S.calendarDay(fullDay(d), on(d).length)" @click="showWeek(d)">{{ Number(d.slice(8)) }}</button>
          <button type="button" class="khaani-day-add" :title="S.calendarAdd(fullDay(d))" :aria-label="S.calendarAdd(fullDay(d))" :data-testid="`khaani-calendar-add:${d}`" @click="add(d)">＋</button>
          <button v-for="x in on(d).slice(0, IN_A_DAY)" :key="x.doc.path" type="button" class="khaani-entry" :title="entryTitle(x)" :data-testid="`khaani-calendar-entry:${x.doc.path}`" @click="p.open(x.doc.path, $event)">
            <span v-if="x.time" class="khaani-entry-time">{{ x.time }}</span>{{ x.doc.title }}
          </button>
          <button v-for="m in memosShown(d)" :key="m.path" type="button" class="khaani-entry khaani-entry-memo" data-kind="field-memo" :title="S.calendarMemo(m.title)" :aria-label="S.calendarMemo(m.title)" :data-testid="`khaani-calendar-memo:${m.path}`" @click="p.open(m.path, $event)">{{ m.title }}</button>
          <button v-if="left(d)" type="button" class="khaani-link khaani-entry-more" @click="showWeek(d)">{{ S.more(left(d)) }}</button>
        </div>
      </template>
    </div>

    <!-- A week: each day's observations in full. -->
    <div v-else class="khaani-week" data-testid="khaani-calendar-week">
      <div v-for="d in week" :key="d" class="khaani-week-day" :class="{ 'khaani-day-today': d === today }" :data-day="d">
        <span class="khaani-weekday">{{ said(d, { weekday: 'short', day: 'numeric' }) }}</span>
        <button type="button" class="khaani-day-add" :title="S.calendarAdd(fullDay(d))" :aria-label="S.calendarAdd(fullDay(d))" :data-testid="`khaani-calendar-add:${d}`" @click="add(d)">＋</button>
        <button v-for="x in on(d)" :key="x.doc.path" type="button" class="khaani-entry" :title="entryTitle(x)" :data-testid="`khaani-calendar-entry:${x.doc.path}`" @click="p.open(x.doc.path, $event)">
          <span v-if="x.time" class="khaani-entry-time">{{ x.time }}</span>{{ x.doc.title }}
          <span v-if="x.doc.location" class="khaani-entry-place">{{ x.doc.location }}</span>
        </button>
        <button v-for="m in memosOn(d)" :key="m.path" type="button" class="khaani-entry khaani-entry-memo" data-kind="field-memo" :title="S.calendarMemo(m.title)" :aria-label="S.calendarMemo(m.title)" :data-testid="`khaani-calendar-memo:${m.path}`" @click="p.open(m.path, $event)">{{ m.title }}</button>
      </div>
    </div>

    <p v-if="placed.undated.length" class="khaani-muted" data-testid="khaani-calendar-undated">
      {{ S.calendarUndated(placed.undated.length) }}
      <button type="button" class="khaani-link" @click="p.showKind('observation', $event)">{{ S.calendarSeeAll }}</button>
    </p>
  </section>
</template>
