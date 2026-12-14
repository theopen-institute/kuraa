<script setup lang="ts">
// A file's fields, in Document settings (the menu's panel for the open document):
// a document's YAML header (a title, authors, a bibliography, …), or any file's
// fields kept in it or beside it (0766), as fields to fill in, or as YAML. Fields
// the form is told of (Pandoc's own) are offered when adding one; any other can be
// added by name. What it says of them is its user's (`words`). It has no Save button: what was changed
// here is written as the panel closes, however it closes (commit, from the
// menu), as one edit that can be undone; a field that is not valid keeps the
// panel open on it.
//
// Writing from Fields writes only the fields changed here, onto the header as
// it is by then, so someone else's changes to other fields survive. Writing
// YAML writes the whole header (asking first if that would undo someone
// else's change).
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch, type Directive } from 'vue';
import type { HeaderField } from '@kuraa-writer/format-kit';
import type { FieldsFormContext, FormHeader } from './context.js';
import { emptyRequired, entryFor, mergeHeader, readEntries, today, withRequired, yamlError, type Entry, type FieldsSpec } from './fields.js';
import { BACK, S, type HeaderFormWords } from './strings.js';
import HeaderList from './HeaderList.vue';

const props = defineProps<{ ctx: FieldsFormContext; spec: FieldsSpec; words: HeaderFormWords }>();
const W = props.words;

/** Goes up whenever the document changes, or its view is opened again: the form tells the header changed meanwhile. */
const version = ref(0);
const stopChanges = props.ctx.onChange(() => version.value++);
onBeforeUnmount(stopChanges);
/**
 * The open document's header, asked each time: none for a moment while the editor opens it again (a feature turned on,
 * its format's editing changed), when the form stays as it is, and what was changed here is not lost.
 */
const liveHeader = (): FormHeader | null => {
  void version.value;
  return props.ctx.header();
};
const askConfirm = (message: string, ok?: string, danger?: boolean) => props.ctx.ui.askConfirm(message, ok, danger);
/** Focus an element as it is put on the page (the search, a field added). */
const vFocus: Directive<HTMLElement, boolean | undefined> = {
  mounted(el, binding) {
    if (binding.value !== false) el.focus();
  },
};
/** Fields components keep for themselves (0182: `kuraa-document-id`): not listed here, and left as they are. */
const hiddenFields = computed(() => new Set(props.ctx.hidden ?? []));

const name = computed(() => props.ctx.path.slice(props.ctx.path.lastIndexOf('/') + 1));
/** The header as it is now: as it was last seen while the view is being opened again. */
let seen: string | null = null;
const live = () => {
  const h = liveHeader();
  if (h) seen = h.text();
  return seen;
};

/** The header when the form opened. */
const opened = live();
/** What the fields were read from: the header as opened, or YAML typed here. */
let base = opened;
/** The fields were read from YAML typed here: saving writes the whole header. */
const whole = ref(false);

const mode = ref<'fields' | 'yaml'>('fields');
const entries = ref<Entry[]>([]);
const removed = ref<string[]>([]);
const yaml = ref(opened ?? '');
const yamlEdited = ref(false);
const problem = ref<string | null>(null);

const first = readEntries(opened, props.spec);
if ('error' in first) {
  mode.value = 'yaml';
  problem.value = first.error;
} else entries.value = withRequired(first.entries, props.spec);

const required = (key: string) => !!props.spec.required?.includes(key);
const needs = (keys: string[]) => (keys.length ? S.needs(keys.map((k) => props.spec.fields.find((f) => f.key === k)?.label.toLowerCase() ?? k)) : null);
const yamlProblem = computed(() => {
  if (mode.value !== 'yaml') return null;
  const bad = yamlError(yaml.value);
  if (bad) return bad;
  const read = readEntries(yaml.value, props.spec);
  return 'error' in read ? null : needs(emptyRequired(read.entries, props.spec));
});
const missing = computed(() => (mode.value === 'fields' ? emptyRequired(entries.value, props.spec) : []));
const changedMeanwhile = shallowRef(false);
watch(version, () => {
  changedMeanwhile.value = live() !== opened;
});

// Fields to add: the format's, grouped as it groups them, without those already here.
const adding = ref(false);
const search = ref('');
const present = computed(() => new Set(entries.value.map((e) => e.key)));
const groups = computed(() => {
  const q = search.value.trim().toLowerCase();
  const out = new Map<string, HeaderField[]>();
  for (const f of props.spec.fields) {
    if (present.value.has(f.key)) continue;
    if (q && ![f.label, f.key, f.description ?? '', f.group].some((s) => s.toLowerCase().includes(q))) continue;
    out.set(f.group, [...(out.get(f.group) ?? []), f]);
  }
  return [...out].map(([group, fields]) => ({ group, fields }));
});
/** The search, as a field of the document's own, if it can be one. */
const custom = computed(() => {
  const key = search.value.trim();
  return /^[A-Za-z_][\w.-]*$/.test(key) && !present.value.has(key) && !props.spec.fields.some((f) => f.key === key) ? key : null;
});

const fieldId = (key: string) => `header-${key.replace(/[^\w-]/g, '_')}`;

async function add(key: string, field?: HeaderField) {
  entries.value = [...entries.value, entryFor(key, undefined, field)];
  removed.value = removed.value.filter((k) => k !== key);
  adding.value = false;
  search.value = '';
  await nextTick();
  const el = document.getElementById(fieldId(key));
  el?.focus();
  el?.scrollIntoView({ block: 'nearest' });
}

/** Enter in the search: the first field that matches, or the name typed. */
function addFirst() {
  const f = groups.value[0]?.fields[0];
  if (f) void add(f.key, f);
  else if (custom.value) void add(custom.value);
}

function remove(i: number) {
  const [e] = entries.value.splice(i, 1);
  if (e && e.initial !== undefined) removed.value.push(e.key);
}

function checkYaml(e: Entry) {
  e.error = yamlError(e.value as string) ?? undefined;
}

function toYaml() {
  if (mode.value === 'yaml') return;
  yaml.value = mergeHeader(whole.value ? base : opened, entries.value, removed.value) ?? '';
  yamlEdited.value = false;
  mode.value = 'yaml';
}

function toFields() {
  if (mode.value === 'fields' || yamlError(yaml.value)) return;
  if (yamlEdited.value || problem.value) {
    const read = readEntries(yaml.value, props.spec);
    if ('error' in read) {
      problem.value = read.error;
      return;
    }
    base = yaml.value;
    whole.value = true;
    entries.value = withRequired(read.entries, props.spec);
    removed.value = [];
    problem.value = null;
  }
  mode.value = 'fields';
}

const label = (e: Entry) => e.field?.label ?? e.key;
const canSave = computed(() => (mode.value === 'yaml' ? !yamlProblem.value : !entries.value.some((e) => e.error) && !missing.value.length));

/**
 * What would be written: the header text (null: none), and whether it replaces
 * the whole header (from YAML, or fields read from YAML typed here) or merges
 * the fields changed into the header as it is now.
 */
function pending(): { text: string | null; whole: boolean } {
  if (mode.value === 'yaml' && (yamlEdited.value || whole.value || problem.value)) return { text: yaml.value.trim() ? yaml.value.replace(/\n+$/, '') : null, whole: true };
  if (whole.value) return { text: mergeHeader(base, entries.value, removed.value), whole: true };
  return { text: mergeHeader(live(), entries.value, removed.value), whole: false };
}

/** Something was changed here that is not in the header yet. */
const changed = computed(() => {
  void version.value; // the header as it is now, for fields merged into it
  try {
    const p = pending();
    return p.text !== (p.whole ? opened : live());
  } catch {
    return true;
  }
});

/**
 * Write what was changed here, as the panel closes: true to close (written, or
 * nothing changed, or let go of), false to keep it open. A field not valid:
 * asked whether to let go of the changes (or stay and fix it). Someone else
 * changed the header meanwhile, and writing would undo it: asked; not writing
 * keeps theirs.
 */
async function commit(): Promise<boolean> {
  if (adding.value) {
    adding.value = false;
    search.value = '';
  }
  if (!changed.value) return true;
  if (!canSave.value) return askConfirm(W.discardAsk, S.discard, true);
  let p: { text: string | null; whole: boolean };
  try {
    p = pending();
  } catch (e) {
    problem.value = (e as Error).message;
    return false;
  }
  // The document being opened again as the window closes: written once it is back.
  const header = await headerBack();
  if (!header) return false;
  if (p.whole && live() !== opened && !(await askConfirm(W.overwriteAsk, S.saveMine))) return true;
  if (p.text === live()) return true;
  // Written where they are kept (a header in the editor at once; a file's elsewhere, by the host: 0766). Refused (not
  // yours to change, a value it cannot keep): said, and asked whether to let them go, or stay and change them.
  try {
    await header.write(p.text);
  } catch (e) {
    problem.value = (e as Error).message;
    return askConfirm(S.notSaved(problem.value), S.discard, true);
  }
  return true;
}
/** The open header, now or once the editor has opened the document again (none, after a while: not written yet). */
function headerBack(ms = 10_000): Promise<FormHeader | null> {
  const now = liveHeader();
  if (now) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = (v: FormHeader | null) => {
      clearTimeout(timer);
      stop();
      resolve(v);
    };
    const timer = setTimeout(() => done(null), ms);
    const stop = watch(liveHeader, (v) => {
      if (v) done(v);
    });
  });
}

/** Escape: out of adding a field, if it is adding one (true: it was). */
function escape(): boolean {
  if (!adding.value) return false;
  adding.value = false;
  search.value = '';
  return true;
}
defineExpose({ escape, commit });

const asString = (e: Entry) => e.value as string;
const setString = (e: Entry, ev: Event) => {
  e.value = (ev.target as HTMLInputElement | HTMLTextAreaElement).value;
};
const setNumber = (e: Entry, ev: Event) => {
  const v = (ev.target as HTMLInputElement).valueAsNumber;
  e.value = Number.isNaN(v) ? null : v;
};
const rows = (text: string) => Math.min(12, Math.max(2, text.split('\n').length));
</script>

<template>
  <form class="header-form-form" aria-labelledby="header-form-title" data-testid="header" @submit.prevent>
    <div class="header-form-top">
      <div class="header-form-heading">
        <h3 id="header-form-title">{{ adding ? S.add : W.title }}</h3>
        <p class="muted">{{ W.about(name) }}</p>
      </div>
      <div v-if="!adding" class="header-form-segmented" role="tablist" :aria-label="S.editAs">
        <button type="button" role="tab" :aria-selected="mode === 'fields'" :class="{ 'header-form-mode-active': mode === 'fields' }" :disabled="!!yamlError(yaml)" data-testid="header-fields-tab" @click="toFields">{{ S.fields }}</button>
        <button type="button" role="tab" :aria-selected="mode === 'yaml'" :class="{ 'header-form-mode-active': mode === 'yaml' }" data-testid="header-yaml-tab" @click="toYaml">{{ S.yaml }}</button>
      </div>
    </div>

    <p v-if="changedMeanwhile" class="header-form-note" data-testid="header-changed">
      {{ W.changedMeanwhile }}
    </p>
    <p v-if="problem" class="header-form-error" role="alert">{{ problem }}</p>

    <!-- Adding a field: Pandoc's, by group, or one of your own. -->
    <div v-if="adding" class="header-form-body header-form-picker" data-testid="header-picker">
      <input v-model="search" v-focus class="header-form-search" type="search" :placeholder="S.search" :aria-label="S.searchLabel" @keydown.enter.prevent="addFirst">
      <button v-if="custom" type="button" class="header-form-option" data-testid="header-custom" @click="add(custom)">
        <span class="header-form-option-name">{{ S.addCustom(custom) }}</span>
        <span class="header-form-option-about">{{ W.customAbout }}</span>
      </button>
      <section v-for="g in groups" :key="g.group" class="header-form-group">
        <h3>{{ g.group }}</h3>
        <button v-for="f in g.fields" :key="f.key" type="button" class="header-form-option" :data-testid="`header-add:${f.key}`" @click="add(f.key, f)">
          <span class="header-form-option-name">{{ f.label }} <code>{{ f.key }}</code></span>
          <span v-if="f.description" class="header-form-option-about">{{ f.description }}</span>
        </button>
      </section>
      <p v-if="!groups.length && !custom" class="muted">{{ S.noMatch }}</p>
    </div>

    <!-- The fields. -->
    <div v-else-if="mode === 'fields'" class="header-form-body">
      <div v-if="!entries.length" class="header-form-empty">
        <p>{{ W.empty }}</p>
        <p class="muted">{{ W.emptyAbout }}</p>
      </div>
      <div v-for="(e, i) in entries" v-show="!hiddenFields.has(e.key)" :key="e.key" class="header-form-row" :data-testid="`header-field:${e.key}`">
        <label class="header-form-label" :for="fieldId(e.key)">
          <span class="header-form-label-name">{{ label(e) }}</span>
          <code v-if="e.field" aria-hidden="true">{{ e.key }}</code>
        </label>
        <div class="header-form-value">
          <template v-if="e.kind === 'text'">
            <input :id="fieldId(e.key)" :value="asString(e)" :list="e.field?.choices ? `${fieldId(e.key)}-choices` : undefined" @input="setString(e, $event)">
            <datalist v-if="e.field?.choices" :id="`${fieldId(e.key)}-choices`">
              <option v-for="c in e.field.choices" :key="c" :value="c" />
            </datalist>
          </template>
          <textarea v-else-if="e.kind === 'paragraph'" :id="fieldId(e.key)" :value="asString(e)" rows="3" @input="setString(e, $event)" />
          <div v-else-if="e.kind === 'date'" class="header-form-inline">
            <input :id="fieldId(e.key)" :value="asString(e)" :placeholder="S.datePlaceholder" @input="setString(e, $event)">
            <button type="button" @click="e.value = today()">{{ S.today }}</button>
          </div>
          <label v-else-if="e.kind === 'boolean'" class="header-form-switch">
            <input :id="fieldId(e.key)" type="checkbox" :checked="e.value === true" @change="e.value = ($event.target as HTMLInputElement).checked">
            <span>{{ e.value ? S.yes : S.no }}</span>
          </label>
          <input v-else-if="e.kind === 'number'" :id="fieldId(e.key)" type="number" step="any" :value="e.value ?? ''" class="header-form-number" @input="setNumber(e, $event)">
          <HeaderList v-else-if="e.kind === 'list'" :model-value="(e.value as string[])" @update:model-value="(v) => (e.value = v)" :id-base="fieldId(e.key)" :choices="e.field?.choices" :label="label(e)" />
          <template v-else>
            <textarea
              :id="fieldId(e.key)"
              :value="asString(e)"
              class="header-form-yaml"
              spellcheck="false"
              :rows="rows(asString(e))"
              @input="setString(e, $event); checkYaml(e)"
            />
          </template>
          <p v-if="e.error" class="header-form-error">{{ e.error }}</p>
          <p v-else-if="missing.includes(e.key)" class="header-form-error" data-testid="header-required">{{ needs([e.key]) }}</p>
          <p v-else-if="e.kind === 'yaml' && e.field && e.field.kind !== 'structured'" class="header-form-help">{{ S.asYaml(e.field.kind === 'list') }}</p>
          <p v-else-if="e.field?.description" class="header-form-help">{{ e.field.description }}</p>
          <p v-else-if="!e.field" class="header-form-help">{{ S.own }}</p>
        </div>
        <span v-if="required(e.key)" class="header-form-remove-placeholder" />
        <button v-else type="button" class="header-form-remove" :title="S.removeField(label(e))" :aria-label="S.removeField(label(e))" @click="remove(i)">✕</button>
      </div>
    </div>

    <!-- The header as YAML. -->
    <div v-else class="header-form-body header-form-yaml-body">
      <textarea
        v-model="yaml"
        v-focus
        class="header-form-yaml header-form-yaml-all"
        spellcheck="false"
        :aria-label="W.yamlLabel"
        data-testid="header-yaml"
        placeholder="title: My document&#10;author:&#10;  - Jane Doe"
        @input="yamlEdited = true; problem = null"
      />
      <p v-if="yamlProblem" class="header-form-error" role="alert">{{ yamlProblem }}</p>
    </div>

    <div class="modal-actions header-form-actions">
      <template v-if="adding">
        <button type="button" @click="adding = false; search = ''">{{ BACK }}</button>
      </template>
      <template v-else>
        <button v-if="mode === 'fields'" type="button" class="header-form-add" data-testid="header-add" @click="adding = true">{{ S.addField }}</button>
        <span class="header-form-spacer" />
        <!-- No Save: written as the panel closes. Said once something is changed (or why it cannot be yet). -->
        <span v-if="changed" class="header-form-pending" data-testid="header-pending">{{ canSave ? S.keptOnClose : S.fixToKeep }}</span>
      </template>
    </div>
  </form>
</template>

<style>
/* The fields form (Document settings): its fields, its YAML, the fields to add; drawn in the dialog the core opens, for
   a format's header (Pandoc's, R Markdown's) and any file's fields (0766). Moved from the client's stylesheet with the
   seal (0426 step 6), then from format-pandoc's (0766). */
.header-form-spacer { flex: 1; }
.header-form-form { display: grid; gap: var(--sp-10); }
.header-form-form > * { min-width: 0; }
.header-form-top { display: flex; align-items: flex-start; gap: var(--sp-12); }
.header-form-heading { flex: 1; min-width: 0; }
.header-form-heading p { margin: 0; font-size: var(--fs-12_5); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.header-form-segmented { display: inline-flex; border: 1px solid var(--border); border-radius: var(--r-7); padding: var(--sp-2); gap: var(--sp-2); flex: none; }
.header-form-segmented button { border: 0; padding: var(--sp-3) var(--sp-12); font-size: var(--fs-13); border-radius: var(--r-5); }
.header-form-segmented button.header-form-mode-active { background: var(--accent-soft); color: var(--text); }
.header-form-note { margin: 0; font-size: var(--fs-12_5); padding: var(--sp-6) var(--sp-10); border-radius: var(--r-6); background: var(--accent-soft); }
.header-form-body { overflow: auto; min-height: 0; border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); padding: var(--sp-4) var(--sp-2); }
.header-form-empty { padding: var(--sp-28) var(--sp-12); text-align: center; }
.header-form-empty p { margin: 0 0 4px; }
.header-form-row {
  display: grid; grid-template-columns: 150px minmax(0, 1fr) auto; gap: var(--sp-4) var(--sp-14); align-items: start;
  padding: var(--sp-10) 0; border-bottom: 1px solid color-mix(in srgb, var(--border) 60%, transparent);
}
.header-form-row:last-child { border-bottom: 0; }
.header-form-label { display: grid; gap: var(--sp-1); padding-top: var(--sp-6); min-width: 0; }
.header-form-label-name { font-weight: 500; overflow-wrap: anywhere; }
.header-form-label code { font-size: var(--fs-11_5); color: var(--muted); overflow-wrap: anywhere; }
.header-form-value { display: grid; gap: var(--sp-4); min-width: 0; }
.header-form-value input:not([type='checkbox']), .header-form-value textarea, .header-form-search {
  width: 100%; font: 14px var(--font); font-variation-settings: var(--font-axes); color: var(--text); background: var(--bg);
  border: 1px solid var(--border); border-radius: var(--r-6); padding: var(--sp-6) var(--sp-8);
}
.header-form-value textarea { resize: vertical; line-height: 1.45; field-sizing: content; min-height: 3.6em; max-height: 16em; }
.header-form-value input:focus, .header-form-value textarea:focus, .header-form-search:focus, .header-form-yaml-all:focus { outline: 2px solid color-mix(in srgb, var(--accent) 45%, transparent); outline-offset: -1px; border-color: var(--accent); }
.header-form-value .header-form-number { width: 120px; }
.header-form-yaml { font: 13px/1.5 var(--mono) !important; font-variation-settings: var(--mono-axes); tab-size: 2; }
.header-form-inline { display: flex; gap: var(--sp-6); align-items: center; }
.header-form-inline input { flex: 1; min-width: 0; }
.header-form-switch { display: inline-flex; align-items: center; gap: var(--sp-8); padding-top: var(--sp-6); cursor: pointer; }
.header-form-switch input { width: 16px; height: 16px; margin: 0; accent-color: var(--accent); }
.header-form-help { margin: 0; font-size: var(--fs-12); color: var(--muted); }
.header-form-error { margin: 0; font-size: var(--fs-12_5); color: var(--warn); }
.header-form-remove { border: 0; color: var(--muted); padding: var(--sp-4) var(--sp-6); margin-top: 3px; font-size: var(--fs-12); }
.header-form-remove:hover { color: var(--warn); }
.header-form-remove-placeholder { width: 24px; }
.header-form-list { display: grid; gap: var(--sp-5); }
.header-form-list-remove { border: 0; color: var(--muted); padding: var(--sp-2) var(--sp-7); }
.header-form-list-add { justify-self: start; border: 0; color: var(--accent); padding: var(--sp-2) var(--sp-4); font-size: var(--fs-13); }
.header-form-actions { margin-top: 0; align-items: center; }
.header-form-pending { color: var(--muted); font-size: var(--fs-12_5); }
.header-form-add { color: var(--accent); background: var(--accent-soft); border-color: var(--accent); font-weight: 500; padding: var(--sp-4) var(--sp-12); }
.header-form-add:hover:not(:disabled) { background: color-mix(in srgb, var(--accent) 22%, var(--accent-soft)); }
.header-form-yaml-body { display: grid; grid-template-rows: minmax(0, 1fr) auto; gap: var(--sp-6); padding: var(--sp-8) 0; border: 0; }
.header-form-yaml-all {
  width: 100%; min-height: 16em; resize: vertical; color: var(--text); background: var(--code-bg);
  border: 1px solid var(--border); border-radius: var(--r-6); padding: var(--sp-10) var(--sp-12);
}
/* Adding a field: a search box, and the fields in boxes of their own, plainly apart from the panel. */
.header-form-picker { display: grid; gap: var(--sp-8); align-content: start; padding-top: var(--sp-8); }
.header-form-search {
  font: 14px var(--font); font-variation-settings: var(--font-axes); color: var(--text); background: var(--bg); border: 1px solid var(--border);
  border-radius: var(--r-6); padding: var(--sp-6) var(--sp-10); width: 100%; box-sizing: border-box;
}
.header-form-search:focus { outline: 2px solid var(--accent); outline-offset: -1px; }
.header-form-group { border: 1px solid var(--border); border-radius: var(--r-8); background: var(--surface); padding: var(--sp-2) var(--sp-4) var(--sp-4); box-shadow: 0 1px 2px rgb(0 0 0 / 0.06); }
.header-form-group h3 { margin: 8px 8px 2px; font-size: var(--fs-12); font-weight: 600; color: var(--muted); text-transform: uppercase; letter-spacing: 0.05em; }
.header-form-option { display: grid; gap: var(--sp-1); width: 100%; text-align: left; border: 0; padding: var(--sp-6) var(--sp-8); border-radius: var(--r-6); }
.header-form-option:hover:not(:disabled), .header-form-option:focus-visible { background: var(--selected); outline: none; }
.header-form-picker > .header-form-option { border: 1px dashed var(--border); }
.header-form-option-name { font-weight: 500; }
.header-form-option-name code { font-weight: 400; font-size: var(--fs-11_5); color: var(--muted); margin-left: 4px; }
.header-form-option-about { font-size: var(--fs-12_5); color: var(--muted); }
/* On a narrow screen, a field's name above its value. */
@media (max-width: 560px) {
  .header-form-row { grid-template-columns: minmax(0, 1fr) auto; }
  .header-form-label { grid-column: 1 / -1; padding-top: 0; }
}
</style>
