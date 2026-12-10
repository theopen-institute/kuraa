<script setup lang="ts">
// The workspace's own fields for a document (0210), as its header has them: each
// edited as its kind says, a default (not written) drawn faint until it is set.
// Set, a field is written into the header as one edit everyone sees and that can be
// undone; × takes it out again. The fields themselves are the workspace's, set in
// Settings (as a set's columns are its own, 0142).
import { computed, onBeforeUnmount, ref } from 'vue';
import type { PageContext } from '@kuraa-writer/page-kit';
import type { InspectorHere } from '@kuraa-writer/inspector/contract';
import { coerce, type Property, type Value } from '@kuraa-writer/sets/contract';
import FieldInput from '@kuraa-writer/feature-ui/FieldInput.vue';
import { fieldsOf } from './store.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; here: InspectorHere }>();
const ctx = props.ctx;
const here = props.here;
const path = here.path();

/** A field's box's id, for its name's label: a press on the name goes to the box. */
const fieldsId = `details-field-${Math.random().toString(36).slice(2, 9)}`;
const idOf = (f: Property) => `${fieldsId}-${f.key}`;

const fields = computed(() => fieldsOf(ctx));
/** The header's fields as they were last read (raw), by key; null while it cannot be read. */
const raw = ref<Record<string, unknown> | null>(null);
function read() {
  if (here.path() !== path) return;
  const header = here.header();
  if (!header) return;
  const next: Record<string, unknown> = {};
  for (const f of fields.value) next[f.key] = header.get(f.key);
  if (JSON.stringify(next) !== JSON.stringify(raw.value)) raw.value = next;
}
const stop = here.onDocument(read);
const first = setTimeout(read, 50);
read();
onBeforeUnmount(() => {
  stop();
  clearTimeout(first);
});

function valueOf(f: Property): { value: Value; imputed: boolean } {
  const v = raw.value ? coerce(raw.value[f.key], f.type) : null;
  return v === null ? { value: f.default, imputed: f.default !== null } : { value: v, imputed: false };
}
function set(f: Property, v: Value) {
  const header = here.path() === path ? here.header() : null;
  if (!header) return;
  header.set({ [f.key]: Array.isArray(v) && !v.length ? null : v });
  read();
}
const settings = () => ctx.window.openSettings({ section: 'components', kind: 'features', id: ctx.status().id });
</script>

<template>
  <p v-if="!raw && fields.length" class="details-section-quiet">{{ S.noHeader }}</p>
  <template v-else>
    <div v-for="f in fields" :key="f.key" :class="['details-section-field', 'details-custom', `details-custom-${f.type}`]" :data-testid="`details-field-${f.key}`">
      <label :for="idOf(f)" :title="f.key">{{ f.name }}</label>
      <FieldInput
        :kind="f.type"
        :value="valueOf(f).value"
        :imputed="valueOf(f).imputed"
        :options="f.options"
        :label="f.name"
        :input-id="idOf(f)"
        :testid="`details-field-input-${f.key}`"
        @set="(v) => set(f, v)"
      />
    </div>
    <p v-if="!fields.length" class="details-section-quiet">{{ S.noFields }}</p>
    <button type="button" class="details-section-link" data-testid="details-fields-settings" @click="settings">{{ S.addFields }}</button>
  </template>
</template>
