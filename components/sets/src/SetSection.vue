<script setup lang="ts">
// A document of a set, in the inspector (0210; 0142's "a set's properties shown
// and edited with an open document"): the set's columns, as its list has them,
// each edited as its kind says, a default (not written) drawn faint. Set, a field
// is written into the open document's header as one edit everyone sees and that
// can be undone; × takes it out again. The set's own columns made from its
// history (when made, by whom) are shown, not edited.
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import type { PageContext } from '@kuraa-writer/page-kit';
import type { InspectorHere } from '@kuraa-writer/inspector/contract';
import FieldInput from '@kuraa-writer/feature-ui/FieldInput.vue';
import { isInnate } from './innate.js';
import { SET } from './routes.js';
import type { DocumentSet, Property, Value } from './set.js';
import { coerce, shown, usedValues, valueOf, asWritten, type SetItem } from './values.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; here: InspectorHere; folder: string }>();
const ctx = props.ctx;

/** A field's box's id, for its name's label: a press on the name goes to the box. */
const fieldsId = `set-section-${Math.random().toString(36).slice(2, 9)}`;
const idOf = (p: Property) => `${fieldsId}-${p.key}`;
const here = props.here;
const path = here.path();
const name = props.folder ? props.folder.slice(props.folder.lastIndexOf('/') + 1) : S.topLevel;

const set = shallowRef<DocumentSet | null>(null);
const items = shallowRef<SetItem[]>([]);
async function load() {
  try {
    const r = await ctx.route(SET, { query: { folder: props.folder } });
    set.value = r.set;
    items.value = r.items;
    raw.value = null;
    read();
  } catch {
    set.value = null;
  }
}
void load();
const stopMessages = ctx.onMessage(() => void load());

/** The header's fields as they were last read (raw), by key; null while it cannot be read. */
const raw = ref<Record<string, unknown> | null>(null);
const editable = computed(() => (set.value?.properties ?? []).filter((p) => !isInnate(p.key)));
const innate = computed(() => (set.value?.properties ?? []).filter((p) => isInnate(p.key)));
function read() {
  if (here.path() !== path) return;
  const header = here.header();
  if (!header) return;
  const next: Record<string, unknown> = {};
  for (const p of editable.value) next[p.key] = header.get(p.key);
  if (JSON.stringify(next) !== JSON.stringify(raw.value)) raw.value = next;
}
const stop = here.onDocument(read);
const first = setTimeout(read, 50);
read();
onBeforeUnmount(() => {
  stop();
  stopMessages();
  clearTimeout(first);
});

function value(p: Property): { value: Value; imputed: boolean } {
  return valueOf({ fields: raw.value ?? {} }, p);
}
const item = computed(() => items.value.find((i) => i.path === path) ?? null);
const innateValue = (p: Property) => shown(item.value ? valueOf(item.value, p).value : null);
function setValue(p: Property, v: Value) {
  const header = here.path() === path ? here.header() : null;
  if (!header) return;
  header.set({ [p.key]: Array.isArray(v) && !v.length ? null : asWritten(header.get(p.key), p.type, v) });
  read();
}
const suggestions = (p: Property) => (p.type === 'tags' || p.type === 'text' ? usedValues(items.value, p.key, p.type, p.options) : undefined);
</script>

<template>
  <div class="sets-section" data-testid="set-section">
    <button type="button" class="sets-section-link" data-testid="set-section-show" @click="ctx.window.showFolder(folder, 'sets:list')">{{ S.inSet(name) }}</button>
    <p v-if="set && !set.properties.length" class="sets-section-quiet">{{ S.noColumnsHere }}</p>
    <div v-for="p in editable" :key="p.key" class="sets-section-field" :data-testid="`set-section-field-${p.key}`">
      <label :for="idOf(p)" :title="p.key">{{ p.name }}</label>
      <FieldInput
        :kind="p.type"
        :value="value(p).value"
        :imputed="value(p).imputed"
        :options="p.options"
        :suggestions="suggestions(p)"
        :label="p.name"
        :input-id="idOf(p)"
        :disabled="!raw"
        :testid="`set-section-input-${p.key}`"
        @set="(v) => setValue(p, v === null ? null : coerce(v, p.type))"
      />
    </div>
    <div v-for="p in innate" :key="p.key" class="sets-section-field">
      <span>{{ p.name }}</span>
      <span>{{ innateValue(p) || '—' }}</span>
    </div>
  </div>
</template>
