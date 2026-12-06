<script setup lang="ts">
// New from template… (0211): the templates, by the folder they are in, one
// chosen; the new document's title, its filename made from it as New file…
// makes one; then made by the host half from the template as it is now, and
// opened. Template for new documents… (step 2): the same list, with nothing (a
// blank document) first, the one the folder names chosen; saved in the folder's
// file.
import { computed, nextTick, onMounted, ref, shallowRef } from 'vue';
import type { PageContext, SurfaceFrame } from '@kuraa-writer/feature-kit/client';
import { pathForTitle } from '@kuraa-writer/feature-kit/workspace';
import { DEFAULT, NEW, TEMPLATES } from './routes.js';
import { into, load, mode } from './store.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; surface: SurfaceFrame }>();
const ctx = props.ctx;

type Template = { path: string; title: string; folder: string };
const templates = shallowRef<Template[] | null>(null);
const chosen = ref<string | null>(null);
const title = ref('');
const error = ref<string | null>(null);
const busy = ref(false);
const titleInput = ref<HTMLInputElement | null>(null);
const folder = into.value;
/** Choosing the folder's template for new documents, not making one: '' is none. */
const asDefault = mode.value === 'default';

const where = folder ? folder.slice(folder.lastIndexOf('/') + 1) : null;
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
  ? pathForTitle(title.value.replace(/\s+/g, ' ').trim(), extensionOf(chosen.value), folder ? `${folder}/` : '', ctx.files.list().map((f) => f.path))
  : ''));

onMounted(async () => {
  try {
    const r = await ctx.route(TEMPLATES);
    templates.value = r.templates;
    chosen.value = asDefault ? (r.defaults[folder] ?? '') : (r.templates[0]?.path ?? null);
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
    const template = chosen.value || null;
    await ctx.route(DEFAULT, { body: { folder, template } });
    const title = template ? templates.value?.find((t) => t.path === template)?.title ?? template : null;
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
    const r = await ctx.route(NEW, { body: { template: chosen.value, folder, title: clean } });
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
    <p v-else-if="!templates.length" class="templates-note" data-testid="templates-none">{{ S.none }}</p>
    <template v-else>
      <fieldset class="templates-list">
        <legend>{{ S.chooseTemplate }}</legend>
        <label v-if="asDefault" class="templates-choice">
          <input v-model="chosen" type="radio" name="template" value="" data-testid="template:blank" @change="error = null">
          <span>{{ S.blank }}</span>
        </label>
        <div v-for="g in groups" :key="g.dir" class="templates-group">
          <p v-if="groups.length > 1" class="templates-folder">{{ g.name }}</p>
          <label v-for="t in g.list" :key="t.path" class="templates-choice">
            <input v-model="chosen" type="radio" name="template" :value="t.path" :data-testid="`template:${t.path}`" @change="error = null">
            <span>{{ t.title }}</span>
          </label>
        </div>
      </fieldset>
      <p v-if="asDefault" class="templates-note">{{ S.defaultNote }}</p>
      <label v-else class="templates-field">
        <span>{{ S.titleLabel }}</span>
        <input ref="titleInput" v-model="title" name="title" :placeholder="S.titlePlaceholder" data-testid="template-title" @input="error = null">
      </label>
      <p v-if="path && !asDefault" class="templates-note" data-testid="template-path">{{ S.savedAs }} <span class="templates-path">{{ path }}</span></p>
    </template>
    <p v-if="error" class="templates-error" role="alert">{{ error }}</p>
    <div class="templates-actions">
      <button type="button" @click="surface.close()">{{ S.cancel }}</button>
      <button v-if="templates?.length" type="submit" class="primary" data-testid="template-create" :disabled="busy">{{ asDefault ? S.save : S.create }}</button>
    </div>
  </form>
</template>

<style>
.templates-dialog { display: grid; gap: var(--sp-10); padding: var(--sp-14) var(--sp-16); width: min(420px, 90vw); }
.templates-heading { margin: 0; font-size: var(--fs-15); }
.templates-note { margin: 0; color: var(--muted); font-size: var(--fs-12); }
.templates-path { font-family: var(--mono, ui-monospace, monospace); color: var(--text); }
.templates-list { margin: 0; padding: 0; border: 0; display: grid; gap: var(--sp-6); max-height: 50vh; overflow: auto; }
.templates-list > legend { padding: 0; margin-bottom: 4px; color: var(--muted); font-size: var(--fs-12); }
.templates-group { display: grid; gap: var(--sp-2); }
.templates-folder { margin: 4px 0 0; color: var(--muted); font-size: var(--fs-12); font-weight: 600; }
.templates-choice { display: flex; align-items: center; gap: var(--sp-8); padding: var(--sp-3) var(--sp-4); border-radius: var(--r-4); cursor: pointer; }
.templates-choice:hover { background: color-mix(in srgb, var(--accent) 8%, transparent); }
.templates-field { display: grid; gap: var(--sp-3); }
.templates-field > span { color: var(--muted); font-size: var(--fs-12); }
.templates-field > input { font: inherit; }
.templates-error { margin: 0; color: var(--warn); font-size: var(--fs-13); }
.templates-actions { display: flex; gap: var(--sp-8); justify-content: flex-end; }
</style>
