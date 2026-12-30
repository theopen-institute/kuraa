<script setup lang="ts">
// A document of a set, under its title (0375): the columns the set puts there
// (`page: true`), each edited as its kind says, a default (not written) drawn
// faint, as the inspector's section edits them (SetSection). One line: what does
// not fit is folded away behind "+N", which unfolds the line (wrapping) until
// folded again. Set, a field is written into the document's header as one edit
// everyone sees and that can be undone; × takes it out again. Nothing drawn
// where the set puts no column there.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import type { PageContext } from '@kuraa-writer/page-kit';
import type { TitleDocument } from '@kuraa-writer/editor/contract';
import FieldInput from '@kuraa-writer/feature-ui/FieldInput.vue';
import { isInnate } from './innate.js';
import { SET } from './routes.js';
import type { DocumentSet, Property, Value } from './set.js';
import { coerce, valueOf, asWritten } from './values.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; document: TitleDocument; folder: string }>();
const ctx = props.ctx;

/** A field's box's id, for its name's label: a press on the name goes to the box. */
const fieldsId = `set-page-${Math.random().toString(36).slice(2, 9)}`;
const idOf = (p: Property) => `${fieldsId}-${p.key}`;
/** The document it is drawn under the title of. */
const doc = props.document;
const name = props.folder ? props.folder.slice(props.folder.lastIndexOf('/') + 1) : S.topLevel;

// The set alone, not its documents: asked again whenever the host says something changed (a save, anywhere).
const set = shallowRef<DocumentSet | null>(null);
async function load() {
  try {
    const r = await ctx.route(SET, { query: { folder: props.folder, items: 'no' } });
    set.value = r.set;
    read();
  } catch {
    set.value = null;
  }
}
void load();
const stopMessages = ctx.onMessage(() => void load());

const shownProps = computed(() => (set.value?.properties ?? []).filter((p) => p.page && !isInnate(p.key)));

/** The header's fields as they were last read (raw), by key; null while it cannot be read. */
const raw = ref<Record<string, unknown> | null>(null);
function read() {
  const header = doc.header();
  if (!header) return;
  const next: Record<string, unknown> = {};
  for (const p of shownProps.value) next[p.key] = header.get(p.key);
  if (JSON.stringify(next) !== JSON.stringify(raw.value)) raw.value = next;
}
const readOnly = ref(doc.readOnly());
const stop = doc.onDocument(() => {
  readOnly.value = doc.readOnly();
  read();
});
read();

const value = (p: Property): { value: Value; imputed: boolean } => valueOf({ fields: raw.value ?? {} }, p);
function setValue(p: Property, v: Value) {
  const header = doc.header();
  if (!header) return;
  header.set({ [p.key]: Array.isArray(v) && !v.length ? null : asWritten(header.get(p.key), p.type, v) });
  read();
}

// One line: how many of the fields fit before "+N", measured as it is drawn and as it is resized.
const row = useTemplateRef<HTMLElement>('row');
const open = ref(false);
const fits = ref(Infinity);
let measuring = 0;
async function fit() {
  const n = ++measuring;
  fits.value = Infinity;
  await nextTick();
  const el = row.value;
  if (n !== measuring || !el || open.value || el.scrollWidth <= el.clientWidth + 1) return;
  // Room kept at the end for "+N".
  const end = el.getBoundingClientRect().left + el.clientWidth - parseFloat(getComputedStyle(el).fontSize) * 3;
  const fields = [...el.querySelectorAll<HTMLElement>(':scope > .sets-page-field')];
  const over = fields.findIndex((f) => f.getBoundingClientRect().right > end);
  fits.value = over < 0 ? fields.length : Math.max(over, 1);
}
const hidden = computed(() => (open.value ? 0 : Math.max(0, shownProps.value.length - fits.value)));
let observer: ResizeObserver | null = null;
let frame = 0;
onMounted(() => {
  observer = new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => void fit());
  });
  watch(row, (el, was) => {
    if (was) observer?.unobserve(was);
    if (el) observer?.observe(el);
  }, { immediate: true });
});
watch([shownProps, raw, open], () => void fit());
onBeforeUnmount(() => {
  stop();
  stopMessages();
  observer?.disconnect();
  cancelAnimationFrame(frame);
});
</script>

<template>
  <div v-if="shownProps.length" ref="row" :class="['sets-page', { 'sets-page-open': open }]" role="group" :aria-label="S.pageLine(name)" data-testid="set-page">
    <component
      :is="p.type === 'checkbox' ? 'label' : 'span'"
      v-for="(p, i) in shownProps"
      v-show="open || i < fits"
      :key="p.key"
      :class="['sets-page-field', `sets-page-${p.type}`]"
      :data-testid="`set-page-field-${p.key}`"
    >
      <label v-if="p.type !== 'checkbox'" class="sets-page-name" :for="idOf(p)" :title="p.key">{{ p.name }}</label>
      <FieldInput
        :kind="p.type"
        :value="value(p).value"
        :imputed="value(p).imputed"
        :options="p.options"
        :label="p.name"
        :input-id="idOf(p)"
        :placeholder="S.pageEmpty"
        :disabled="!raw || readOnly"
        :testid="`set-page-input-${p.key}`"
        @set="(v) => setValue(p, v === null ? null : coerce(v, p.type))"
      />
      <span v-if="p.type === 'checkbox'" class="sets-page-name" :title="p.key">{{ p.name }}</span>
    </component>
    <button v-if="hidden || open" type="button" class="sets-page-more" :title="open ? S.pageFold : S.pageUnfold" :aria-expanded="open" data-testid="set-page-more" @click="open = !open">{{ open ? S.pageLess : S.pageMore(hidden) }}</button>
  </div>
</template>
