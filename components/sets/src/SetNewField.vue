<script setup lang="ts">
// Where a new document's title is typed (0787): an action, not a document, ＋ and its words, drawn as a field, so it is
// seen as where to type (1015). At a set's top, in a column of its board (1116) or on a day of its calendar (1117), its box's events its owner's.
import { onMounted, ref } from 'vue';
import { S } from './strings.js';

defineOptions({ inheritAttrs: false });
const title = defineModel<string>({ required: true });
/** `at`: the table's column it is typed in, as the grid counts. `focused`: typed in as soon as it is there. */
const props = defineProps<{ at?: number; focused?: boolean }>();
const input = ref<HTMLInputElement>();
onMounted(() => {
  if (props.focused) input.value?.focus();
});
defineExpose({ input });
</script>

<template>
  <label class="sets-new-field" :style="at ? { gridColumn: `${at} / span 1` } : undefined">
    <span class="sets-new-plus" aria-hidden="true">＋</span>
    <input ref="input" v-model="title" v-bind="$attrs" :placeholder="S.newItem" :aria-label="S.newItemLabel" data-testid="set-new" />
  </label>
</template>
