<script setup lang="ts">
// The header, in Document settings (the menu's panel for the open document): the
// document's YAML header as fields to fill in (a title, authors, a bibliography,
// …), or as YAML. Fields the format knows (Pandoc's own) are offered when adding
// one; any other can be added by name. It has no Save button: what was changed
// here is written as the panel closes, however it closes (commit, from the
// menu), as one edit that can be undone; a field that is not valid keeps the
// panel open on it.
//
// Writing from Fields writes only the fields changed here, onto the header as
// it is by then, so someone else's changes to other fields survive. Writing
// YAML writes the whole header (asking first if that would undo someone
// else's change).
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch, type Directive } from 'vue';
import type { HeaderField, HeaderFormContext, OpenDocumentHeader } from '@kuraa-writer/format-kit';
import { emptyRequired, entryFor, mergeHeader, readEntries, today, withRequired, yamlError, type Entry, type FieldsSpec } from './fields.js';
import { BACK, S } from './strings.js';
import HeaderList from './HeaderList.vue';

const props = defineProps<{ ctx: HeaderFormContext; spec: FieldsSpec }>();

/** Goes up whenever the document changes, or its view is opened again: the form tells the header changed meanwhile. */
const version = ref(0);
const stopChanges = props.ctx.onChange(() => version.value++);
onBeforeUnmount(stopChanges);
/**
 * The open document's header, asked each time: none for a moment while the editor opens it again (a feature turned on,
 * its format's editing changed), when the form stays as it is, and what was changed here is not lost.
 */
const liveHeader = (): OpenDocumentHeader | null => {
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
  if (!canSave.value) return askConfirm(S.discardAsk, S.discard, true);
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
  if (p.whole && live() !== opened && !(await askConfirm(S.overwriteAsk, S.saveMine))) return true;
  if (p.text !== live()) header.write(p.text);
  return true;
}
/** The open header, now or once the editor has opened the document again (none, after a while: not written yet). */
function headerBack(ms = 10_000): Promise<OpenDocumentHeader | null> {
  const now = liveHeader();
  if (now) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = (v: OpenDocumentHeader | null) => {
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
  <form class="format-pandoc-header-form" aria-labelledby="header-form-title" data-testid="header" @submit.prevent>
    <div class="format-pandoc-header-top">
      <div class="format-pandoc-header-heading">
        <h3 id="header-form-title">{{ adding ? S.add : S.title }}</h3>
        <p class="muted">{{ S.about(name) }}</p>
      </div>
      <div v-if="!adding" class="format-pandoc-header-segmented" role="tablist" :aria-label="S.editAs">
        <button type="button" role="tab" :aria-selected="mode === 'fields'" :class="{ 'format-pandoc-header-mode-active': mode === 'fields' }" :disabled="!!yamlError(yaml)" data-testid="header-fields-tab" @click="toFields">{{ S.fields }}</button>
        <button type="button" role="tab" :aria-selected="mode === 'yaml'" :class="{ 'format-pandoc-header-mode-active': mode === 'yaml' }" data-testid="header-yaml-tab" @click="toYaml">{{ S.yaml }}</button>
      </div>
    </div>

    <p v-if="changedMeanwhile" class="format-pandoc-header-note" data-testid="header-changed">
      {{ S.changedMeanwhile }}
    </p>
    <p v-if="problem" class="format-pandoc-header-error" role="alert">{{ problem }}</p>

    <!-- Adding a field: Pandoc's, by group, or one of your own. -->
    <div v-if="adding" class="format-pandoc-header-body format-pandoc-header-picker" data-testid="header-picker">
      <input v-model="search" v-focus class="format-pandoc-header-search" type="search" :placeholder="S.search" :aria-label="S.searchLabel" @keydown.enter.prevent="addFirst">
      <button v-if="custom" type="button" class="format-pandoc-header-option" data-testid="header-custom" @click="add(custom)">
        <span class="format-pandoc-header-option-name">{{ S.addCustom(custom) }}</span>
        <span class="format-pandoc-header-option-about">{{ S.customAbout }}</span>
      </button>
      <section v-for="g in groups" :key="g.group" class="format-pandoc-header-group">
        <h3>{{ g.group }}</h3>
        <button v-for="f in g.fields" :key="f.key" type="button" class="format-pandoc-header-option" :data-testid="`header-add:${f.key}`" @click="add(f.key, f)">
          <span class="format-pandoc-header-option-name">{{ f.label }} <code>{{ f.key }}</code></span>
          <span v-if="f.description" class="format-pandoc-header-option-about">{{ f.description }}</span>
        </button>
      </section>
      <p v-if="!groups.length && !custom" class="muted">{{ S.noMatch }}</p>
    </div>

    <!-- The fields. -->
    <div v-else-if="mode === 'fields'" class="format-pandoc-header-body">
      <div v-if="!entries.length" class="format-pandoc-header-empty">
        <p>{{ S.empty }}</p>
        <p class="muted">{{ S.emptyAbout }}</p>
      </div>
      <div v-for="(e, i) in entries" v-show="!hiddenFields.has(e.key)" :key="e.key" class="format-pandoc-header-row" :data-testid="`header-field:${e.key}`">
        <label class="format-pandoc-header-label" :for="fieldId(e.key)">
          <span class="format-pandoc-header-label-name">{{ label(e) }}</span>
          <code v-if="e.field" aria-hidden="true">{{ e.key }}</code>
        </label>
        <div class="format-pandoc-header-value">
          <template v-if="e.kind === 'text'">
            <input :id="fieldId(e.key)" :value="asString(e)" :list="e.field?.choices ? `${fieldId(e.key)}-choices` : undefined" @input="setString(e, $event)">
            <datalist v-if="e.field?.choices" :id="`${fieldId(e.key)}-choices`">
              <option v-for="c in e.field.choices" :key="c" :value="c" />
            </datalist>
          </template>
          <textarea v-else-if="e.kind === 'paragraph'" :id="fieldId(e.key)" :value="asString(e)" rows="3" @input="setString(e, $event)" />
          <div v-else-if="e.kind === 'date'" class="format-pandoc-header-inline">
            <input :id="fieldId(e.key)" :value="asString(e)" :placeholder="S.datePlaceholder" @input="setString(e, $event)">
            <button type="button" @click="e.value = today()">{{ S.today }}</button>
          </div>
          <label v-else-if="e.kind === 'boolean'" class="format-pandoc-header-switch">
            <input :id="fieldId(e.key)" type="checkbox" :checked="e.value === true" @change="e.value = ($event.target as HTMLInputElement).checked">
            <span>{{ e.value ? S.yes : S.no }}</span>
          </label>
          <input v-else-if="e.kind === 'number'" :id="fieldId(e.key)" type="number" step="any" :value="e.value ?? ''" class="format-pandoc-header-number" @input="setNumber(e, $event)">
          <HeaderList v-else-if="e.kind === 'list'" :model-value="(e.value as string[])" @update:model-value="(v) => (e.value = v)" :id-base="fieldId(e.key)" :choices="e.field?.choices" :label="label(e)" />
          <template v-else>
            <textarea
              :id="fieldId(e.key)"
              :value="asString(e)"
              class="format-pandoc-header-yaml"
              spellcheck="false"
              :rows="rows(asString(e))"
              @input="setString(e, $event); checkYaml(e)"
            />
          </template>
          <p v-if="e.error" class="format-pandoc-header-error">{{ e.error }}</p>
          <p v-else-if="missing.includes(e.key)" class="format-pandoc-header-error" data-testid="header-required">{{ needs([e.key]) }}</p>
          <p v-else-if="e.kind === 'yaml' && e.field && e.field.kind !== 'structured'" class="format-pandoc-header-help">{{ S.asYaml(e.field.kind === 'list') }}</p>
          <p v-else-if="e.field?.description" class="format-pandoc-header-help">{{ e.field.description }}</p>
          <p v-else-if="!e.field" class="format-pandoc-header-help">{{ S.own }}</p>
        </div>
        <span v-if="required(e.key)" class="format-pandoc-header-remove-placeholder" />
        <button v-else type="button" class="format-pandoc-header-remove" :title="S.removeField(label(e))" :aria-label="S.removeField(label(e))" @click="remove(i)">✕</button>
      </div>
    </div>

    <!-- The header as YAML. -->
    <div v-else class="format-pandoc-header-body format-pandoc-header-yaml-body">
      <textarea
        v-model="yaml"
        v-focus
        class="format-pandoc-header-yaml format-pandoc-header-yaml-all"
        spellcheck="false"
        :aria-label="S.yamlLabel"
        data-testid="header-yaml"
        placeholder="title: My document&#10;author:&#10;  - Jane Doe"
        @input="yamlEdited = true; problem = null"
      />
      <p v-if="yamlProblem" class="format-pandoc-header-error" role="alert">{{ yamlProblem }}</p>
    </div>

    <div class="modal-actions format-pandoc-header-actions">
      <template v-if="adding">
        <button type="button" @click="adding = false; search = ''">{{ BACK }}</button>
      </template>
      <template v-else>
        <button v-if="mode === 'fields'" type="button" class="format-pandoc-header-add" data-testid="header-add" @click="adding = true">{{ S.addField }}</button>
        <span class="format-pandoc-header-spacer" />
        <!-- No Save: written as the panel closes. Said once something is changed (or why it cannot be yet). -->
        <span v-if="changed" class="format-pandoc-header-pending" data-testid="header-pending">{{ canSave ? S.keptOnClose : S.fixToKeep }}</span>
      </template>
    </div>
  </form>
</template>
