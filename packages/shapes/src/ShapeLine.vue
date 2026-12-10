<script setup lang="ts">
// Under an open document's title (0586 §6): its shapes' fields that say `under: true`, each edited as its type says
// (a link to a document chosen from those of the shapes it names; a text, a number, a date, a choice as the inspector
// edits them), and what the document lacks of its shapes, counted, each with a way to put it right where one is plain
// (a section added, fixed words put back, a link chosen). Checked here, on the document as it is being edited, by
// format-kit's checker; nothing is changed but by a press. Nothing drawn where no shape applies.
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import type { PageContext } from '@kuraa-writer/page-kit';
import type { TitleDocument } from '@kuraa-writer/editor/contract';
import FieldInput from '@kuraa-writer/feature-ui/FieldInput.vue';
import { documentIdOf } from '@kuraa-writer/format-kit';
import { SHAPE_VERSION_FIELD, versionWritten, type Shape, type ShapeField, type ShapeFinding } from '@kuraa-writer/format-kit/shapes';
import { checkDocument, type Checked } from './check.js';
import { chooseDocument, shapeNames } from './choose.js';
import { repairEdit } from './repairs.js';
import { known, type ShapedDocument } from './store.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; document: TitleDocument }>();
const ctx = props.ctx;
const doc = props.document;
const path = doc.path();
const type = ctx.files.typeOf(path);

const checked = shallowRef<Checked[]>([]);
const fields = shallowRef<Record<string, unknown>>({});
const readOnly = ref(doc.readOnly());

/** The document checked against the shapes that apply to it, as it is now. */
function check() {
  const view = doc.view();
  if (!view || !type) {
    checked.value = [];
    return;
  }
  const r = checkDocument(type, view.state.doc, path);
  fields.value = r.fields;
  checked.value = r.checked;
}

// Checked again a moment after each edit, and when what is known of shapes changes.
let timer: ReturnType<typeof setTimeout> | undefined;
const stop = doc.onDocument(() => {
  readOnly.value = doc.readOnly();
  clearTimeout(timer);
  timer = setTimeout(check, 250);
});
watch(known, check, { immediate: true });
onBeforeUnmount(() => {
  stop();
  clearTimeout(timer);
});

// ── Its fields ────────────────────────────────────────────────────────────

/** The fields its shapes put under the title, each once (the first shape's, where two name one). */
const shown = computed(() => {
  const seen = new Set<string>();
  const out: ShapeField[] = [];
  for (const { shape } of checked.value) {
    for (const f of shape.fields) {
      if (!f.under || seen.has(f.id)) continue;
      seen.add(f.id);
      out.push(f);
    }
  }
  return out;
});

/**
 * The version of a shape the document says it was written to, brought up to `version`: a number where it is of one
 * shape and says it so; else a list by id, each of its shapes' versions as it said them.
 */
function setVersion(shape: Shape, version: number) {
  const header = doc.header();
  if (!header || readOnly.value) return;
  const had = fields.value[SHAPE_VERSION_FIELD];
  if (checked.value.length <= 1 && (typeof had !== 'object' || had === null)) return void header.set({ [SHAPE_VERSION_FIELD]: version });
  const each: Record<string, number> = {};
  for (const c of checked.value) {
    const w = versionWritten(fields.value, c.shape.id);
    if (w !== null && !Number.isNaN(w)) each[c.shape.id] = w;
  }
  header.set({ [SHAPE_VERSION_FIELD]: { ...each, [shape.id]: version } });
}

/** A field's values as written, a list (one value, or a list). */
const valuesOf = (v: unknown): string[] => (Array.isArray(v) ? v : v === undefined || v === null || v === '' ? [] : [v]).map((x) => String(x).trim()).filter(Boolean);
/** A link's target as written: `doc:k7f3q2`, `[doc:k7f3q2](doc:k7f3q2)`, `<doc:k7f3q2>`. */
const targetOf = (s: string) => (/^\[[^\]]*\]\(([^)\s]+)\)$/.exec(s)?.[1] ?? s).replace(/^<|>$/g, '');

/** A link field's documents: each value, the document it names (null: none found), and its words. */
function linked(f: ShapeField): { value: string; doc: ShapedDocument | null; words: string }[] {
  const k = known.value;
  return valuesOf(fields.value[f.id]).map((value) => {
    const t = targetOf(value);
    const id = documentIdOf(t);
    const d = (id ? k.byId.get(id) : k.byPath.get(t)) ?? null;
    return { value, doc: d, words: d?.title ?? d?.path.slice(d.path.lastIndexOf('/') + 1) ?? t };
  });
}

function setField(f: ShapeField, value: unknown) {
  const header = doc.header();
  if (!header || readOnly.value) return;
  header.set({ [f.id]: value === '' || (Array.isArray(value) && !value.length) ? null : value });
}

/** A link field's document taken away. */
function unlink(f: ShapeField, value: string) {
  if (f.type.kind !== 'doclink') return;
  const rest = valuesOf(fields.value[f.id]).filter((v) => v !== value);
  setField(f, f.type.many ? rest : (rest[0] ?? null));
}

/** The names of the shapes a link field names, for people. */
const namesOf = (f: ShapeField) => (f.type.kind === 'doclink' ? shapeNames(f.type.shapes) : []);

/** A document chosen for a link field, from those of the shapes it names (given an id where it has none). */
async function choose(f: ShapeField, at: HTMLElement) {
  if (f.type.kind !== 'doclink' || readOnly.value) return;
  const had = new Set(linked(f).map((l) => l.doc?.path).filter((p): p is string => !!p));
  const chosen = await chooseDocument(ctx, { wanted: f.type.shapes, except: new Set([path, ...had]), at });
  if (!chosen || f.type.kind !== 'doclink') return;
  setField(f, f.type.many ? [...valuesOf(fields.value[f.id]), chosen.href] : chosen.href);
}

type InputKind = 'checkbox' | 'text' | 'number' | 'date' | 'select' | 'tags';
type InputValue = boolean | number | string | string[] | null;
const inputKind = (f: ShapeField): InputKind => (f.type.kind === 'code' || f.type.kind === 'doclink' ? 'text' : f.type.kind);
function inputValue(f: ShapeField): InputValue {
  const v = fields.value[f.id];
  if (v === undefined || v === null) return null;
  if (f.type.kind === 'checkbox') return v === true || v === 'true';
  if (f.type.kind === 'tags') return valuesOf(v);
  if (f.type.kind === 'number') return typeof v === 'number' ? v : Number.isFinite(Number(v)) ? Number(v) : String(v);
  return Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : String(v);
}
/** A field empty that must not be. */
const wanting = (f: ShapeField) => f.required && !valuesOf(fields.value[f.id]).length && fields.value[f.id] !== false;

// ── What it lacks ─────────────────────────────────────────────────────────

const findings = computed(() => checked.value.flatMap(({ shape, result }) => result.findings.map((f) => ({ shape, finding: f }))));
const open = ref(false);
watch(() => findings.value.length, (n) => {
  if (!n) open.value = false;
});

/** What a finding's repair is called, where it has one this line can do. */
function repairLabel(shape: Shape, f: ShapeFinding): string | null {
  const r = f.repair;
  if (!r || readOnly.value) return null;
  if (r.t === 'add-section') return S.addSection(r.heading);
  if (r.t === 'restore-text') return S.putBack;
  if (r.t === 'set-version') return S.markVersion(r.version);
  const field = shape.fields.find((x) => x.id === r.field);
  return field?.type.kind === 'doclink' ? S.chooseLink : null;
}

function repair(shape: Shape, f: ShapeFinding, at: HTMLElement) {
  const r = f.repair;
  const view = doc.view();
  if (!r || !view || !type || readOnly.value) return;
  if (r.t === 'set-field') {
    const field = shape.fields.find((x) => x.id === r.field);
    if (field) void choose(field, at);
    return;
  }
  if (r.t === 'set-version') return setVersion(shape, r.version);
  const tr = repairEdit(view.state, type, shape, r);
  if (tr) view.dispatch(tr);
}
</script>

<template>
  <div v-if="shown.length || findings.length" :class="['shapes-line', { 'shapes-line-open': open }]" role="group" :aria-label="S.line" data-testid="shape-line">
    <span v-for="f in shown" :key="f.id" :class="['shapes-field', `shapes-${f.type.kind}`, { 'shapes-wanting': wanting(f) }]" :data-testid="`shape-field-${f.id}`">
      <span class="shapes-name">{{ f.label }}</span>
      <template v-if="f.type.kind === 'doclink'">
        <span v-for="l in linked(f)" :key="l.value" :class="['shapes-link', { 'shapes-link-missing': !l.doc }]">
          <button type="button" class="shapes-link-open" :title="l.doc ? l.doc.path : S.notFound" :disabled="!l.doc" @click="l.doc && ctx.files.open(l.doc.path)">{{ l.words }}</button>
          <button v-if="!readOnly" type="button" class="shapes-link-remove" :aria-label="S.unlink(l.words)" :title="S.unlink(l.words)" @click="unlink(f, l.value)">×</button>
        </span>
        <button
          v-if="!readOnly && (f.type.many || !linked(f).length)"
          type="button"
          class="shapes-choose"
          :data-testid="`shape-choose-${f.id}`"
          @click="choose(f, $event.currentTarget as HTMLElement)"
        >{{ linked(f).length ? S.chooseMore : S.choose(namesOf(f)) }}</button>
        <span v-else-if="readOnly && !linked(f).length" class="shapes-empty">{{ S.empty }}</span>
      </template>
      <FieldInput
        v-else
        :kind="inputKind(f)"
        :value="inputValue(f)"
        :options="f.type.kind === 'select' ? f.type.values : undefined"
        :label="f.label"
        :placeholder="wanting(f) ? S.wanted : S.empty"
        :disabled="readOnly"
        @set="(v) => setField(f, v)"
      />
    </span>
    <button
      v-if="findings.length"
      type="button"
      class="shapes-count"
      :aria-expanded="open"
      data-testid="shape-findings"
      @click="open = !open"
    >{{ S.findings(findings.length) }}</button>
    <ul v-if="open && findings.length" class="shapes-findings" data-testid="shape-findings-list">
      <li v-for="(x, i) in findings" :key="i" class="shapes-finding">
        <span>{{ checked.length > 1 ? `${x.shape.name}: ` : '' }}{{ x.finding.says }}</span>
        <button
          v-if="repairLabel(x.shape, x.finding)"
          type="button"
          class="shapes-repair"
          :data-testid="`shape-repair-${i}`"
          @click="repair(x.shape, x.finding, $event.currentTarget as HTMLElement)"
        >{{ repairLabel(x.shape, x.finding) }}</button>
      </li>
    </ul>
  </div>
</template>
