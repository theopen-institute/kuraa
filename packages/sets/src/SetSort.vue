<script setup lang="ts">
// A set's sort (0175): the field its documents are in order by, the title or a
// column, and which way, said as that kind of value reads (oldest first, A → Z);
// or none, the folder's order, as arranged. The same sort a column's heading
// chooses (0142), kept in the set's file.
import { computed } from 'vue';
import type { DocumentSet, Sort } from './set.js';
import type { FilterKind } from './values.js';
import { S } from './strings.js';

const props = defineProps<{ set: DocumentSet }>();
const emit = defineEmits<{ update: [sort: Sort | null]; close: [] }>();

/** What a sort can be on: the document's own title, then each column. */
const fields = computed(() => [{ key: 'title', name: S.title, kind: 'title' as FilterKind }, ...props.set.properties.map((p) => ({ key: p.key, name: p.name, kind: p.type as FilterKind }))]);
const sort = computed(() => props.set.list.sort);
const kind = computed<FilterKind>(() => fields.value.find((f) => f.key === sort.value?.key)?.kind ?? 'text');

function changeKey(key: string) {
  emit('update', key ? { key, descending: sort.value?.descending ?? false } : null);
}
function changeOrder(descending: boolean) {
  if (sort.value) emit('update', { ...sort.value, descending });
}
</script>

<template>
  <div class="sets-sort" data-testid="set-sort">
    <button type="button" class="sets-x sets-close" :title="S.closeSort" :aria-label="S.closeSort" data-testid="set-sort-close" @click="emit('close')">×</button>
    <div class="sets-filter">
      <span class="sets-filter-word">{{ S.sortWord }}</span>
      <select :value="sort?.key ?? ''" :aria-label="S.sortField" data-testid="set-sort-key" @change="changeKey(($event.target as HTMLSelectElement).value)">
        <option value="">{{ S.folderOrder }}</option>
        <option v-for="x in fields" :key="x.key" :value="x.key">{{ x.name }}</option>
        <!-- A sort on a field the set has no column for (its file written by hand): kept, as it was written. -->
        <option v-if="sort && !fields.some((f) => f.key === sort!.key)" :value="sort.key">{{ sort.key }}</option>
      </select>
      <select v-if="sort" :value="sort.descending ? 'descending' : 'ascending'" :aria-label="S.sortOrder" data-testid="set-sort-order" @change="changeOrder(($event.target as HTMLSelectElement).value === 'descending')">
        <option value="ascending">{{ S.orderWords(kind)[0] }}</option>
        <option value="descending">{{ S.orderWords(kind)[1] }}</option>
      </select>
    </div>
    <p class="sets-help">{{ sort ? S.sortHelp : S.folderOrderHelp }}</p>
  </div>
</template>
