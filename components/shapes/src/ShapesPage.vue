<script setup lang="ts">
// The page of shapes (0586 §9, step 4): every shape the workspace's documents may have, those its components define and
// those written in it (`.kuraa/shapes/<id>.yml`), each with what it applies to, how many documents it applies to, how
// firmly it is kept, and what will not do in it. A file of the workspace's is opened to be edited as text; a component's
// is changed for this workspace by a new file extending it; and a new one is begun from nothing.
import { computed, ref, watch } from 'vue';
import type { PageContext } from '@kuraa-writer/page-kit';
import type { Shape, ShapeApplies } from './contract.js';
import { basesOf, type ShapeGiven, type ShapeProblem } from './contract.js';
import { MAKE_SHAPE, TEMPLATES_BEHIND, UPDATE_TEMPLATE } from './routes.js';
import { known } from './store.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext }>();

interface Row {
  id: string;
  shape: Shape | null;
  given: ShapeGiven;
  problems: ShapeProblem[];
  count: number;
}

const idOf = (g: ShapeGiven) => (g.value && typeof g.value === 'object' && typeof (g.value as { id?: unknown }).id === 'string' ? (g.value as { id: string }).id : null);

/** Each shape given, the components' then the workspace's, with what was said of it; a file of no shape after them. */
const rows = computed(() => {
  const k = known.value;
  const out: Row[] = [];
  const said = new Set<ShapeProblem>();
  const ordered = [...k.given.filter((g) => !g.file), ...k.given.filter((g) => g.file)];
  const kept = new Map<string, ShapeGiven>();
  for (const g of ordered) {
    const id = idOf(g);
    if (id !== null && !kept.has(id)) kept.set(id, g);
  }
  for (const g of ordered) {
    const id = idOf(g);
    const problems = k.problems.filter((p) => p.from === g.from && (p.file ?? null) === (g.file ?? null) && p.shape === id);
    problems.forEach((p) => said.add(p));
    // A shape passed over for another of its id is that other's, not this one's.
    const shape = id !== null && kept.get(id) === g ? (k.shapes.get(id) ?? null) : null;
    out.push({ id: id ?? g.file ?? g.from, shape, given: g, problems, count: shape ? k.documents.filter((d) => ownShape(d.shapes, shape.id)).length : 0 });
  }
  // A file that is not YAML gives no shape at all.
  for (const p of k.problems) {
    if (said.has(p) || !p.file) continue;
    out.push({ id: p.file, shape: null, given: { from: p.from, file: p.file, value: null }, problems: [p], count: 0 });
  }
  return out;
});
/** Whether a document's shapes have this one as their own: not only as the base of another of them, which takes its place. */
function ownShape(of: readonly string[], id: string): boolean {
  return of.includes(id) && !of.some((s) => s !== id && basesOf(known.value.shapes, s).includes(id));
}
const components = computed(() => rows.value.filter((r) => !r.given.file));
const written = computed(() => rows.value.filter((r) => r.given.file));
const making = ref(false);

function applies(a: readonly ShapeApplies[]): string {
  if (!a.length) return S.appliesNothing;
  return a.map((x) => ('field' in x ? S.appliesField(x.field, x.is) : 'folder' in x ? S.appliesFolder(x.folder) : S.appliesType(x.type))).join(S.or);
}
const fromWords = (from: string) => from.slice(0, 1).toUpperCase() + from.slice(1);

/** The templates that lack something their shapes ask for (1156), asked again as shapes and documents change. */
const behind = ref<{ path: string; shapes: string[] }[]>([]);
async function askTemplates() {
  behind.value = (await props.ctx.route(TEMPLATES_BEHIND, {}).catch(() => ({ templates: [] }))).templates;
}
watch(known, () => void askTemplates(), { immediate: true });
const behindOf = (r: Row) => behind.value.filter((t) => ownShape(t.shapes, r.id));
const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);

async function bringUp(path: string) {
  if (making.value) return;
  making.value = true;
  try {
    await props.ctx.route(UPDATE_TEMPLATE, { body: { path } });
  } catch (e) {
    props.ctx.notify((e as Error).message);
  } finally {
    making.value = false;
    await askTemplates();
  }
}

function edit(file: string) {
  props.ctx.files.open(file);
}

async function make(base: string | null) {
  if (making.value) return;
  making.value = true;
  try {
    const { path } = await props.ctx.route(MAKE_SHAPE, { body: { extends: base } });
    props.ctx.files.open(path);
  } catch (e) {
    props.ctx.notify((e as Error).message);
  } finally {
    making.value = false;
  }
}
</script>

<template>
  <div class="shapes-page" data-testid="shapes-page">
    <header class="shapes-page-head">
      <h2>{{ S.pageTitle }}</h2>
    </header>
    <section v-for="group in [{ rows: components, heading: S.fromComponents, empty: S.noneFromComponents }, { rows: written, heading: S.writtenHere, empty: S.noneWrittenHere }]" :key="group.heading" class="shapes-group">
      <div class="shapes-group-head">
        <h3>{{ group.heading }}</h3>
        <button v-if="group.rows === written" type="button" class="shapes-make" data-testid="shapes-new" :disabled="making" @click="make(null)">{{ S.newShape }}</button>
      </div>
      <p v-if="!group.rows.length" class="shapes-muted">{{ group.empty }}</p>
      <ul v-else class="shapes-list">
        <li v-for="r in group.rows" :key="`${r.given.file ?? r.given.from} ${r.id}`" class="shapes-item" :data-shape="r.id" data-testid="shapes-item">
          <div class="shapes-item-head">
            <strong>{{ r.shape?.name ?? r.id }}</strong>
            <code>{{ r.given.file ?? r.id }}</code>
            <span class="shapes-from">{{ r.given.file ? S.writtenHereShort : S.fromComponent(fromWords(r.given.from)) }}</span>
            <span class="shapes-actions">
              <button v-if="r.given.file" type="button" class="shapes-make" data-testid="shapes-edit" @click="edit(r.given.file!)">{{ S.editShape }}</button>
              <button v-else-if="r.shape" type="button" class="shapes-make" data-testid="shapes-extend" :disabled="making" @click="make(r.shape!.id)">{{ S.changeHere }}</button>
            </span>
          </div>
          <p v-if="r.shape" class="shapes-says">
            {{ applies(r.shape.applies) }} · {{ S.documents(r.count) }} · {{ S.guard[r.shape.guard] }}<template v-if="r.shape.extends"> · {{ S.extendsShape(known.shapes.get(r.shape.extends)?.name ?? r.shape.extends) }}</template><template v-if="r.shape.recordVersion"> · {{ S.recordsVersion(r.shape.version) }}</template>
          </p>
          <p v-for="t in behindOf(r)" :key="t.path" class="shapes-says shapes-behind" data-testid="shapes-behind">
            {{ S.behind(nameOf(t.path)) }}
            <button type="button" class="shapes-make" data-testid="shapes-bring-up" :disabled="making" @click="bringUp(t.path)">{{ S.bringUp }}</button>
          </p>
          <ul v-if="r.problems.length" class="shapes-problems" data-testid="shapes-problems">
            <li v-for="(p, i) in r.problems" :key="i">{{ p.says }}</li>
          </ul>
        </li>
      </ul>
    </section>
  </div>
</template>
