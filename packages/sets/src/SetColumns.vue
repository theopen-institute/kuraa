<script setup lang="ts">
// A set's columns (0142): its properties, each a field of the documents'
// headers, named, of a kind, with a default a document without it is taken to
// have (never written into it), and the title among them, arranged as the
// others are (0144). Renamed, re-kinded, arranged, taken away
// (every document's field left as it is) and added: by name, or from the
// fields the documents' headers have that the set does not show. Each may be
// shown under every document's title too, and changed there (0375).
import { computed, ref } from 'vue';
import { INNATE, innateProperty, isInnate, KEY, keyFor, nameFor, OWN_KEYS, PROPERTY_TYPES, type DocumentSet, type InnateKey, type Property, type PropertyType } from './set.js';
import { coerce, guessType, parseInput, shown, usedValues, type SetItem } from './values.js';
import { S } from './strings.js';

const props = defineProps<{ set: DocumentSet; items: readonly SetItem[] }>();
const emit = defineEmits<{ update: [patch: { properties?: Property[]; titleAt?: number; body?: boolean }]; close: [] }>();

const properties = computed(() => props.set.properties);
/** The columns in the list's order, the title among them (null) where the list puts it. */
const entries = computed<(Property | null)[]>(() => {
  const at = Math.min(props.set.list.titleAt, properties.value.length);
  return [...properties.value.slice(0, at), null, ...properties.value.slice(at)];
});
const put = (next: Property[]) => emit('update', { properties: next });
/** The columns arranged anew, the title among them: the properties in their order, and how many come before the title. */
function arrange(next: (Property | null)[]) {
  const titleAt = next.indexOf(null);
  const properties = next.filter((p): p is Property => p !== null);
  emit('update', { properties, ...(titleAt !== props.set.list.titleAt ? { titleAt } : {}) });
}
function change(at: number, patch: Partial<Property>) {
  put(properties.value.map((p, i) => (i === at ? { ...p, ...patch } : p)));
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
/** A column (or the title), by its place among them all, moved up or down one. */
function move(at: number, by: -1 | 1) {
  const to = at + by;
  const next = [...entries.value];
  if (to < 0 || to >= next.length) return;
  [next[at], next[to]] = [next[to]!, next[at]!];
  arrange(next);
}
function remove(at: number) {
  arrange(entries.value.filter((_, i) => i !== at));
}
const indexOf = (p: Property) => properties.value.indexOf(p);

// A column added by name: its field's key made from it.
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
  put([...properties.value, { key, name: nameFor(key), type, default: null, options: [], finishes: false }]);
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
  <div class="sets-columns" data-testid="set-columns">
    <button type="button" class="sets-x sets-close" :title="S.closeColumns" :aria-label="S.closeColumns" data-testid="set-columns-close" @click="emit('close')">×</button>
    <p class="sets-help">{{ S.columnsHelp }}</p>
    <template v-for="(p, i) in entries" :key="p?.key ?? ' title'">
      <div v-if="!p" class="sets-column sets-column-title" data-testid="set-column:title">
        <span class="sets-column-name">{{ S.title }}</span>
        <span class="sets-help">{{ S.titleColumn }}</span>
        <span class="sets-column-tools">
          <button type="button" class="sets-x" :disabled="i === 0" :title="S.moveUp" :aria-label="S.moveUp" data-testid="set-column-up:title" @click="move(i, -1)">↑</button>
          <button type="button" class="sets-x" :disabled="i === entries.length - 1" :title="S.moveDown" :aria-label="S.moveDown" data-testid="set-column-down:title" @click="move(i, 1)">↓</button>
          <span class="sets-x sets-x-space" aria-hidden="true">×</span>
        </span>
      </div>
      <div v-else-if="isInnate(p.key)" class="sets-column sets-column-title" :data-testid="`set-column:${p.key}`">
        <span class="sets-column-name">{{ p.name }}</span>
        <span class="sets-help">{{ S.innateHelp }}</span>
        <span class="sets-column-tools">
          <button type="button" class="sets-x" :disabled="i === 0" :title="S.moveUp" :aria-label="S.moveUp" :data-testid="`set-column-up:${p.key}`" @click="move(i, -1)">↑</button>
          <button type="button" class="sets-x" :disabled="i === entries.length - 1" :title="S.moveDown" :aria-label="S.moveDown" :data-testid="`set-column-down:${p.key}`" @click="move(i, 1)">↓</button>
          <button type="button" class="sets-x" :title="S.remove(p.name)" :aria-label="S.remove(p.name)" :data-testid="`set-column-remove:${p.key}`" @click="remove(i)">×</button>
        </span>
      </div>
      <div v-else class="sets-column" :data-testid="`set-column:${p.key}`">
        <input class="sets-column-name" :value="p.name" :aria-label="S.columnName" :title="S.columnKey(p.key)" :data-testid="`set-column-name:${p.key}`" @change="change(indexOf(p), { name: ($event.target as HTMLInputElement).value.trim() || p.key })" />
        <select :value="p.type" :aria-label="S.columnType" :data-testid="`set-column-type:${p.key}`" @change="changeType(indexOf(p), ($event.target as HTMLSelectElement).value as PropertyType)">
          <option v-for="t in PROPERTY_TYPES" :key="t" :value="t">{{ S.types[t] }}</option>
        </select>
        <label class="sets-column-default">
          <span>{{ S.columnDefault }}</span>
          <select v-if="p.type === 'checkbox'" :value="p.default === null ? '' : String(p.default)" :data-testid="`set-column-default:${p.key}`" @change="setDefault(indexOf(p), ($event.target as HTMLSelectElement).value)">
            <option value="">{{ S.noDefault }}</option>
            <option value="true">{{ S.checked }}</option>
            <option value="false">{{ S.unchecked }}</option>
          </select>
          <input v-else-if="p.type === 'date'" type="date" :value="defaultText(p)" :data-testid="`set-column-default:${p.key}`" @change="setDefault(indexOf(p), ($event.target as HTMLInputElement).value)" />
          <input
            v-else
            :value="defaultText(p)"
            :inputmode="p.type === 'number' ? 'decimal' : undefined"
            :list="p.type === 'select' ? `set-column-options-${p.key}` : undefined"
            :placeholder="S.noDefault"
            :data-testid="`set-column-default:${p.key}`"
            @change="setDefault(indexOf(p), ($event.target as HTMLInputElement).value)"
          />
          <datalist v-if="p.type === 'select'" :id="`set-column-options-${p.key}`"><option v-for="o in usedValues(items, p.key, 'select', p.options)" :key="o" :value="o" /></datalist>
        </label>
        <input v-if="p.type === 'select'" class="sets-column-options" :value="optionsText(p)" :placeholder="S.columnOptions" :aria-label="S.columnOptions" :data-testid="`set-column-options:${p.key}`" @change="setOptions(indexOf(p), ($event.target as HTMLInputElement).value)" />
        <label v-if="p.type === 'checkbox'" class="sets-column-finishes" :title="S.finishesHelp">
          <input type="checkbox" :checked="p.finishes" :data-testid="`set-column-finishes:${p.key}`" @change="setFinishes(indexOf(p), ($event.target as HTMLInputElement).checked)" />
          {{ S.finishes }}
        </label>
        <label class="sets-column-finishes" :title="S.onPageHelp">
          <input type="checkbox" :checked="!!p.page" :data-testid="`set-column-page:${p.key}`" @change="change(indexOf(p), { page: ($event.target as HTMLInputElement).checked })" />
          {{ S.onPage }}
        </label>
        <span class="sets-column-tools">
          <button type="button" class="sets-x" :disabled="i === 0" :title="S.moveUp" :aria-label="S.moveUp" :data-testid="`set-column-up:${p.key}`" @click="move(i, -1)">↑</button>
          <button type="button" class="sets-x" :disabled="i === entries.length - 1" :title="S.moveDown" :aria-label="S.moveDown" :data-testid="`set-column-down:${p.key}`" @click="move(i, 1)">↓</button>
          <button type="button" class="sets-x" :title="S.remove(p.name)" :aria-label="S.remove(p.name)" :data-testid="`set-column-remove:${p.key}`" @click="remove(i)">×</button>
        </span>
      </div>
    </template>
    <form class="sets-column sets-column-new" @submit.prevent="addNamed">
      <input v-model="newName" :placeholder="S.columnName" :aria-label="S.columnName" data-testid="set-column-new-name" @input="problem = ''" />
      <select v-model="newType" :aria-label="S.columnType" data-testid="set-column-new-type">
        <option v-for="t in PROPERTY_TYPES" :key="t" :value="t">{{ S.types[t] }}</option>
      </select>
      <button type="submit" data-testid="set-column-add">{{ S.addColumn }}</button>
      <span v-if="problem" class="sets-problem" role="alert">{{ problem }}</span>
    </form>
    <div v-if="found.length" class="sets-found">
      <span class="sets-found-head">{{ S.found }}</span>
      <button v-for="f in found" :key="f.key" type="button" class="sets-chip" :title="S.types[f.type]" :data-testid="`set-found:${f.key}`" @click="addFound(f.key, f.type)">＋ {{ S.foundIn(f.key, f.count) }}</button>
    </div>
    <div v-if="innateMissing.length" class="sets-found">
      <span class="sets-found-head">{{ S.innateFound }}</span>
      <button v-for="k in innateMissing" :key="k" type="button" class="sets-chip" :data-testid="`set-innate-add:${k}`" @click="addInnate(k)">＋ {{ S.innate[k] }}</button>
    </div>
    <label class="sets-body-toggle">
      <input type="checkbox" :checked="set.list.body" data-testid="set-show-body" @change="emit('update', { body: ($event.target as HTMLInputElement).checked })" />
      {{ S.showBody }}
    </label>
  </div>
</template>
