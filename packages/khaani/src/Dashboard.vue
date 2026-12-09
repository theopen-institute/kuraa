<script setup lang="ts">
// A Khaani project's dashboard (0570): what can be done next, at the top, each with what does it; then the method's
// three lines of work side by side (Field, Reading, Concepts), each a kind and what is written from it, a card for each
// document with what it was written from and what has been written from it; then the project's documents of no kind
// yet, each given one here. A step that writes something makes the document (its `from` filled in) and opens it.
// Step 2: the project's codes (those under its code in the workspace's codebook, Coding's `coding.codebook`) in the
// Concepts line, each with its passages and its concept map, and the next steps they leave. Kinds copied from another
// field (an import's), each of its values given a kind, for the documents of no kind yet.
import { computed, nextTick, onBeforeUnmount, ref, shallowRef } from 'vue';
import { openIn, type FolderTabFrame, type PageContext } from '@kuraa-writer/page-kit';
import { CODEBOOK_SERVICE, codesUnder, type CodebookCode } from '@kuraa-writer/coding/contract';
import { codeSteps, guessKind, KIND, KINDS, kindFields, kindFrom, LINES, mapCode, type KhaaniDocument, type Kind, type KindsFrom, type Step } from './method.js';
import { COPY_KINDS, MAP_CODE, NEW_DOCUMENT, PROJECT, SET_KIND } from './routes.js';
import { makeProject, makeProjectCode, setProjectCode } from './store.js';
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
    const [r, c] = await Promise.all([ask(), codebook ? codebook.counts().catch(() => ({})) : Promise.resolve({})]);
    if (n === asked) {
      data.value = r;
      counts.value = c;
    }
  } catch (e) {
    if (n === asked) ctx.notify(ctx.explain(e).text, 'warn');
  }
}

// The workspace's codebook, where Coding is in use (step 2), kept up to date; how many passages each code has.
const codebook = ctx.service(CODEBOOK_SERVICE);
const allCodes = shallowRef<CodebookCode[]>(codebook?.codes() ?? []);
const counts = shallowRef<Record<string, number>>({});
const stopCodes = codebook?.onChange(() => (allCodes.value = codebook.codes())) ?? (() => {});
void codebook?.ready().then(() => (allCodes.value = codebook.codes()));
void load();
const stopMessage = ctx.onMessage(() => void load());
const stopChange = nav.onChange(() => void load());
onBeforeUnmount(() => {
  stopMessage();
  stopChange();
  stopCodes();
  asked++;
});

/** The project's code, as the codebook has it now (merged codes followed); null for none, or one not there. */
const root = computed(() => {
  void allCodes.value;
  const id = data.value?.project?.code;
  return id && codebook ? codebook.resolve(id) : null;
});
/** The project's codes: those under its code, each with how deep it is under it. */
const codes = computed(() => {
  const r = root.value;
  if (!r) return [];
  const list = codesUnder(allCodes.value, r.id);
  const byId = new Map(list.map((c) => [c.id, c]));
  const depth = (c: CodebookCode) => {
    let d = 0;
    for (let up = c.broader ? byId.get(c.broader) : undefined; up && d < 20; up = up.broader ? byId.get(up.broader) : undefined) d++;
    return d;
  };
  return list.map((c) => ({ ...c, depth: depth(c) }));
});
/** The codebook's top codes, to choose a project's code from. */
const topCodes = computed(() => allCodes.value.filter((c) => !c.broader));
/** A code's place under its parents, in a menu of codes. */
const indent = (depth: number) => '\u2003'.repeat(depth);
const mapsOf = (id: string) => ofKind('concept-map').filter((m) => mapCode(m, codes.value)?.id === id);

const byPath = computed(() => new Map((data.value?.documents ?? []).map((d) => [d.path, d])));
const ofKind = (k: Kind) => (data.value?.documents ?? []).filter((d) => d.kind === k).sort((a, b) => a.title.localeCompare(b.title));
const titleOf = (p: string) => byPath.value.get(p)?.title ?? nameOf(p);
const views = computed(() => tab.folderViews());

// Next steps: the first few, the rest on asking.
const FEW = 8;
const allSteps = ref(false);
/** Every next step: the documents' (the host's), the codes' among them before the concept maps' (step 2). */
const everyStep = computed(() => {
  const s = data.value?.steps ?? [];
  if (!data.value || !root.value) return s;
  const theirs = codeSteps(data.value.documents, codes.value, counts.value);
  const at = s.findIndex((x) => byPath.value.get(x.about)?.kind === 'concept-map' || byPath.value.get(x.about)?.kind === 'theory-memo');
  return at < 0 ? [...s, ...theirs] : [...s.slice(0, at), ...theirs, ...s.slice(at)];
});
const steps = computed(() => (allSteps.value ? everyStep.value : everyStep.value.slice(0, FEW)));
/** The kind a step's line is coloured by. */
const stepKind = (s: Step) => byPath.value.get(s.about)?.kind ?? ('make' in s.action ? s.action.make : 'copy' in s.action ? undefined : 'concept-map');

function open(path: string, e?: MouseEvent) {
  nav.open(path, { in: e ? openIn(e) : 'here' });
}

const busy = ref<string | null>(null);
async function make(kind: Kind, titleText: string, from?: string, argument?: string, code?: string) {
  try {
    const r = await ctx.route(NEW_DOCUMENT, { body: { folder, kind, title: titleText, ...(from ? { from } : {}), ...(argument ? { argument } : {}), ...(code ? { code } : {}) } });
    ctx.files.changed();
    open(r.path);
  } catch (e) {
    ctx.notify(ctx.explain(e).text, 'warn');
  }
}
async function run(step: Step, e: MouseEvent) {
  if ('open' in step.action) return open(step.action.open, e);
  if ('copy' in step.action) {
    const saved = data.value?.project?.kindsFrom;
    return saved ? void copyKinds(saved) : undefined;
  }
  if (!('make' in step.action)) return void (choosingCode.value = step.action.code);
  if (busy.value) return;
  busy.value = step.id;
  try {
    await make(step.action.make, step.action.title, step.action.from, step.action.argument, step.action.code);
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

// The project's code chosen or made; a code made under it; a concept map's code chosen.
const codeBusy = ref(false);
async function chooseProjectCode(id: string) {
  if (!id) return;
  try {
    await setProjectCode(ctx, folder, id);
    void load();
  } catch (e) {
    ctx.notify(ctx.explain(e).text, 'warn');
  }
}
async function makeOwnCode() {
  codeBusy.value = true;
  try {
    await makeProjectCode(ctx, folder);
    void load();
  } catch (e) {
    ctx.notify(ctx.explain(e).text, 'warn');
  } finally {
    codeBusy.value = false;
  }
}
const addingCode = ref(false);
const codeDraft = ref('');
const codeInput = ref<HTMLInputElement | null>(null);
async function startAddCode() {
  addingCode.value = true;
  codeDraft.value = '';
  await nextTick();
  codeInput.value?.focus();
}
async function addCode() {
  const label = codeDraft.value.trim();
  addingCode.value = false;
  if (label && codebook && root.value) await codebook.add(label, { broader: root.value.id });
}
/** The concept map whose code is being chosen (a step's, or its card's). */
const choosingCode = ref<string | null>(null);
async function setMapCode(path: string, code: string) {
  choosingCode.value = null;
  if (!code) return;
  try {
    await ctx.route(MAP_CODE, { body: { path, code } });
    void load();
  } catch (e) {
    ctx.notify(ctx.explain(e).text, 'warn');
  }
}

// Kinds copied from another field: the field chosen (the project's, where it said one, else the likeliest), each of its
// values given the kind it seems to name, or the project's file said.
const copying = ref(false);
const copyField = ref('');
const copyValues = ref<Record<string, Kind | ''>>({});
const offered = computed(() => kindFields(data.value?.unkinded ?? []));
function pickField(field: string) {
  copyField.value = field;
  const saved = data.value?.project?.kindsFrom;
  const values = offered.value.find((o) => o.field === field)?.values ?? [];
  copyValues.value = Object.fromEntries(values.map((v) => [v.value, (saved?.field === field ? saved.values[v.value] : undefined) ?? guessKind(v.value) ?? '']));
}
function startCopy() {
  const saved = data.value?.project?.kindsFrom;
  pickField(saved && offered.value.some((o) => o.field === saved.field) ? saved.field : (offered.value[0]?.field ?? ''));
  copying.value = true;
}
const chosen = computed((): KindsFrom => ({ field: copyField.value, values: Object.fromEntries(Object.entries(copyValues.value).filter(([, k]) => k)) as Record<string, Kind> }));
const copyCount = computed(() => (data.value?.unkinded ?? []).filter((u) => kindFrom(u.fields, chosen.value)).length);
async function copyKinds(from: KindsFrom) {
  try {
    const r = await ctx.route(COPY_KINDS, { body: { folder, from } });
    copying.value = false;
    ctx.notify(S.copied(r.copied, from.field));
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
  for (const s of everyStep.value) out.set(s.about, (out.get(s.about) ?? 0) + 1);
  return out;
});
</script>

<template>
  <div class="khaani-view" data-testid="khaani-dashboard">
    <header class="khaani-head">
      <h2>{{ title }}</h2>
      <span v-if="data?.project" class="khaani-summary">{{ S.summary(data.documents.length, everyStep.length) }}</span>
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
        <h3>{{ S.nextSteps }} <span class="khaani-count">{{ everyStep.length }}</span></h3>
        <p v-if="!everyStep.length" class="khaani-muted">{{ S.noSteps }}</p>
        <ul v-else>
          <li v-for="s in steps" :key="s.id" class="khaani-step" :data-kind="stepKind(s)">
            <span class="khaani-step-text">{{ s.text }}</span>
            <select v-if="'code' in s.action && !('make' in s.action) && choosingCode === s.action.code" class="khaani-kind-choice" :aria-label="S.chooseCode" @change="setMapCode(s.about, ($event.target as HTMLSelectElement).value)">
              <option value="">{{ S.chooseCode }}</option>
              <option v-for="c in codes" :key="c.id" :value="c.id">{{ indent(c.depth) }}{{ c.label }}</option>
            </select>
            <button v-else type="button" class="khaani-step-do" :disabled="busy === s.id" :data-testid="`khaani-step:${s.id}`" @click="run(s, $event)">{{ s.label }}</button>
          </li>
        </ul>
        <button v-if="everyStep.length > FEW" type="button" class="khaani-link" @click="allSteps = !allSteps">
          {{ allSteps ? S.fewerSteps : S.moreSteps(everyStep.length - FEW) }}
        </button>
      </section>

      <div class="khaani-lines">
        <section v-for="line in LINES" :key="line.id" class="khaani-line" :data-line="line.id">
          <h3>{{ line.label }}</h3>
          <div v-if="line.id === 'concepts'" class="khaani-kind khaani-codes" data-testid="khaani-codes">
            <header class="khaani-kind-head">
              <h4>{{ S.codes }} <span v-if="root" class="khaani-count">{{ codes.length }}</span></h4>
              <button v-if="root" type="button" class="khaani-add" :title="S.addCode(root.label)" :aria-label="S.addCode(root.label)" @click="startAddCode">＋</button>
            </header>
            <p v-if="!codebook" class="khaani-muted">{{ S.codingOff }}</p>
            <template v-else-if="!root">
              <p class="khaani-muted">{{ data.project.code ? S.codeGone : S.noCode }}</p>
              <div class="khaani-code-choice">
                <button type="button" class="khaani-step-do" :disabled="codeBusy" data-testid="khaani-make-code" @click="makeOwnCode">{{ S.makeCode(title) }}</button>
                <select v-if="topCodes.length" class="khaani-kind-choice" :aria-label="S.useCode" @change="chooseProjectCode(($event.target as HTMLSelectElement).value)">
                  <option value="">{{ S.useCode }}</option>
                  <option v-for="c in topCodes" :key="c.id" :value="c.id">{{ c.label }}</option>
                </select>
              </div>
            </template>
            <template v-else>
              <p class="khaani-muted">{{ S.codesUnder(root.label) }}</p>
              <input
                v-if="addingCode"
                ref="codeInput"
                v-model="codeDraft"
                class="khaani-new"
                :placeholder="S.codePlaceholder"
                @keydown.enter.prevent="addCode"
                @keydown.escape.prevent="addingCode = false"
                @blur="addCode"
              />
              <p v-if="!codes.length && !addingCode" class="khaani-muted">{{ S.noCodes }}</p>
              <ul class="khaani-code-list">
                <li v-for="c in codes" :key="c.id" class="khaani-code" :style="{ paddingLeft: `${c.depth * 14}px` }" :data-testid="`khaani-code:${c.label}`">
                  <span class="khaani-code-swatch" :style="{ background: c.color ?? 'var(--muted)' }" />
                  <span class="khaani-code-label">{{ c.label }}</span>
                  <button type="button" class="khaani-link khaani-code-count" :title="S.retrieve(c.label)" @click="codebook.retrieve(c.id)">{{ S.passages(counts[c.id] ?? 0) }}</button>
                  <button v-for="m in mapsOf(c.id)" :key="m.path" type="button" class="khaani-link" @click="open(m.path, $event)">{{ m.title }}</button>
                </li>
              </ul>
            </template>
          </div>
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
                <p v-if="k === 'concept-map' && root" class="khaani-meta" :class="{ 'khaani-warn': !mapCode(d, codes) }">
                  {{ S.code }}:
                  <select v-if="choosingCode === d.path || !d.code" class="khaani-kind-choice" :aria-label="S.chooseCode" @change="setMapCode(d.path, ($event.target as HTMLSelectElement).value)">
                    <option value="">{{ S.chooseCode }}</option>
                    <option v-for="c in codes" :key="c.id" :value="c.id">{{ indent(c.depth) }}{{ c.label }}</option>
                  </select>
                  <template v-else-if="mapCode(d, codes)">{{ mapCode(d, codes)!.label }}</template>
                  <template v-else>{{ d.code }} <button type="button" class="khaani-link" @click="choosingCode = d.path">{{ S.chooseCode }}</button></template>
                </p>
                <p v-else-if="d.code" class="khaani-meta">{{ S.code }}: {{ d.code }}</p>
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
        <div v-if="copying" class="khaani-copy" data-testid="khaani-copy">
          <label class="khaani-copy-field">
            {{ S.copyField }}
            <select class="khaani-kind-choice" :value="copyField" data-testid="khaani-copy-field" @change="pickField(($event.target as HTMLSelectElement).value)">
              <option v-for="o in offered" :key="o.field" :value="o.field">{{ S.fieldOption(o.field, o.documents) }}</option>
            </select>
          </label>
          <table class="khaani-copy-values">
            <thead><tr><th>{{ S.valueHead }}</th><th>{{ S.kindHead }}</th></tr></thead>
            <tbody>
              <tr v-for="v in offered.find((o) => o.field === copyField)?.values ?? []" :key="v.value">
                <td>{{ v.value }} <span class="khaani-count">{{ v.documents }}</span></td>
                <td>
                  <select v-model="copyValues[v.value]" class="khaani-kind-choice" :aria-label="S.kindOf(v.value)" :data-testid="`khaani-copy-value:${v.value}`">
                    <option value="">{{ S.noKind }}</option>
                    <option v-for="k in KINDS" :key="k" :value="k">{{ KIND[k].one }}</option>
                  </select>
                </td>
              </tr>
            </tbody>
          </table>
          <div class="khaani-copy-do">
            <button type="button" class="khaani-step-do" :disabled="!copyCount" data-testid="khaani-copy-go" @click="copyKinds(chosen)">{{ S.copyInto(copyCount) }}</button>
            <button type="button" class="khaani-link" @click="copying = false">{{ S.cancel }}</button>
          </div>
        </div>
        <button v-else-if="offered.length" type="button" class="khaani-link" data-testid="khaani-copy-start" @click="startCopy">{{ S.copyFrom }}</button>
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
