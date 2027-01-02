<script setup lang="ts">
// An export style's editor (0471, step 3), in the Export panel: its name and the settings every format takes (fonts,
// size, line spacing, paper, margins, columns, page numbers, contents, numbered sections), saved into its file as they
// change, a moment after the last change, where they are settings a style may have; what else its file says is kept
// (the host's SAVE). A new style (`initial.id` null) is made at its first save, and named from its name.
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue';
import type { PageContext } from '@kuraa-writer/page-kit';
import { BUNDLED_FACES } from '@kuraa-writer/theme-kit';
import { FIELDS, SAVE, type Fields, type StyleView } from './routes.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; initial: { id: string | null; name: string; description: string | null; fields: StyleView['fields'] } }>();
const emit = defineEmits<{ saved: [id: string, made: boolean]; close: [] }>();

const NUMBERINGS = ['1', 'i', 'I', '1 / 1'];
const PAPERS = ['a4', 'a5', 'a6', 'us-letter', 'us-legal', 'us-executive', 'iso-b5', 'jis-b5'];
/** Typst's own (every PDF has them), Kuraa's (1159), then those most computers have. */
const FONTS = ['Libertinus Serif', 'New Computer Modern', 'DejaVu Sans Mono', ...new Set(BUNDLED_FACES.map((f) => f.label)), 'Georgia', 'Palatino', 'Times New Roman', 'Helvetica', 'Courier New'];

const f = props.initial.fields;
const shown = (v: number | null) => (v === null ? '' : String(v));
const form = reactive({
  name: props.initial.name,
  description: props.initial.description ?? '',
  mainfont: f.mainfont ?? '',
  monofont: f.monofont ?? '',
  fontsize: shown(f.fontsize),
  linestretch: shown(f.linestretch),
  papersize: f.papersize ?? '',
  margin: f.margin ?? '',
  columns: shown(f.columns),
  pageNumbering: f.pageNumbering ?? '',
  toc: f.toc === true,
  numbered: f.numbered === true,
});
const papers = computed(() => (form.papersize && !PAPERS.includes(form.papersize) ? [form.papersize, ...PAPERS] : PAPERS));
const numberings = computed(() => (form.pageNumbering && !NUMBERINGS.includes(form.pageNumbering) ? [form.pageNumbering, ...NUMBERINGS] : NUMBERINGS));

/** The style as the form has it, as SAVE takes it: '' none, numbers read; false, where the file had it so, kept false. */
function fields(): Fields {
  const t = (v: string) => v.trim() || null;
  // A number input's model is a number once one is typed (Vue reads it so), '' when it is empty.
  const n = (v: string | number) => (typeof v === 'number' ? v : v.trim() ? Number(v.replace(',', '.')) : null);
  return {
    mainfont: t(form.mainfont),
    monofont: t(form.monofont),
    fontsize: n(form.fontsize),
    linestretch: n(form.linestretch),
    papersize: t(form.papersize),
    margin: t(form.margin)?.replace(/\s+/g, '') ?? null,
    sides: f.sides,
    columns: n(form.columns),
    pageNumbering: t(form.pageNumbering),
    toc: form.toc ? true : f.toc === false ? false : null,
    numbered: form.numbered ? true : f.numbered === false ? false : null,
  };
}

let id = props.initial.id;
const status = ref<string | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;
/** Saves one after another, the last change always saved. */
let saving: Promise<void> = Promise.resolve();
onBeforeUnmount(() => {
  if (timer !== undefined) {
    clearTimeout(timer);
    void save();
  }
});

function save(): Promise<void> {
  timer = undefined;
  const checked = FIELDS.safeParse(fields());
  const name = form.name.trim();
  if (!checked.success || !name) {
    status.value = S.notSaved(!name ? 'a style needs a name' : `${checked.error!.issues[0]!.path.join('.')}: ${checked.error!.issues[0]!.message}`);
    return saving;
  }
  const body = { name, description: form.description.trim() || null, fields: checked.data };
  saving = saving.then(async () => {
    status.value = S.saving;
    try {
      const made = id === null;
      const r = await props.ctx.route(SAVE, { body: { id, ...body } });
      id = r.id;
      status.value = S.saved;
      emit('saved', r.id, made);
    } catch (e) {
      status.value = S.notSaved(props.ctx.explain(e).text);
    }
  });
  return saving;
}

watch(form, () => {
  clearTimeout(timer);
  status.value = null;
  timer = setTimeout(() => void save(), 700);
});

async function close() {
  if (timer !== undefined) {
    clearTimeout(timer);
    await save();
  } else await saving;
  emit('close');
}
</script>

<template>
  <form class="preview-style-editor" data-testid="style-editor" @submit.prevent="close">
    <div class="preview-style-editor-head">
      <strong>{{ S.editing(form.name.trim() || initial.name) }}</strong>
      <span class="muted" role="status" data-testid="style-editor-status">{{ status }}</span>
      <button type="submit" class="primary" data-testid="style-editor-done">{{ S.finish }}</button>
    </div>
    <label class="preview-style-field preview-style-wide">
      <span>{{ S.name }}</span>
      <input v-model="form.name" type="text" maxlength="80" data-testid="style-name" />
    </label>
    <label class="preview-style-field preview-style-wide">
      <span>{{ S.description }}</span>
      <input v-model="form.description" type="text" maxlength="300" data-testid="style-description" />
    </label>
    <label class="preview-style-field">
      <span>{{ S.mainfont }}</span>
      <input v-model="form.mainfont" type="text" list="preview-style-fonts" :placeholder="S.notSaid" data-testid="style-mainfont" />
    </label>
    <label class="preview-style-field">
      <span>{{ S.monofont }}</span>
      <input v-model="form.monofont" type="text" list="preview-style-fonts" :placeholder="S.notSaid" data-testid="style-monofont" />
    </label>
    <datalist id="preview-style-fonts">
      <option v-for="n in FONTS" :key="n" :value="n" />
    </datalist>
    <label class="preview-style-field">
      <span>{{ S.fontsize }}</span>
      <input v-model="form.fontsize" type="number" min="5" max="72" step="0.5" :placeholder="S.notSaid" data-testid="style-fontsize" />
    </label>
    <label class="preview-style-field">
      <span>{{ S.linestretch }}</span>
      <input v-model="form.linestretch" type="number" min="0.5" max="4" step="0.1" :placeholder="S.notSaid" data-testid="style-linestretch" />
    </label>
    <label class="preview-style-field">
      <span>{{ S.papersize }}</span>
      <select v-model="form.papersize" data-testid="style-papersize">
        <option value="">{{ S.notSaid }}</option>
        <option v-for="p in papers" :key="p" :value="p">{{ S.papers[p] ?? p }}</option>
      </select>
    </label>
    <label class="preview-style-field">
      <span>{{ S.margin }}</span>
      <input v-model="form.margin" type="text" :placeholder="f.sides ? S.marginSides : S.notSaid" data-testid="style-margin" />
    </label>
    <label class="preview-style-field">
      <span>{{ S.columns }}</span>
      <select v-model="form.columns" data-testid="style-columns">
        <option value="">{{ S.notSaid }}</option>
        <option v-for="n in ['1', '2', '3', '4']" :key="n" :value="n">{{ n }}</option>
      </select>
    </label>
    <label class="preview-style-field">
      <span>{{ S.pageNumbering }}</span>
      <select v-model="form.pageNumbering" data-testid="style-page-numbering">
        <option value="">{{ S.notSaid }}</option>
        <option v-for="n in numberings" :key="n" :value="n">{{ S.numberings[n] ?? n }}</option>
      </select>
    </label>
    <label class="preview-style-check"><input v-model="form.toc" type="checkbox" data-testid="style-toc" /> {{ S.toc }}</label>
    <label class="preview-style-check"><input v-model="form.numbered" type="checkbox" data-testid="style-numbered" /> {{ S.numbered }}</label>
  </form>
</template>
