<script setup lang="ts">
// A document of a set, under its title (0375): the columns the set puts there
// (`page: true`), each edited as its kind says, a default (not written) drawn
// faint, as the inspector's section edits them (SetSection). One line: what does
// not fit is folded away behind "+N", which unfolds the line (wrapping) until
// folded again. Set, a field is written into the document's header as one edit
// everyone sees and that can be undone; × takes it out again. Nothing drawn
// where the set puts no column there.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import type { PageContext } from '@kuraa-writer/feature-kit/client';
import type { TitleDocument } from '@kuraa-writer/editor/contract';
import FieldInput from '@kuraa-writer/feature-ui/FieldInput.vue';
import { isInnate } from './innate.js';
import { SET } from './routes.js';
import type { DocumentSet, Property, Value } from './set.js';
import { coerce, valueOf } from './values.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; document: TitleDocument; folder: string }>();
const ctx = props.ctx;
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
  header.set({ [p.key]: Array.isArray(v) && !v.length ? null : v });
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
  const fields = [...el.querySelectorAll<HTMLElement>(':scope > .set-page-field')];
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
  <div v-if="shownProps.length" ref="row" :class="['set-page', { open }]" role="group" :aria-label="S.pageLine(name)" data-testid="set-page">
    <component
      :is="p.type === 'checkbox' ? 'label' : 'span'"
      v-for="(p, i) in shownProps"
      v-show="open || i < fits"
      :key="p.key"
      :class="['set-page-field', `set-page-${p.type}`]"
      :data-testid="`set-page-field-${p.key}`"
    >
      <span v-if="p.type !== 'checkbox'" class="set-page-name" :title="p.key">{{ p.name }}</span>
      <FieldInput
        :kind="p.type"
        :value="value(p).value"
        :imputed="value(p).imputed"
        :options="p.options"
        :label="p.name"
        :placeholder="S.pageEmpty"
        :disabled="!raw || readOnly"
        :testid="`set-page-input-${p.key}`"
        @set="(v) => setValue(p, v === null ? null : coerce(v, p.type))"
      />
      <span v-if="p.type === 'checkbox'" class="set-page-name" :title="p.key">{{ p.name }}</span>
    </component>
    <button v-if="hidden || open" type="button" class="set-page-more" :title="open ? S.pageFold : S.pageUnfold" :aria-expanded="open" data-testid="set-page-more" @click="open = !open">{{ open ? S.pageLess : S.pageMore(hidden) }}</button>
  </div>
</template>

<style>
/* Under the title: the app's own small type, not the document's; one line until unfolded. */
.set-page { display: flex; align-items: center; gap: var(--sp-4) var(--sp-16); flex-wrap: nowrap; overflow: hidden; font: var(--fs-13)/1.4 var(--font); color: var(--text); }
.set-page.open { flex-wrap: wrap; }
.set-page-field { display: inline-flex; align-items: center; gap: var(--sp-6); flex: none; max-width: 100%; }
.set-page-name { color: var(--muted); white-space: nowrap; }
label.set-page-field .set-page-name { color: var(--text); cursor: pointer; }
.set-page .field-input { flex: none; }
.set-page .field-input > input:not([type='checkbox']), .set-page .field-input > select {
  flex: none; field-sizing: content; min-width: 3em; max-width: 20em; box-sizing: border-box;
  border: 1px solid transparent; background: none; padding: var(--sp-1) var(--sp-4); color: var(--text); font: inherit;
}
.set-page .field-input > input:not([type='checkbox']):is(:hover, :focus), .set-page .field-input > select:is(:hover, :focus) { border-color: var(--border); background: var(--surface, var(--panel)); }
.set-page .field-input > input::placeholder { color: var(--muted); font-style: italic; opacity: 1; }
/* No × beside a checkbox, as in the list (0164): unchecked is what it says. */
.set-page-checkbox .field-input-clear { display: none; }
.set-page .field-input-tags { flex: none; flex-wrap: nowrap; border-color: transparent; background: none; }
.set-page.open .field-input-tags { flex-wrap: wrap; }
.set-page .field-input .field-input-tags > input { flex: none; field-sizing: content; min-width: 2em; max-width: 12em; }
.set-page .field-input-tags:hover, .set-page .field-input-tags:focus-within { border-color: var(--border); }
.set-page-more { flex: none; border: 0; background: none; padding: var(--sp-1) var(--sp-6); border-radius: var(--r-5); color: var(--muted); font: inherit; cursor: pointer; }
.set-page-more:hover, .set-page-more:focus-visible { color: var(--text); background: var(--accent-soft); }
</style>
