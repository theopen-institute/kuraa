<script setup lang="ts">
// Under an open document's title (0586 §6): what kind of document it is, its shape's name (0594), a press on it
// offering the other kinds its header field may name and what the document lacks of its shape, each with a way to put
// it right where one is plain (a section added, fixed words put back, a link chosen); then its shapes' fields that say
// `under: true`, after it on the same line past a divider, each edited as its type says (a link to a document chosen from those of the shapes it names; a text, a
// number, a date, a choice as the inspector edits them). Checked here, on the document as it is being edited, by
// format-kit's checker; nothing is changed but by a press. Nothing drawn where no shape applies. A field's name, pressed,
// goes to its box (a label for it). A date not set offers the dates the document's other fields say (0602: an
// import's `created-time: 2025-12-13`), taken at a press.
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import type { PageContext } from '@kuraa-writer/page-kit';
import type { TitleDocument } from '@kuraa-writer/editor/contract';
import FieldInput from '@kuraa-writer/feature-ui/FieldInput.vue';
import { documentIdOf } from '@kuraa-writer/format-kit';
import { appliesTo, dateIn, SHAPE_VERSION_FIELD, versionWritten, type Shape, type ShapeField, type ShapeFinding } from '@kuraa-writer/format-kit/shapes';
import { basesOf } from './contract.js';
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
/** A field's box's id, for its name's label (unique to this line: a document may be open twice). */
const lineId = `shape-${Math.random().toString(36).slice(2, 9)}`;
const idOf = (f: ShapeField) => `${lineId}-${f.id}`;
/** Fields that say what a document is, not when: never offered as a date. */
const NOT_DATES = new Set(['title', 'kuraa-document-id', 'document-id', SHAPE_VERSION_FIELD]);
/** A date field not set: the dates the document's other fields say, each as the field would take it (0602). */
function datesOffered(f: ShapeField): { field: string; date: string }[] {
  if (f.type.kind !== 'date' || readOnly.value || valuesOf(fields.value[f.id]).length) return [];
  const time = f.type.time === true;
  return Object.entries(fields.value).flatMap(([field, v]) => {
    const date = field === f.id || NOT_DATES.has(field) ? null : dateIn(v, time);
    return date ? [{ field, date }] : [];
  });
}
/** A date taken from another field: the one there is, or one chosen among several. */
async function takeDate(f: ShapeField, at: HTMLElement) {
  const offered = datesOffered(f);
  const chosen = offered.length === 1 ? offered[0]!.date : await ctx.window.choose(offered.map((o) => ({ label: S.dateIn(o.field, o.date), value: o.date, testid: `shape-date-from-${o.field}` })), { at });
  if (chosen) setField(f, chosen);
}

/** A field empty that must not be. */
const wanting = (f: ShapeField) => f.required && !valuesOf(fields.value[f.id]).length && fields.value[f.id] !== false;

// ── Its kind, and what it lacks ───────────────────────────────────────────

/** What a document lacks of each of its shapes. */
const findingsOf = (shape: Shape) => checked.value.find((c) => c.shape === shape)?.result.findings ?? [];
const lacking = (shape: Shape) => findingsOf(shape).length > 0;

/** The header field a shape applies to this document by, and the value it has there (none: by its folder or type). */
function appliedBy(shape: Shape): { field: string; is: string } | null {
  for (const a of shape.applies) if ('field' in a && appliesTo({ ...shape, applies: [a] }, { path, fields: fields.value })) return a;
  return null;
}

/**
 * The kinds the document may be made instead (0594): for each other value of the field its shape applies by, the shape
 * in effect for it (a workspace's in place of the one it extends), in the order shapes are known.
 */
function otherKinds(shape: Shape): { is: string; shape: Shape }[] {
  const by = appliedBy(shape);
  if (!by) return [];
  const all = known.value.shapes;
  const byValue = new Map<string, Shape[]>();
  for (const s of all.values()) {
    for (const a of s.applies) {
      if (!('field' in a) || a.field !== by.field || a.is === by.is) continue;
      byValue.set(a.is, [...(byValue.get(a.is) ?? []), s]);
    }
  }
  return [...byValue].map(([is, shapes]) => {
    const replaced = new Set(shapes.flatMap((s) => basesOf(all, s.id)));
    return { is, shape: shapes.find((s) => !replaced.has(s.id)) ?? shapes[0]! };
  });
}

/** The document made of another kind: its field's value that names this one, the other's (in a list, in its place). */
function setKind(shape: Shape, is: string) {
  const by = appliedBy(shape);
  const header = doc.header();
  if (!by || !header || readOnly.value) return;
  const had = fields.value[by.field];
  header.set({ [by.field]: Array.isArray(had) ? had.map((x) => (String(x) === by.is ? is : x)) : is });
}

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

/** Whether a press on a shape's name offers anything: another kind, or what the document lacks. */
const offers = (shape: Shape) => (!readOnly.value && otherKinds(shape).length > 0) || lacking(shape);

type Chosen = { kind: string } | { finding: ShapeFinding };

/** Its kind pressed: the kinds it may be instead, its own ticked, then what it lacks, each put right where it can be. */
async function chooseKind(shape: Shape, at: HTMLElement) {
  const others = readOnly.value ? [] : otherKinds(shape);
  const kinds = others.length ? [{ is: appliedBy(shape)!.is, shape }, ...others] : [];
  const findings = findingsOf(shape);
  const items = [
    ...kinds.map((k) => ({ label: k.shape.name, value: { kind: k.is } as Chosen, checked: k.shape === shape, testid: `shape-kind-${k.is}` })),
    ...findings.map((f, i) => {
      const r = repairLabel(shape, f);
      return { label: r ? S.lacksWithRepair(f.says, r) : f.says, value: { finding: f } as Chosen, disabled: !r, divided: i === 0 && kinds.length > 0, testid: `shape-repair-${i}` };
    }),
  ];
  const chosen = await ctx.window.choose(items, { at });
  if (!chosen) return;
  if ('kind' in chosen) {
    if (chosen.kind !== appliedBy(shape)?.is) setKind(shape, chosen.kind);
  } else repair(shape, chosen.finding, at);
}
</script>

<template>
  <div v-if="checked.length" class="shapes-line" role="group" :aria-label="S.line" data-testid="shape-line">
    <span class="shapes-kinds">
      <template v-for="(c, i) in checked" :key="c.shape.id">
        <span v-if="i" class="shapes-kind-sep" aria-hidden="true">·</span>
        <button
          v-if="offers(c.shape)"
          type="button"
          :class="['shapes-kind', { 'shapes-kind-lacking': lacking(c.shape) }]"
          :title="lacking(c.shape) ? S.kindLacking(c.shape.name, findingsOf(c.shape).length) : S.kindChange(c.shape.name)"
          aria-haspopup="menu"
          data-testid="shape-kind"
          @click="chooseKind(c.shape, $event.currentTarget as HTMLElement)"
        >{{ c.shape.name }}</button>
        <span v-else class="shapes-kind" data-testid="shape-kind">{{ c.shape.name }}</span>
      </template>
    </span>
    <span v-if="shown.length" class="shapes-divider" aria-hidden="true"></span>
    <span v-for="f in shown" :key="f.id" :class="['shapes-field', `shapes-${f.type.kind}`, { 'shapes-wanting': wanting(f) }]" :data-testid="`shape-field-${f.id}`">
      <span v-if="f.type.kind === 'doclink'" class="shapes-name">{{ f.label }}</span>
      <label v-else class="shapes-name" :for="idOf(f)">{{ f.label }}</label>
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
        :time="f.type.kind === 'date' && f.type.time"
        :label="f.label"
        :input-id="idOf(f)"
        :placeholder="wanting(f) ? S.wanted : S.empty"
        :disabled="readOnly"
        @set="(v) => setField(f, v)"
      />
      <button
        v-if="datesOffered(f).length"
        type="button"
        class="shapes-choose"
        :title="S.takeDateAbout"
        :data-testid="`shape-take-date-${f.id}`"
        @click="takeDate(f, $event.currentTarget as HTMLElement)"
      >{{ datesOffered(f).length === 1 ? S.takeDate(datesOffered(f)[0]!.field, datesOffered(f)[0]!.date) : S.takeDateFrom }}</button>
    </span>
  </div>
</template>
