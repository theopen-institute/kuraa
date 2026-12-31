<script setup lang="ts">
// A header field's value edited as its kind says (0210): a checkbox, a text, a
// number, a date, a choice among options, or tags; for the inspector's fields (a
// workspace's own, a set's), so that every component edits a kind of value the
// same way. A value not set but taken from a default is drawn faint (`imputed`),
// and × beside a set one takes it away (the default shows again). What is typed
// is kept as it is left or on Enter; Escape puts back what it was. Tags are
// added on Enter or a comma, each drawn as a chip, coloured where `colourOf` says.
// A date that takes a time (`time`) has a box for it beside the day's, once a day is
// set, and is written `2026-12-09 14:30`, or the day alone where no time is given.
// An empty date is drawn empty, its placeholder in it: WebKit (the desktop app's
// engine) would draw today's date there, faint, as though it were set.
// Tags are shown as they are, not edited, where `plain`: their chips alone, each with its colour.
// `dragTag` makes each tag something to drag (a keyword given to other documents).
// `inputId` names its first box, so that a label beside it, pressed, goes to it.
import { computed, getCurrentInstance, ref, watch, type Directive } from 'vue';

type Kind = 'checkbox' | 'text' | 'number' | 'date' | 'select' | 'tags';
type Value = boolean | number | string | string[] | null;

const props = defineProps<{
  kind: Kind;
  value: Value;
  /** Taken from a default, not written in the document. */
  imputed?: boolean;
  /** A choice's options. */
  options?: string[];
  /** What to offer as it is typed (a text's, tags'). */
  suggestions?: string[];
  /** What it is, for screen readers and its title. */
  label: string;
  placeholder?: string;
  disabled?: boolean;
  /** A date: a time of day may follow the day. */
  time?: boolean;
  /** A tag's colour (CSS), or null for none: its dot, to be pressed where `colour` is listened for. */
  colourOf?: (tag: string) => string | null;
  /** Tags: only shown, without their box, their × and what is typed in. */
  plain?: boolean;
  /** A tag's element made something to drag; how to stop. */
  dragTag?: (element: HTMLElement, tag: string) => () => void;
  testid?: string;
  /** Its first box's id, for a `<label for>` beside it: a press on the field's name goes to it. */
  inputId?: string;
}>();
const emit = defineEmits<{
  /** The value set (null: taken away, the default shown again). */
  set: [value: Value];
  /** A tag's dot clicked: its colour to choose (the element, to show a choice beside). */
  colour: [tag: string, at: HTMLElement];
}>();

/** Whether a press on a tag's dot does anything: `colour` listened for. Else the dot is a dot, not a button. */
const chooses = !!getCurrentInstance()?.vnode.props?.onColour;
const listId = `field-${Math.random().toString(36).slice(2, 9)}`;
const text = ref('');
const asText = (v: Value) => (v === null ? '' : Array.isArray(v) ? '' : String(v));
// (A tag being typed is not the value: kept as the tags, or a new list of the same ones, are given.)
watch(() => (props.kind === 'tags' ? null : props.value), (v) => (text.value = asText(v)), { immediate: true });

/** A date's day and time of day, as written (`2026-12-09 14:30`, `2026-12-09T14:30:00`). */
const dayTime = computed(() => {
  const m = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2})(?::\d{2})?)?/.exec(asText(props.value).trim());
  return { day: m?.[1] ?? '', time: m?.[2] ?? '' };
});
/** A date's day or time changed: written together, the time with no day dropped (null: taken away). */
function keepDayTime(part: 'day' | 'time', v: string) {
  const { day, time } = { ...dayTime.value, ...(part === 'day' ? { day: v.trim() } : { time: v.trim() }) };
  const next = day ? (time ? `${day} ${time}` : day) : null;
  if (next !== (props.imputed ? null : asText(props.value) || null)) emit('set', next);
}

const tags = computed(() => (Array.isArray(props.value) ? props.value : typeof props.value === 'string' && props.value ? [props.value] : []));
/** A tag drawn, dragged as its owner says; each is keyed by its name, so the element is that tag's for good. */
const stops = new WeakMap<HTMLElement, () => void>();
const vDragged: Directive<HTMLElement, string> = {
  mounted(el, { value }) {
    if (props.dragTag) stops.set(el, props.dragTag(el, value));
  },
  beforeUnmount(el) {
    stops.get(el)?.();
  },
};
const choices = computed(() => {
  const list = props.options ?? [];
  const v = typeof props.value === 'string' ? props.value : null;
  return v && !list.includes(v) ? [...list, v] : list;
});
const offered = computed(() => (props.suggestions ?? []).filter((s) => !tags.value.includes(s)));
const isSet = computed(() => !props.imputed && props.value !== null && !(Array.isArray(props.value) && !props.value.length));

/** What was typed in a text, number or date, as its value: set if it changed. */
function keep() {
  const t = text.value.trim();
  let v: Value;
  if (!t) v = null;
  else if (props.kind === 'number') {
    const n = Number(t.replace(/[,_ ]/g, ''));
    if (!Number.isFinite(n)) {
      text.value = asText(props.value);
      return;
    }
    v = n;
  } else v = t;
  if (!props.imputed && JSON.stringify(v) === JSON.stringify(props.value)) return;
  if (props.imputed && v !== null && JSON.stringify(v) === JSON.stringify(props.value)) return;
  if (props.imputed && v === null) return;
  emit('set', v);
}
const revert = (e: KeyboardEvent) => {
  text.value = asText(props.value);
  (e.target as HTMLInputElement).blur();
};

/** A tag added from what is typed (more than one, with commas between). */
function addTags() {
  const add = text.value.split(',').map((t) => t.trim()).filter((t) => t && !tags.value.includes(t));
  text.value = '';
  if (add.length) emit('set', [...(props.imputed ? [] : tags.value), ...new Set(add)]);
}
function removeTag(t: string) {
  const rest = tags.value.filter((x) => x !== t);
  emit('set', rest.length ? rest : null);
}
function tagKey(e: KeyboardEvent) {
  if (e.key === 'Enter' || e.key === ',') {
    e.preventDefault();
    addTags();
  } else if (e.key === 'Backspace' && !text.value && tags.value.length && !props.imputed) {
    removeTag(tags.value[tags.value.length - 1]!);
  } else if (e.key === 'Escape') {
    text.value = '';
  }
}
</script>

<template>
  <div :class="['field-input', `field-input-${kind}`, { 'field-input-imputed': imputed, 'field-input-plain': plain }]" :data-testid="testid">
    <label v-if="kind === 'checkbox'" class="field-input-check">
      <input :id="inputId" type="checkbox" :checked="value === true" :disabled="disabled" :aria-label="label" @change="emit('set', ($event.target as HTMLInputElement).checked)" />
    </label>
    <!-- A default shown stands on the empty choice, not its own, so that picking it is a change: it is then written. -->
    <select v-else-if="kind === 'select'" :id="inputId" :value="typeof value === 'string' && !imputed ? value : ''" :disabled="disabled" :aria-label="label" @change="emit('set', ($event.target as HTMLSelectElement).value || null)">
      <option value="">{{ imputed && typeof value === 'string' && value ? value : '—' }}</option>
      <option v-for="o in choices" :key="o" :value="o">{{ o }}</option>
    </select>
    <template v-else-if="kind === 'tags' && plain">
      <span v-for="t in tags" :key="t" class="field-input-tag" :data-testid="testid ? `${testid}-tag` : undefined">
        <span v-if="colourOf" class="field-input-tag-dot" :style="{ backgroundColor: colourOf(t) ?? 'var(--muted)' }" />
        <span class="field-input-tag-name">{{ t }}</span>
      </span>
    </template>
    <div v-else-if="kind === 'tags'" class="field-input-tags" @click.self="($event.currentTarget as HTMLElement).querySelector('input')?.focus()">
      <span v-for="t in tags" :key="t" v-dragged="t" :class="['field-input-tag', { 'field-input-tag-dragged': dragTag }]" :data-testid="testid ? `${testid}-tag` : undefined">
        <button
          v-if="colourOf && chooses"
          type="button"
          class="field-input-tag-dot"
          :style="{ backgroundColor: colourOf(t) ?? 'var(--muted)' }"
          :title="`Colour of ${t}`"
          :aria-label="`Colour of ${t}`"
          :disabled="disabled"
          @click="emit('colour', t, $event.currentTarget as HTMLElement)"
        />
        <span v-else-if="colourOf" class="field-input-tag-dot" :style="{ backgroundColor: colourOf(t) ?? 'var(--muted)' }" />
        <span class="field-input-tag-name">{{ t }}</span>
        <button v-if="!imputed && !disabled" type="button" class="field-input-tag-x" :aria-label="`Remove ${t}`" :title="`Remove ${t}`" @click="removeTag(t)">×</button>
      </span>
      <input
        :id="inputId"
        v-model="text"
        type="text"
        :list="listId"
        :placeholder="tags.length ? '' : placeholder"
        :disabled="disabled"
        :aria-label="label"
        @keydown="tagKey"
        @change="addTags"
      />
      <datalist :id="listId"><option v-for="s in offered" :key="s" :value="s" /></datalist>
    </div>
    <span v-else-if="kind === 'date' && time" class="field-input-daytime">
      <input :id="inputId" type="date" :class="{ 'field-input-date-empty': !dayTime.day }" :value="dayTime.day" :disabled="disabled" :aria-label="label" @change="keepDayTime('day', ($event.target as HTMLInputElement).value)" />
      <span v-if="!dayTime.day && placeholder" class="field-input-date-placeholder" aria-hidden="true">{{ placeholder }}</span>
      <input
        v-if="dayTime.day"
        type="time"
        :value="dayTime.time"
        :disabled="disabled"
        :aria-label="`${label}: time`"
        :title="`${label}: time (optional)`"
        @change="keepDayTime('time', ($event.target as HTMLInputElement).value)"
      />
    </span>
    <template v-else-if="kind === 'date'">
      <input
        :id="inputId"
        v-model="text"
        type="date"
        :class="{ 'field-input-date-empty': !text }"
        :disabled="disabled"
        :aria-label="label"
        @change="keep"
        @keydown.enter="keep"
        @keydown.esc.stop="revert"
      />
      <span v-if="!text && placeholder" class="field-input-date-placeholder" aria-hidden="true">{{ placeholder }}</span>
    </template>
    <template v-else>
      <input
        :id="inputId"
        v-model="text"
        type="text"
        :inputmode="kind === 'number' ? 'decimal' : undefined"
        :list="kind === 'text' && suggestions?.length ? listId : undefined"
        :placeholder="placeholder"
        :disabled="disabled"
        :aria-label="label"
        @change="keep"
        @keydown.enter="keep"
        @keydown.esc.stop="revert"
      />
      <datalist v-if="kind === 'text' && suggestions?.length" :id="listId"><option v-for="s in suggestions" :key="s" :value="s" /></datalist>
    </template>
    <button v-if="isSet && !plain && kind !== 'tags' && !disabled" type="button" class="field-input-clear" :title="`Clear ${label}`" :aria-label="`Clear ${label}`" @click="emit('set', null)">×</button>
  </div>
</template>

<style>
.field-input { display: flex; align-items: center; gap: var(--sp-4); min-width: 0; }
.field-input > input, .field-input > select { flex: 1; min-width: 0; font: inherit; }
.field-input-imputed > input, .field-input-imputed > select, .field-input-imputed .field-input-tag, .field-input-imputed .field-input-check { opacity: 0.55; }
.field-input-daytime { flex: 1; min-width: 0; display: flex; gap: var(--sp-4); }
.field-input-daytime > input { min-width: 0; font: inherit; }
.field-input:has(> .field-input-date-placeholder), .field-input-daytime { position: relative; }
.field-input-date-empty:not(:focus)::-webkit-datetime-edit { visibility: hidden; }
.field-input-date-placeholder {
  position: absolute; inset: 0 auto 0 0; display: flex; align-items: center; padding: 0 var(--sp-6);
  color: var(--muted); pointer-events: none; white-space: nowrap; overflow: hidden;
}
input:focus + .field-input-date-placeholder { display: none; }
/* Where the engine draws its own empty date (Firefox's dd/mm/yyyy), that alone. */
@supports not selector(::-webkit-datetime-edit) { .field-input-date-placeholder { display: none; } }
.field-input-check { display: flex; align-items: center; min-height: 24px; }
.field-input-plain { flex-wrap: wrap; }
.field-input-clear { flex: none; border: 0; background: none; color: var(--muted); padding: 0 var(--sp-4); font-size: var(--fs-14); line-height: 1; }
.field-input-clear:hover { color: var(--text); }
/* The tags' box: the one inside, not the field itself, whose class by its kind is the same. */
:where(.field-input) > .field-input-tags {
  flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-4); padding: var(--sp-3) var(--sp-4);
  border: 1px solid var(--border); border-radius: var(--r-6); background: var(--bg); cursor: text;
}
.field-input .field-input-tags > input { flex: 1; min-width: 5em; border: 0; outline: none; background: none; box-shadow: none; font: inherit; padding: var(--sp-2); }
.field-input-tag {
  display: inline-flex; align-items: center; gap: var(--sp-4); max-width: 100%; padding: var(--sp-1) var(--sp-4) var(--sp-1) var(--sp-6);
  border-radius: 999px; background: var(--selected); font-size: var(--fs-12); line-height: 1.5;
}
.field-input-tag-dragged { cursor: grab; }
.field-input-tag-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.field-input-tag-dot { width: 8px; height: 8px; padding: 0; border: 0; border-radius: 50%; flex: none; }
button.field-input-tag-dot { cursor: pointer; }
.field-input-tag-x { border: 0; background: none; padding: 0 var(--sp-2); color: var(--muted); font-size: var(--fs-13); line-height: 1; }
.field-input-tag-x:hover { color: var(--text); }
</style>
