<script setup lang="ts">
// A set's filters (0142): conditions, all of which a document holds to for the
// list to show it, each on a property or on the document's own title or text.
// Each change is told at once (`now`: a field, a comparison, one added or
// taken away) or as it is typed (a value: shown at once, kept a moment later).
import { computed } from 'vue';
import type { DocumentSet, Filter, Op, PropertyType } from './set.js';
import { needsValue, opsFor, usedValues as used, type FilterKind, type SetItem } from './values.js';
import { S } from './strings.js';

const props = defineProps<{ set: DocumentSet; items: readonly SetItem[] }>();
const emit = defineEmits<{ update: [filters: Filter[], now: boolean]; close: [] }>();
const usedValues = (key: string, type: PropertyType, options: string[]) => used(props.items, key, type, options);

/** What a condition can be on: the document's own title and text, then each property. */
const fields = computed(() => [
  { key: 'title', name: S.title, kind: 'title' as FilterKind, options: [] as string[] },
  { key: 'body', name: S.body, kind: 'body' as FilterKind, options: [] as string[] },
  ...props.set.properties.map((p) => ({
    key: p.key,
    name: p.name,
    kind: p.type as FilterKind,
    // A choice's options, or tags, and what documents have.
    options: p.type === 'select' || p.type === 'tags' ? usedValues(p.key, p.type, p.options) : [],
  })),
]);
const fieldOf = (key: string) => fields.value.find((f) => f.key === key);
const kindOf = (key: string): FilterKind => fieldOf(key)?.kind ?? 'text';

function opLabel(kind: FilterKind, op: Op): string {
  if (kind === 'date') return S.dateOps[op] ?? S.ops[op];
  if (kind === 'tags') return S.tagOps[op] ?? S.ops[op];
  return S.ops[op];
}

function change(at: number, patch: Partial<Filter>, now = true) {
  const next = props.set.list.filters.map((f, i) => (i === at ? { ...f, ...patch } : f));
  emit('update', next, now);
}
function changeKey(at: number, key: string) {
  const kind = kindOf(key);
  change(at, { key, op: opsFor(kind)[0]!, value: null });
}
function changeOp(at: number, op: Op) {
  change(at, needsValue(op) ? { op } : { op, value: null });
}
function add() {
  const first = props.set.properties[0];
  const key = first?.key ?? 'title';
  emit('update', [...props.set.list.filters, { key, op: opsFor(kindOf(key))[0]!, value: null }], true);
}
function remove(at: number) {
  emit('update', props.set.list.filters.filter((_, i) => i !== at), true);
}
const valueText = (f: Filter) => (f.value === null ? '' : Array.isArray(f.value) ? f.value.join(', ') : String(f.value));
</script>

<template>
  <div class="sets-filters" data-testid="set-filters">
    <button type="button" class="sets-x sets-close" :title="S.closeFilters" :aria-label="S.closeFilters" data-testid="set-filters-close" @click="emit('close')">×</button>
    <div v-for="(f, i) in set.list.filters" :key="i" class="sets-filter" :data-testid="`set-filter:${i}`">
      <span class="sets-filter-word">{{ i === 0 ? S.where : S.and }}</span>
      <select :value="f.key" :aria-label="S.filter" :data-testid="`set-filter-key:${i}`" @change="changeKey(i, ($event.target as HTMLSelectElement).value)">
        <option v-for="x in fields" :key="x.key" :value="x.key">{{ x.name }}</option>
        <!-- A condition on a column taken away: kept, and doing nothing, until it is changed or removed. -->
        <option v-if="!fieldOf(f.key)" :value="f.key">{{ f.key }}</option>
      </select>
      <select :value="f.op" :data-testid="`set-filter-op:${i}`" :aria-label="S.filter" @change="changeOp(i, ($event.target as HTMLSelectElement).value as Op)">
        <option v-for="op in opsFor(kindOf(f.key))" :key="op" :value="op">{{ opLabel(kindOf(f.key), op) }}</option>
      </select>
      <template v-if="needsValue(f.op)">
        <input
          v-if="kindOf(f.key) === 'date'"
          type="date"
          :value="valueText(f)"
          :aria-label="S.filterValue"
          :data-testid="`set-filter-value:${i}`"
          @change="change(i, { value: ($event.target as HTMLInputElement).value || null })"
        />
        <input
          v-else
          :value="valueText(f)"
          :inputmode="kindOf(f.key) === 'number' ? 'decimal' : undefined"
          :list="fieldOf(f.key)?.options.length ? `set-filter-options-${i}` : undefined"
          :aria-label="S.filterValue"
          :placeholder="S.filterValue"
          :data-testid="`set-filter-value:${i}`"
          @input="change(i, { value: kindOf(f.key) === 'number' && ($event.target as HTMLInputElement).value.trim() && Number.isFinite(Number(($event.target as HTMLInputElement).value)) ? Number(($event.target as HTMLInputElement).value) : ($event.target as HTMLInputElement).value || null }, false)"
          @change="change(i, {}, true)"
        />
        <datalist v-if="fieldOf(f.key)?.options.length" :id="`set-filter-options-${i}`"><option v-for="o in fieldOf(f.key)!.options" :key="o" :value="o" /></datalist>
      </template>
      <button type="button" class="sets-x" :title="S.removeFilter" :aria-label="S.removeFilter" :data-testid="`set-filter-remove:${i}`" @click="remove(i)">×</button>
    </div>
    <button type="button" class="sets-link" data-testid="set-filter-add" @click="add">{{ S.addFilter }}</button>
  </div>
</template>
