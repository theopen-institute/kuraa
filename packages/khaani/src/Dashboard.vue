<script setup lang="ts">
// A Khaani project's dashboard (0570): what can be done next, at the top, each with what does it; then the method's
// three lines of work side by side (Field, Reading, Theory), each a kind and what is written from it, a card for each
// document with what it was written from and what has been written from it; then the project's documents of no kind
// yet, each given one here. A step that writes something makes the document (its `from` filled in) and opens it.
import { computed, nextTick, onBeforeUnmount, ref, shallowRef } from 'vue';
import { openIn, type FolderTabFrame, type PageContext } from '@kuraa-writer/page-kit';
import { KIND, KINDS, LINES, type KhaaniDocument, type Kind, type Step } from './method.js';
import { NEW_DOCUMENT, PROJECT, SET_KIND } from './routes.js';
import { makeProject } from './store.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; tab: FolderTabFrame }>();
const { ctx, tab } = props;
const nav = tab.navigation;
const folder = tab.folder();
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
const title = folder ? nameOf(folder) : nav.workspaceName() || S.top;

type Reply = Awaited<ReturnType<typeof ask>>;
const ask = () => ctx.route(PROJECT, { query: { folder } });
const data = shallowRef<Reply | null>(null);
let asked = 0;
async function load() {
  const n = ++asked;
  try {
    const r = await ask();
    if (n === asked) data.value = r;
  } catch (e) {
    if (n === asked) ctx.notify(ctx.explain(e).text, 'warn');
  }
}
void load();
const stopMessage = ctx.onMessage(() => void load());
const stopChange = nav.onChange(() => void load());
onBeforeUnmount(() => {
  stopMessage();
  stopChange();
  asked++;
});

const byPath = computed(() => new Map((data.value?.documents ?? []).map((d) => [d.path, d])));
const ofKind = (k: Kind) => (data.value?.documents ?? []).filter((d) => d.kind === k).sort((a, b) => a.title.localeCompare(b.title));
const titleOf = (p: string) => byPath.value.get(p)?.title ?? nameOf(p);
const views = computed(() => tab.folderViews());

// Next steps: the first few, the rest on asking.
const FEW = 8;
const allSteps = ref(false);
const steps = computed(() => {
  const s = data.value?.steps ?? [];
  return allSteps.value ? s : s.slice(0, FEW);
});

function open(path: string, e?: MouseEvent) {
  nav.open(path, { in: e ? openIn(e) : 'here' });
}

const busy = ref<string | null>(null);
async function make(kind: Kind, titleText: string, from?: string, argument?: string) {
  try {
    const r = await ctx.route(NEW_DOCUMENT, { body: { folder, kind, title: titleText, ...(from ? { from } : {}), ...(argument ? { argument } : {}) } });
    ctx.files.changed();
    open(r.path);
  } catch (e) {
    ctx.notify(ctx.explain(e).text, 'warn');
  }
}
async function run(step: Step, e: MouseEvent) {
  if ('open' in step.action) return open(step.action.open, e);
  if (busy.value) return;
  busy.value = step.id;
  try {
    await make(step.action.make, step.action.title, step.action.from, step.action.argument);
  } finally {
    busy.value = null;
  }
}

// A new document of a kind, by a title typed at its column.
const adding = ref<Kind | null>(null);
const draft = ref('');
const input = ref<HTMLInputElement[] | null>(null);
async function startAdd(k: Kind) {
  adding.value = k;
  draft.value = '';
  await nextTick();
  input.value?.[0]?.focus();
}
async function add(k: Kind) {
  const t = draft.value.trim();
  adding.value = null;
  if (t) await make(k, t);
}

async function setKind(path: string, kind: string) {
  if (!(KINDS as readonly string[]).includes(kind)) return;
  try {
    await ctx.route(SET_KIND, { body: { path, kind: kind as Kind } });
    void load();
  } catch (e) {
    ctx.notify(ctx.explain(e).text, 'warn');
  }
}

/** What has been written from a document, by kind, in words. */
function writtenLine(d: KhaaniDocument): string | null {
  const counts = new Map<Kind, number>();
  for (const p of d.written) {
    const k = byPath.value.get(p)?.kind;
    if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return counts.size ? [...counts].map(([k, x]) => S.written(x, KIND[k].one, KIND[k].many)).join(', ') : null;
}
function mapLine(d: KhaaniDocument): string | null {
  const m = d.map;
  if (!m) return null;
  return S.map(m.observations.filter((o) => o.category !== null).length, m.observations.reduce((x, o) => x + o.count, 0), m.arguments.length, m.nextSteps.filter((s) => s.done).length, m.nextSteps.length);
}
/** How many next steps wait on a document. */
const waiting = computed(() => {
  const out = new Map<string, number>();
  for (const s of data.value?.steps ?? []) out.set(s.about, (out.get(s.about) ?? 0) + 1);
  return out;
});
</script>

<template>
  <div class="khaani-view" data-testid="khaani-dashboard">
    <header class="khaani-head">
      <h2>{{ title }}</h2>
      <span v-if="data?.project" class="khaani-summary">{{ S.summary(data.documents.length, data.steps.length) }}</span>
      <div v-if="views.length > 1" class="khaani-views" role="group">
        <button v-for="v in views" :key="v.key" type="button" :aria-pressed="v.key === tab.viewKey()" @click="v.key !== tab.viewKey() && nav.showFolder(folder, v.key)">{{ v.label }}</button>
      </div>
    </header>

    <p v-if="!data" class="khaani-muted">{{ S.loading }}</p>
    <p v-else-if="!data.project" class="khaani-muted">
      {{ S.notProject }} <button type="button" class="khaani-link" @click="makeProject(ctx, folder)">{{ S.makeHere }}</button>
    </p>

    <template v-else>
      <section class="khaani-next" data-testid="khaani-next-steps">
        <h3>{{ S.nextSteps }} <span class="khaani-count">{{ data.steps.length }}</span></h3>
        <p v-if="!data.steps.length" class="khaani-muted">{{ S.noSteps }}</p>
        <ul v-else>
          <li v-for="s in steps" :key="s.id" class="khaani-step" :data-kind="byPath.get(s.about)?.kind">
            <span class="khaani-step-text">{{ s.text }}</span>
            <button type="button" class="khaani-step-do" :disabled="busy === s.id" :data-testid="`khaani-step:${s.id}`" @click="run(s, $event)">{{ s.label }}</button>
          </li>
        </ul>
        <button v-if="data.steps.length > FEW" type="button" class="khaani-link" @click="allSteps = !allSteps">
          {{ allSteps ? S.fewerSteps : S.moreSteps(data.steps.length - FEW) }}
        </button>
      </section>

      <div class="khaani-lines">
        <section v-for="line in LINES" :key="line.id" class="khaani-line" :data-line="line.id">
          <h3>{{ line.label }}</h3>
          <div v-for="k in line.kinds" :key="k" class="khaani-kind" :data-testid="`khaani-kind:${k}`">
            <header class="khaani-kind-head">
              <h4>{{ KIND[k].many }} <span class="khaani-count">{{ ofKind(k).length }}</span></h4>
              <button type="button" class="khaani-add" :title="S.add(KIND[k].one)" :aria-label="S.add(KIND[k].one)" @click="startAdd(k)">＋</button>
            </header>
            <input
              v-if="adding === k"
              ref="input"
              v-model="draft"
              class="khaani-new"
              :placeholder="S.titlePlaceholder(KIND[k].one)"
              @keydown.enter.prevent="add(k)"
              @keydown.escape.prevent="adding = null"
              @blur="add(k)"
            />
            <p v-if="!ofKind(k).length && adding !== k" class="khaani-muted">{{ S.none(KIND[k].many) }}</p>
            <ul class="khaani-cards">
              <li v-for="d in ofKind(k)" :key="d.path" class="khaani-card" :data-kind="k">
                <button type="button" class="khaani-card-title" :title="S.open(d.title)" @click="open(d.path, $event)">{{ d.title }}</button>
                <span v-if="waiting.get(d.path)" class="khaani-waiting" :title="S.nextSteps">{{ waiting.get(d.path) }}</span>
                <p v-if="d.from.length" class="khaani-meta">
                  {{ S.from }}
                  <template v-for="(f, i) in d.from" :key="f"><template v-if="i">, </template><button type="button" class="khaani-link" @click="open(f, $event)">{{ titleOf(f) }}</button></template>
                </p>
                <p v-if="d.fromMissing" class="khaani-meta khaani-warn">{{ S.fromMissing(d.fromMissing) }}</p>
                <p v-if="d.argument" class="khaani-meta">{{ S.argument }}: “{{ d.argument }}”</p>
                <p v-if="k === 'reading-response'" class="khaani-meta">{{ d.source ? `${S.source}: ${d.source}` : S.noSource }}</p>
                <p v-if="d.code" class="khaani-meta">{{ S.code }}: {{ d.code }}</p>
                <p v-if="mapLine(d)" class="khaani-meta">{{ mapLine(d) }}</p>
                <p v-if="writtenLine(d)" class="khaani-meta khaani-written">→ {{ writtenLine(d) }}</p>
              </li>
            </ul>
          </div>
        </section>
      </div>

      <section v-if="data.unkinded.length" class="khaani-unkinded" data-testid="khaani-unkinded">
        <h3>{{ S.unkinded }} <span class="khaani-count">{{ data.unkinded.length }}</span></h3>
        <p class="khaani-muted">{{ S.unkindedAbout }}</p>
        <ul>
          <li v-for="u in data.unkinded" :key="u.path">
            <button type="button" class="khaani-link" @click="open(u.path, $event)">{{ u.title }}</button>
            <select class="khaani-kind-choice" :aria-label="S.chooseKind" @change="setKind(u.path, ($event.target as HTMLSelectElement).value)">
              <option value="">{{ S.chooseKind }}</option>
              <option v-for="k in KINDS" :key="k" :value="k">{{ KIND[k].one }}</option>
            </select>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>
