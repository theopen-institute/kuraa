<script setup lang="ts">
// A document's fields in a set drawn as a list (0546), or from ✎ on a board or a calendar (1116, 1117): its values pressed, every column the list shows, each edited as
// its kind says (as the inspector's set section edits them, 0210), a default drawn faint and not written; the columns
// from its history shown, not edited. In the window's popover, a sheet at the window's foot on a phone. The field
// pressed is brought into sight, marked, and given focus where there is a pointer (on a touch screen focus would bring
// up the keyboard before anything is asked of it).
import { nextTick, onMounted, ref } from 'vue';
import FieldInput from '@kuraa-writer/feature-ui/FieldInput.vue';
import { isInnate } from './innate.js';
import type { Property, Value } from './set.js';
import { coerce, valueOf, type SetItem } from './values.js';
import { S } from './strings.js';

const props = defineProps<{
  item: SetItem;
  title: string;
  /** The columns the list shows, in its order, the title not among them. */
  columns: Property[];
  /** The column pressed, to bring into sight. */
  focus: string | null;
  /** What to offer as a text or tags field is typed in. */
  suggestions: (p: Property) => string[];
  /** A column's value as it reads, for those from the history. */
  innateText: (i: SetItem, p: Property) => string;
}>();
const emit = defineEmits<{ set: [key: string, value: Value]; open: [e: MouseEvent] }>();

const root = ref<HTMLElement>();
const value = (p: Property) => valueOf(props.item, p);

/** A field's box's id, for its name's label: a press on the name goes to the box. */
const fieldsId = `set-fields-${Math.random().toString(36).slice(2, 9)}`;
const idOf = (p: Property) => `${fieldsId}-${p.key}`;
onMounted(async () => {
  await nextTick();
  const field = props.focus ? root.value?.querySelector<HTMLElement>(`[data-key="${CSS.escape(props.focus)}"]`) : null;
  if (!field) return;
  field.scrollIntoView({ block: 'nearest' });
  if (matchMedia('(pointer: fine)').matches) field.querySelector<HTMLElement>('input, select')?.focus();
});
</script>

<template>
  <div ref="root" class="sets-fields" data-testid="set-fields">
    <div class="sets-fields-head">
      <strong class="sets-fields-title">{{ title }}</strong>
      <button type="button" class="sets-link" data-testid="set-fields-open" @click="emit('open', $event)">{{ S.openDocument }}</button>
    </div>
    <div
      v-for="p in columns"
      :key="p.key"
      :class="['sets-fields-field', { 'sets-fields-pressed': p.key === focus }]"
      :data-key="p.key"
      :data-testid="`set-fields-field:${p.key}`"
    >
      <span v-if="isInnate(p.key)" class="sets-fields-name" :title="S.innateHelp">{{ p.name }}</span>
      <label v-else class="sets-fields-name" :for="idOf(p)" :title="p.key">{{ p.name }}</label>
      <span v-if="isInnate(p.key)" class="sets-fields-innate">{{ innateText(item, p) || S.notCommitted }}</span>
      <FieldInput
        v-else
        :kind="p.type"
        :value="value(p).value"
        :imputed="value(p).imputed"
        :options="p.options"
        :suggestions="p.type === 'tags' || p.type === 'text' ? suggestions(p) : undefined"
        :label="p.name"
        :input-id="idOf(p)"
        :testid="`set-fields-input:${p.key}`"
        @set="(v) => emit('set', p.key, v === null ? null : coerce(v, p.type))"
      />
    </div>
  </div>
</template>
