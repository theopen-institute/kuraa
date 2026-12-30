<script setup lang="ts">
// A set's columns (0142): its properties, each a field of the documents'
// headers, named, of a kind, with a default a document without it is taken to
// have (never written into it), and the title among them, arranged as the
// others are (0144). Renamed, re-kinded, arranged, taken away
// (every document's field left as it is) and added: by name, or from the
// fields the documents' headers have that the set does not show. Each may be
// shown under every document's title too, and changed there (0375).
//
// Shown as a short list (0437): each column a row with a grip to drag it by (or Alt+↑/↓ on it), its kind's icon, its
// name and a switch to show it in the list or hide it (its settings kept); a row clicked shows that column's settings
// in the box instead, and ＋ Add a column the ways to add one, each with a way back to the list.
import { computed, nextTick, ref } from 'vue';
import { Calendar, ChevronLeft, ChevronRight, CircleChevronDown, Clock, GripVertical, Hash, Heading, Plus, SquareCheck, Tags, Text, Trash2, User } from 'lucide';
import type { PageDrag } from '@kuraa-writer/page-kit';
import { arranged, columnsOf, keyOf, moved, useColumnDrag } from './arrange.js';
import { INNATE, innateProperty, isInnate, KEY, keyFor, nameFor, OWN_KEYS, PROPERTY_TYPES, type DocumentSet, type InnateKey, type Property, type PropertyType } from './set.js';
import { coerce, guessType, parseInput, shown, usedValues, type SetItem } from './values.js';
import { S } from './strings.js';
import { vTyped } from './typed.js';

/** `nameOf`: what Document details calls a header field here (1118), for a column made of it; null: nothing of its own. */
const props = defineProps<{ set: DocumentSet; items: readonly SetItem[]; drag: PageDrag; nameOf: (key: string) => string | null }>();
const emit = defineEmits<{ update: [patch: { properties?: Property[]; titleAt?: number; body?: boolean }] }>();

const properties = computed(() => props.set.properties);
const entries = computed(() => columnsOf(props.set));
const put = (next: Property[]) => emit('update', { properties: next });
function arrange(next: (Property | null)[]) {
  const { properties, titleAt } = arranged(next);
  emit('update', { properties, ...(titleAt !== props.set.list.titleAt ? { titleAt } : {}) });
}
function change(at: number, patch: Partial<Property>) {
  put(properties.value.map((p, i) => (i === at ? { ...p, ...patch } : p)));
}
/** A column called what is typed; nothing typed: by its field's name, or Kuraa's own for an innate one (0166). */
function rename(p: Property, field: HTMLInputElement) {
  const name = field.value.trim() || (isInnate(p.key) ? innateProperty(p.key).name : p.key);
  field.value = name;
  change(indexOf(p), { name });
}
function changeType(at: number, type: PropertyType) {
  const p = properties.value[at]!;
  // Its default read as the new kind takes it (a text "yes" a checked box), else none.
  change(at, { type, finishes: type === 'checkbox' && p.finishes, default: p.default === null ? null : coerce(Array.isArray(p.default) ? p.default.join(', ') : p.default, type) });
}
/** A checkbox saying it finishes its document (0165), put under the title too (0375): where a document is marked done. */
function setFinishes(at: number, finishes: boolean) {
  change(at, finishes ? { finishes, page: true } : { finishes });
}
const indexOf = (p: Property) => properties.value.indexOf(p);

// What the box shows: the list, one column's settings, or the ways to add one. A new set, with none yet, starts at adding.
type Showing = { at: 'list' } | { at: 'column'; key: string } | { at: 'add' };
const showing = ref<Showing>(props.set.properties.length ? { at: 'list' } : { at: 'add' });
/** The column whose settings are shown; none once it is taken away (the box back at the list). */
const editing = computed(() => {
  const s = showing.value;
  return s.at === 'column' ? (properties.value.find((p) => p.key === s.key) ?? null) : null;
});
const box = ref<HTMLElement>();
/** Back to the list, the row it came from focused. */
function back(from?: string) {
  showing.value = { at: 'list' };
  problem.value = '';
  void nextTick(() => (from ? box.value?.querySelector<HTMLElement>(`[data-row="${from}"] .sets-column-open`) : null)?.focus());
}
function open(p: Property) {
  showing.value = { at: 'column', key: p.key };
}
function remove(p: Property) {
  arrange(entries.value.filter((e) => e !== p));
  back();
}

// Arranging: a row dragged above or below another by the page's drag (0426 H4), as the set's rows are; or moved by
// Alt+↑/↓ on it.
function moveTo(key: string, by: string, side: 'before' | 'after') {
  const next = moved(entries.value, key, by, side);
  if (next) arrange(next);
}
function nudge(e: KeyboardEvent, key: string) {
  if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  e.preventDefault();
  const at = entries.value.findIndex((x) => keyOf(x) === key);
  const other = entries.value[at + (e.key === 'ArrowUp' ? -1 : 1)];
  if (other === undefined) return;
  moveTo(key, keyOf(other), e.key === 'ArrowUp' ? 'before' : 'after');
}
const { vArrange, vColumns, dragging, dropClass } = useColumnDrag(props.drag, 'vertical', moveTo);

// Each kind's icon (Lucide's), the title's and the history's.
type IconNode = [tag: string, attrs: Record<string, string | number | undefined>][];
const KIND_ICONS: Record<PropertyType, IconNode> = { checkbox: SquareCheck, text: Text, number: Hash, date: Calendar, select: CircleChevronDown, tags: Tags } as Record<PropertyType, IconNode>;
const iconOf = (p: Property | null): IconNode => (!p ? (Heading as IconNode) : isInnate(p.key) ? ((p.key.endsWith('-by') ? User : Clock) as IconNode) : KIND_ICONS[p.type]);
const ICONS = { grip: GripVertical, open: ChevronRight, back: ChevronLeft, add: Plus, remove: Trash2 } as unknown as Record<'grip' | 'open' | 'back' | 'add' | 'remove', IconNode>;

// A column added by name: its field's key made from it, and its settings shown.
const newName = ref('');
const newType = ref<PropertyType>('text');
const problem = ref('');
function addNamed() {
  const name = newName.value.trim();
  const key = keyFor(name);
  if (!key || !KEY.test(key)) return void (problem.value = S.badName);
  if ((OWN_KEYS as readonly string[]).includes(key)) return void (problem.value = S.keyOwn(key));
  if (properties.value.some((p) => p.key === key)) return void (problem.value = S.keyTaken(key));
  problem.value = '';
  put([...properties.value, { key, name, type: newType.value, default: null, options: [], finishes: false }]);
  newName.value = '';
  showing.value = { at: 'column', key };
}

/** Fields the documents have that the set does not show: to add as columns, their kind guessed from their values. */
const found = computed(() => {
  const by = new Map<string, unknown[]>();
  for (const i of props.items) {
    for (const [k, v] of Object.entries(i.fields)) {
      if ((OWN_KEYS as readonly string[]).includes(k) || !KEY.test(k) || properties.value.some((p) => p.key === k)) continue;
      by.set(k, [...(by.get(k) ?? []), v]);
    }
  }
  return [...by].map(([key, values]) => ({ key, count: values.length, type: guessType(values) })).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
});
function addFound(key: string, type: PropertyType) {
  put([...properties.value, { key, name: props.nameOf(key) ?? nameFor(key), type, default: null, options: [], finishes: false }]);
}

/** The innate columns (0166) the set does not show: to add, as the title is, from the document's own history. */
const innateMissing = computed(() => INNATE.filter((k) => !properties.value.some((p) => p.key === k)));
function addInnate(key: InnateKey) {
  put([...properties.value, innateProperty(key)]);
}

/** A default as its field shows it, and as typed. */
const defaultText = (p: Property) => shown(p.default);
function setDefault(at: number, text: string) {
  const p = properties.value[at]!;
  change(at, { default: p.type === 'checkbox' ? (text === 'true' ? true : text === 'false' ? false : null) : parseInput(text, p.type) });
}
const optionsText = (p: Property) => p.options.join(', ');
function setOptions(at: number, text: string) {
  change(at, { options: [...new Set(text.split(',').map((s) => s.trim()).filter(Boolean))] });
}
</script>

<template>
  <div ref="box" class="sets-columns" data-testid="set-columns">
    <!-- One column's settings. -->
    <template v-if="showing.at === 'column' && editing">
      <button type="button" class="sets-columns-back" data-testid="set-columns-back" @click="back(editing.key)">
        <svg class="sets-icon" viewBox="0 0 24 24" aria-hidden="true"><component :is="tag" v-for="([tag, attrs], j) in ICONS.back" :key="j" v-bind="attrs" /></svg>{{ S.columns }}
      </button>
      <div class="sets-column-settings" :data-testid="`set-column-settings:${editing.key}`">
        <label class="sets-setting">
          <span>{{ S.settingName }}</span>
          <input v-typed="editing.name" :title="S.columnKey(editing.key)" :data-testid="`set-column-name:${editing.key}`" @change="rename(editing, $event.target as HTMLInputElement)" />
        </label>
        <p v-if="isInnate(editing.key)" class="sets-help">{{ S.innateHelp }}</p>
        <template v-else>
          <label class="sets-setting">
            <span>{{ S.columnType }}</span>
            <select :value="editing.type" :data-testid="`set-column-type:${editing.key}`" @change="changeType(indexOf(editing), ($event.target as HTMLSelectElement).value as PropertyType)">
              <option v-for="t in PROPERTY_TYPES" :key="t" :value="t">{{ S.types[t] }}</option>
            </select>
          </label>
          <label class="sets-setting">
            <span>{{ S.columnDefault }}</span>
            <select v-if="editing.type === 'checkbox'" :value="editing.default === null ? '' : String(editing.default)" :data-testid="`set-column-default:${editing.key}`" @change="setDefault(indexOf(editing), ($event.target as HTMLSelectElement).value)">
              <option value="">{{ S.noDefault }}</option>
              <option value="true">{{ S.checked }}</option>
              <option value="false">{{ S.unchecked }}</option>
            </select>
            <input v-else-if="editing.type === 'date'" type="date" v-typed="defaultText(editing)" :data-testid="`set-column-default:${editing.key}`" @change="setDefault(indexOf(editing), ($event.target as HTMLInputElement).value)" />
            <input
              v-else
              v-typed="defaultText(editing)"
              :inputmode="editing.type === 'number' ? 'decimal' : undefined"
              :list="editing.type === 'select' ? `set-column-options-${editing.key}` : undefined"
              :placeholder="S.noDefault"
              :data-testid="`set-column-default:${editing.key}`"
              @change="setDefault(indexOf(editing), ($event.target as HTMLInputElement).value)"
            />
            <datalist v-if="editing.type === 'select'" :id="`set-column-options-${editing.key}`"><option v-for="o in usedValues(items, editing.key, 'select', editing.options)" :key="o" :value="o" /></datalist>
          </label>
          <label v-if="editing.type === 'select'" class="sets-setting">
            <span>{{ S.columnChoices }}</span>
            <input v-typed="optionsText(editing)" :placeholder="S.columnChoicesHint" :data-testid="`set-column-options:${editing.key}`" @change="setOptions(indexOf(editing), ($event.target as HTMLInputElement).value)" />
          </label>
          <label v-if="editing.type === 'checkbox'" class="sets-setting-check" :title="S.finishesHelp">
            <input type="checkbox" :checked="editing.finishes" :data-testid="`set-column-finishes:${editing.key}`" @change="setFinishes(indexOf(editing), ($event.target as HTMLInputElement).checked)" />
            {{ S.finishes }}
          </label>
          <label class="sets-setting-check" :title="S.onPageHelp">
            <input type="checkbox" :checked="!!editing.page" :data-testid="`set-column-page:${editing.key}`" @change="change(indexOf(editing), { page: ($event.target as HTMLInputElement).checked })" />
            {{ S.onPage }}
          </label>
        </template>
        <button type="button" class="sets-column-remove" :title="S.remove(editing.name)" :data-testid="`set-column-remove:${editing.key}`" @click="remove(editing)">
          <svg class="sets-icon" viewBox="0 0 24 24" aria-hidden="true"><component :is="tag" v-for="([tag, attrs], j) in ICONS.remove" :key="j" v-bind="attrs" /></svg>{{ S.removeColumn }}
        </button>
      </div>
    </template>

    <!-- The ways to add one. -->
    <template v-else-if="showing.at === 'add'">
      <button type="button" class="sets-columns-back" data-testid="set-columns-back" @click="back()">
        <svg class="sets-icon" viewBox="0 0 24 24" aria-hidden="true"><component :is="tag" v-for="([tag, attrs], j) in ICONS.back" :key="j" v-bind="attrs" /></svg>{{ S.columns }}
      </button>
      <form class="sets-column-new" @submit.prevent="addNamed">
        <input v-model="newName" :placeholder="S.columnName" :aria-label="S.columnName" data-testid="set-column-new-name" @input="problem = ''" />
        <select v-model="newType" :aria-label="S.columnType" data-testid="set-column-new-type">
          <option v-for="t in PROPERTY_TYPES" :key="t" :value="t">{{ S.types[t] }}</option>
        </select>
        <button type="submit" data-testid="set-column-add">{{ S.add }}</button>
        <span v-if="problem" class="sets-problem" role="alert">{{ problem }}</span>
      </form>
      <div v-if="found.length" class="sets-found">
        <span class="sets-found-head">{{ S.found }}</span>
        <button v-for="f in found" :key="f.key" type="button" class="sets-chip" :title="S.types[f.type]" :data-testid="`set-found:${f.key}`" @click="addFound(f.key, f.type)">＋ {{ S.foundIn(nameOf(f.key) ?? f.key, f.count) }}</button>
      </div>
      <div v-if="innateMissing.length" class="sets-found">
        <span class="sets-found-head">{{ S.innateFound }}</span>
        <button v-for="k in innateMissing" :key="k" type="button" class="sets-chip" :data-testid="`set-innate-add:${k}`" @click="addInnate(k)">＋ {{ S.innate[k] }}</button>
      </div>
    </template>

    <!-- The list. -->
    <template v-else>
      <span class="sets-columns-head">{{ S.columns }}</span>
      <ul v-columns class="sets-column-list" :aria-label="S.columns" :title="S.arrangeColumns">
        <li
          v-for="p in entries"
          :key="keyOf(p)"
          v-arrange="keyOf(p)"
          :class="['sets-column-row', dropClass(keyOf(p)), { 'sets-dragging': dragging === keyOf(p), 'sets-column-hidden': p?.hidden }]"
          :data-row="keyOf(p)"
          :data-testid="`set-column:${keyOf(p)}`"
        >
          <svg class="sets-icon sets-grip" viewBox="0 0 24 24" aria-hidden="true"><component :is="tag" v-for="([tag, attrs], j) in ICONS.grip" :key="j" v-bind="attrs" /></svg>
          <span v-if="!p" class="sets-column-open sets-column-fixed" tabindex="0" :title="S.titleColumn" data-testid="set-column-open:title" @keydown="nudge($event, 'title')">
            <svg class="sets-icon" viewBox="0 0 24 24" aria-hidden="true"><component :is="tag" v-for="([tag, attrs], j) in iconOf(p)" :key="j" v-bind="attrs" /></svg>
            <span class="sets-column-label">{{ S.title }}</span>
          </span>
          <button v-else type="button" class="sets-column-open" :title="S.settingsOf(p.name)" :data-testid="`set-column-open:${p.key}`" @click="open(p)" @keydown="nudge($event, p.key)">
            <svg class="sets-icon" viewBox="0 0 24 24" aria-hidden="true"><component :is="tag" v-for="([tag, attrs], j) in iconOf(p)" :key="j" v-bind="attrs" /></svg>
            <span class="sets-column-label">{{ p.name }}</span>
            <span v-if="p.page" class="sets-column-note">{{ S.onPage }}</span>
            <svg class="sets-icon sets-column-chevron" viewBox="0 0 24 24" aria-hidden="true"><component :is="tag" v-for="([tag, attrs], j) in ICONS.open" :key="j" v-bind="attrs" /></svg>
          </button>
          <input v-if="!p" type="checkbox" role="switch" class="sets-switch" checked disabled :title="S.titleAlwaysShown" :aria-label="S.titleAlwaysShown" data-testid="set-column-shown:title" />
          <input
            v-else
            type="checkbox"
            role="switch"
            class="sets-switch"
            :checked="!p.hidden"
            :title="p.hidden ? S.showColumn(p.name) : S.hideColumn(p.name)"
            :aria-label="S.shownInList(p.name)"
            :data-testid="`set-column-shown:${p.key}`"
            @change="change(indexOf(p), { hidden: !($event.target as HTMLInputElement).checked })"
          />
        </li>
      </ul>
      <button type="button" class="sets-column-add-open" data-testid="set-column-add-open" @click="showing = { at: 'add' }">
        <svg class="sets-icon" viewBox="0 0 24 24" aria-hidden="true"><component :is="tag" v-for="([tag, attrs], j) in ICONS.add" :key="j" v-bind="attrs" /></svg>{{ S.addColumn }}
      </button>
      <label class="sets-body-toggle">
        <input type="checkbox" :checked="set.list.body" data-testid="set-show-body" @change="emit('update', { body: ($event.target as HTMLInputElement).checked })" />
        {{ S.showBody }}
      </label>
    </template>
  </div>
</template>
