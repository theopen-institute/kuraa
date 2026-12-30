<script setup lang="ts">
// New from template… (0211): the templates, by the folder they are in, one
// chosen; the new document's title, its filename made from it as New file…
// makes one; then made by the host half from the template as it is now, and
// opened. Template for new documents… (step 2): the same list, with nothing (a
// blank document) first, the one the folder names chosen; saved in the folder's
// file. Both list the workspace's shapes that begin documents by name after the
// templates (0591 §2), chosen as a template is.
//
// What is chosen is one string: `t:<path>` a template, `s:<id>` a shape, '' none (blank), `above` what the folder above
// says (1110).
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue';
import type { PageContext, SurfaceFrame } from '@kuraa-writer/page-kit';
import { pathForTitle } from '@kuraa-writer/feature-kit/workspace';
import { today } from './fill.js';
import { DEFAULT, NEW, TEMPLATES } from './routes.js';
import { into, load, mode } from './store.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; surface: SurfaceFrame }>();
const ctx = props.ctx;

type Template = { path: string; title: string; folder: string; begins?: string };
type ShapeOffered = { id: string; name: string };
const templates = shallowRef<Template[] | null>(null);
const shapes = shallowRef<ShapeOffered[]>([]);
const chosen = ref<string | null>(null);
/** What a folder above this one begins new documents with, there to be kept to (1110). */
const above = ref<{ folder: string; title: string } | null>(null);
const asTemplate = (v: string | null) => (v?.startsWith('t:') ? v.slice(2) : null);
const asShape = (v: string | null) => (v?.startsWith('s:') ? v.slice(2) : null);
/** Whether there is anything to choose: a template or a shape. */
const any = computed(() => !!templates.value?.length || shapes.value.length > 0);
const title = ref('');
const error = ref<string | null>(null);
const busy = ref(false);
const titleInput = ref<HTMLInputElement | null>(null);
const folder = into.value;
/** The title the chosen template begins with (`Journal {{date}}`, filled in), kept to until another is typed. */
let given = '';
watch(chosen, (v) => {
  if (title.value === given) title.value = given = templates.value?.find((t) => t.path === asTemplate(v))?.begins ?? '';
});
/** Choosing the folder's template for new documents, not making one: '' is none. */
const asDefault = mode.value === 'default';

const nameOf = (dir: string) => (dir ? dir.slice(dir.lastIndexOf('/') + 1) : null);
const where = nameOf(folder);
/** The templates by the folder they are in, as the list gives them. */
const groups = computed(() => {
  const out = new Map<string, Template[]>();
  for (const t of templates.value ?? []) out.set(t.folder, [...(out.get(t.folder) ?? []), t]);
  return [...out].map(([dir, list]) => ({ dir, name: dir.slice(dir.lastIndexOf('/') + 1), list }));
});
const extensionOf = (p: string) => {
  const name = p.slice(p.lastIndexOf('/') + 1);
  return name.lastIndexOf('.') > 0 ? name.slice(name.lastIndexOf('.')) : '.md';
};
const path = computed(() => (chosen.value && title.value.trim()
  ? pathForTitle(title.value.replace(/\s+/g, ' ').trim(), extensionOf(asTemplate(chosen.value) ?? '.md'), folder ? `${folder}/` : '', ctx.files.list().map((f) => f.path))
  : ''));

onMounted(async () => {
  try {
    const r = await ctx.route(TEMPLATES, { query: { folder, date: today() } });
    templates.value = r.templates;
    shapes.value = r.shapes;
    above.value = r.above;
    const first = r.templates[0] ? `t:${r.templates[0].path}` : r.shapes[0] ? `s:${r.shapes[0].id}` : null;
    const named = r.defaults[folder] ? `t:${r.defaults[folder]}` : r.shapeDefaults[folder] ? `s:${r.shapeDefaults[folder]}` : r.above && !r.blanks.includes(folder) ? 'above' : '';
    chosen.value = asDefault ? named : first;
    if (asDefault) return;
    // The title typed first: the first template is chosen already.
    await nextTick();
    titleInput.value?.focus();
  } catch (e) {
    templates.value = [];
    error.value = ctx.explain(e).text;
  }
});

/** The folder's template for new documents saved ('' none). */
async function setDefault() {
  busy.value = true;
  props.surface.hold(true);
  try {
    const template = asTemplate(chosen.value);
    const shape = asShape(chosen.value);
    await ctx.route(DEFAULT, { body: { folder, template, shape, blank: chosen.value === '' && !!above.value } });
    const title = chosen.value === 'above' ? above.value!.title : template ? templates.value?.find((t) => t.path === template)?.title ?? template : shape ? shapes.value.find((x) => x.id === shape)?.name ?? shape : null;
    ctx.notify(title ? S.defaultSet(title, where) : S.defaultCleared(where));
    void load(ctx);
    props.surface.hold(false);
    props.surface.close();
  } catch (e) {
    error.value = ctx.explain(e).text;
    props.surface.hold(false);
  } finally {
    busy.value = false;
  }
}

async function submit() {
  if (asDefault) await setDefault();
  else await create();
}

async function create() {
  const clean = title.value.replace(/\s+/g, ' ').trim();
  if (!chosen.value) {
    error.value = S.needsTemplate;
    return;
  }
  if (!clean) {
    error.value = S.needsTitle;
    return;
  }
  busy.value = true;
  props.surface.hold(true);
  try {
    const template = asTemplate(chosen.value);
    const shape = asShape(chosen.value);
    const r = await ctx.route(NEW, { body: { ...(shape ? { shape } : { template: template ?? '' }), folder, title: clean, date: today() } });
    ctx.files.changed();
    void load(ctx);
    props.surface.hold(false);
    ctx.files.open(r.path);
    props.surface.close();
  } catch (e) {
    error.value = ctx.explain(e).text;
    props.surface.hold(false);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <form class="templates-dialog" data-testid="new-from-template" @submit.prevent="submit">
    <h3 class="templates-heading">{{ asDefault ? S.defaultHeading(where) : S.heading(where) }}</h3>
    <p v-if="templates === null" class="templates-note">{{ S.loading }}</p>
    <p v-else-if="!any" class="templates-note" data-testid="templates-none">{{ S.none }}</p>
    <template v-else>
      <fieldset class="templates-list">
        <legend>{{ S.chooseTemplate }}</legend>
        <label v-if="asDefault && above" class="templates-choice">
          <input v-model="chosen" type="radio" name="template" value="above" data-testid="template:above" @change="error = null">
          <span>{{ S.asAbove(nameOf(above.folder), above.title) }}</span>
        </label>
        <label v-if="asDefault" class="templates-choice">
          <input v-model="chosen" type="radio" name="template" value="" data-testid="template:blank" @change="error = null">
          <span>{{ S.blank }}</span>
        </label>
        <div v-for="g in groups" :key="g.dir" class="templates-group">
          <p v-if="groups.length > 1" class="templates-folder">{{ g.name }}</p>
          <label v-for="t in g.list" :key="t.path" class="templates-choice">
            <input v-model="chosen" type="radio" name="template" :value="`t:${t.path}`" :data-testid="`template:${t.path}`" @change="error = null">
            <span>{{ t.title }}</span>
          </label>
        </div>
        <div v-if="shapes.length" class="templates-group" data-testid="template-shapes">
          <p class="templates-folder">{{ S.shapesGroup }}</p>
          <label v-for="x in shapes" :key="x.id" class="templates-choice">
            <input v-model="chosen" type="radio" name="template" :value="`s:${x.id}`" :data-testid="`template-shape:${x.id}`" @change="error = null">
            <span>{{ x.name }}</span>
          </label>
        </div>
      </fieldset>
      <label v-if="!asDefault" class="templates-field">
        <span>{{ S.titleLabel }}</span>
        <input ref="titleInput" v-model="title" name="title" :placeholder="S.titlePlaceholder" data-testid="template-title" @input="error = null">
      </label>
      <p v-if="path && !asDefault" class="templates-note" data-testid="template-path">{{ S.savedAs }} <span class="templates-path">{{ path }}</span></p>
    </template>
    <p v-if="error" class="templates-error" role="alert">{{ error }}</p>
    <div class="templates-actions">
      <button type="button" @click="surface.close()">{{ S.cancel }}</button>
      <button v-if="any" type="submit" class="primary" data-testid="template-create" :disabled="busy">{{ asDefault ? S.save : S.create }}</button>
    </div>
  </form>
</template>
