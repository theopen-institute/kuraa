<script setup lang="ts">
// Import's dialog (0116): what to import, dropped or chosen; for a Word
// document, where to split it; then sent, a part at a time, and made into a
// folder by the host half, which says what it made and what it could not bring.
// A device's notebooks are not here (0569): copied or linked from the Devices view.
// Any file (0571): what it cannot make documents of (a PDF, a picture), several files at once, and what it could but
// is asked to keep, added to the folder as it is, as a drop on the file list adds it (`ctx.files.add`).
// What a source's planner asks first (0957: Notion's dates, day or month first?): asked here, a choice each, the files
// kept on the host meanwhile, and made into the folder again with the answers.
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import { droppedItems, droppedTree, type PageContext, type SurfaceFrame } from '@kuraa-writer/page-kit';
import type { PickedFile } from '@kuraa-writer/platform-kit';
import type { RouteReply } from '@kuraa-writer/feature-kit';
import { fromDropped, fromPickedFile, fromPickedFolder, type Choice, type Chosen, type Sources } from './choose.js';
import { DETAILS_FIELDS } from '@kuraa-writer/details/contract';
import { SOURCES } from './contract.js';
import type { ImportQuestion } from './contract.js';
import { CANCEL, RUN, UPLOAD } from './routes.js';
import { into } from './store.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; surface: SurfaceFrame }>();
const ctx = props.ctx;

// The kinds other components bring (0194), as they are now: read as the dialog opens.
const sources: Sources = ctx.contributions(SOURCES);
const upper = (t: string) => `${t[0]!.toUpperCase()}${t.slice(1)}`;
/** The kinds that may be imported, each by its name and how to give one: Import's own, then the ones other components bring. */
const kinds = [
  ...S.ownKinds,
  ...sources.map((s) => ({ name: s.value.name ?? upper(s.value.label.replace(/^an? /, '')), hint: upper(s.value.hint) })),
  S.anyOther,
];

/** What was dropped or chosen, as it is: to add so (0571), each file with its path in a folder given ('' on its own). */
interface Given {
  files: File[];
  paths: string[];
  emptyFolders: string[];
}
const fileOf = async (f: PickedFile): Promise<File> => (typeof File !== 'undefined' && f.data instanceof File ? f.data : new File([await f.data.arrayBuffer()], f.name, { type: f.type }));
/** A path with a hidden file or folder in it (.DS_Store, .git): left out, as a drop leaves it (the kit's `droppedTree`). */
const hidden = (path: string) => path.split('/').some((s) => s.startsWith('.'));

/** The most one import may send; a part of a file sent at a time. */
const MAX = 1024 * 1024 * 1024;
const PART = 8 * 1024 * 1024;

type Result = Extract<RouteReply<typeof RUN>, { folder: string }>;
const chosen = shallowRef<Chosen | null>(null);
/** What was dropped or chosen, as it is, for one thing that could be made documents of: added so where asked (0571). */
let given: (() => Promise<Given>) | null = null;
const how = ref<'make' | 'keep'>('make');
/** A source's problem with it (it cannot be made documents of as it is), which may be added as it is instead. */
const keepable = ref(false);
const split = ref<'chapters' | 'sections' | 'none'>('chapters');
const stage = ref<'choose' | 'sending' | 'importing' | 'done'>('choose');
const sent = ref({ done: 0, total: 0 });
const result = shallowRef<Result | null>(null);
/** What the source's planner asks first (0957), and the answers chosen: the files sent stay on the host for them. */
const questions = shallowRef<ImportQuestion[]>([]);
const answers = ref<Record<string, string>>({});
const error = ref<string | null>(null);
const over = ref(false);
/** Choosing with the system's picker (0369): files on every device, a folder's where the device can. */
const pick = ctx.platform('pick');
let session = '';
let stopped = false;

const where = computed(() => (into.value ? into.value.split('/').pop()! : null));
const busy = computed(() => stage.value === 'sending' || stage.value === 'importing');

/**
 * What one thing dropped or chosen is: one to make documents of (asked how, `how`); one a source cannot take as it is
 * (said why, and offered to add as it is); or none Import knows, added as it is at once.
 */
async function take(c: Choice, as: () => Promise<Given>) {
  error.value = null;
  keepable.value = false;
  if (!c) return keep(await as());
  given = as;
  if ('problem' in c) {
    error.value = c.problem;
    keepable.value = true;
    return;
  }
  how.value = c.size > MAX ? 'keep' : 'make';
  chosen.value = c;
}
/** Added to the folder as they are, as a drop on the file list adds them (0571): the dialog closed, the core asking what it asks. */
async function keep(g: Given) {
  if (!g.files.length && !g.emptyFolders.length) return;
  props.surface.close();
  try {
    await ctx.files.add(into.value ?? '', g.files, g.paths, g.emptyFolders);
  } catch (e) {
    ctx.notify(ctx.explain(e).text, 'warn');
  }
}
async function keepGiven() {
  if (given) await keep(await given());
}
async function dropped(e: DragEvent) {
  over.value = false;
  if (busy.value || !e.dataTransfer) return;
  // Taken while the drop goes on: what it holds is gone after the first await.
  const items = droppedItems(e.dataTransfer.items);
  const tree = async (): Promise<Given> => {
    const { files, emptyFolders } = await droppedTree(items);
    return { files: files.map((f) => f.file), paths: files.map((f) => f.path), emptyFolders };
  };
  // Several things dropped are added as they are; one is asked what it is.
  if (items.length !== 1) return keep(await tree());
  await take(await fromDropped(items[0]!, sources).catch(() => null), tree);
}
async function chooseFile() {
  const fs = (await pick?.files({ multiple: true })) ?? [];
  if (!fs.length) return;
  const as = async (): Promise<Given> => ({ files: await Promise.all(fs.map(fileOf)), paths: fs.map(() => ''), emptyFolders: [] });
  if (fs.length > 1) return keep(await as());
  await take(await fromPickedFile(fs[0]!, sources).catch(() => null), as);
}
async function chooseFolder() {
  const fs = ((await pick?.folderFiles?.()) ?? []).filter((f) => !hidden(f.path ?? f.name));
  if (!fs.length) return;
  const as = async (): Promise<Given> => ({ files: await Promise.all(fs.map(fileOf)), paths: fs.map((f) => f.path ?? f.name), emptyFolders: [] });
  await take(await fromPickedFolder(fs, sources).catch(() => null), as);
}
/** Its files on the host, sent for questions not yet answered, forgotten. */
function forget() {
  if (questions.value.length) void ctx.route(CANCEL, { body: { session } }).catch(() => undefined);
  questions.value = [];
  answers.value = {};
}
function another() {
  forget();
  chosen.value = null;
  given = null;
  error.value = null;
}

async function run() {
  const c = chosen.value;
  if (!c || busy.value) return;
  if (how.value === 'keep') return keepGiven();
  if (c.size > MAX) {
    error.value = S.big;
    return;
  }
  error.value = null;
  stopped = false;
  // Asked something: its files are on the host already.
  const again = questions.value.length > 0;
  if (!again) session = crypto.randomUUID();
  props.surface.hold(true);
  try {
    stage.value = again ? 'importing' : 'sending';
    sent.value = { done: 0, total: again ? 0 : c.files.length };
    for (const f of again ? [] : c.files) {
      const bytes = await f.bytes();
      for (let start = 0; start === 0 || start < bytes.length; start += PART) {
        if (stopped) return;
        await ctx.route(UPLOAD, { query: { session, path: f.path, start }, body: bytes.subarray(start, start + PART) });
        if (bytes.length === 0) break;
      }
      sent.value = { ...sent.value, done: sent.value.done + 1 };
    }
    stage.value = 'importing';
    const locale = Intl.DateTimeFormat().resolvedOptions().locale;
    const r = await ctx.route(RUN, { body: { session, kind: c.kind, ...(c.source ? { source: c.source } : {}), into: into.value ?? '', name: c.name, split: split.value, snapshots: c.snapshots, answers: answers.value, locale } });
    if ('ask' in r) {
      // Asked first: each answer the one suggested, until chosen.
      answers.value = Object.fromEntries(r.ask.map((q) => [q.id, answers.value[q.id] ?? q.suggested ?? q.choices[0]?.value ?? '']));
      questions.value = r.ask;
      stage.value = 'choose';
      return;
    }
    questions.value = [];
    // Its fields made the workspace's (1160), by whoever may; else each is in its documents' headers alone.
    const kept = r.fields.length ? await ctx.service(DETAILS_FIELDS)?.add?.(r.fields).catch(() => false) ?? false : true;
    result.value = kept ? r : { ...r, left: [...r.left, S.fieldsNotKept(r.fields.map((f) => f.name))] };
    stage.value = 'done';
  } catch (e) {
    if (!stopped) error.value = ctx.explain(e).text;
    stage.value = 'choose';
    questions.value = [];
    void ctx.route(CANCEL, { body: { session } }).catch(() => undefined);
  } finally {
    props.surface.hold(false);
  }
}

function cancel() {
  if (busy.value) {
    stopped = true;
    void ctx.route(CANCEL, { body: { session } }).catch(() => undefined);
    stage.value = 'choose';
    props.surface.hold(false);
  } else {
    forget();
    props.surface.close();
  }
}
function openIt() {
  if (result.value?.first) ctx.files.open(result.value.first);
  props.surface.close();
}
onBeforeUnmount(() => {
  if (busy.value || questions.value.length) {
    stopped = true;
    void ctx.route(CANCEL, { body: { session } }).catch(() => undefined);
  }
});
</script>

<template>
  <div class="import-dialog" data-testid="import-dialog">
    <h3 class="import-heading">{{ S.heading(where) }}</h3>
    <template v-if="stage === 'done' && result">
      <p class="import-made" data-testid="import-made"><strong>{{ S.made(result.folder.split('/').pop()!) }}</strong>: {{ S.counts(result) }}</p>
      <p v-if="result.comments" class="import-note">{{ S.commentsShown }}</p>
      <template v-if="result.left.length">
        <p class="import-note">{{ S.left }}</p>
        <ul class="import-left" data-testid="import-left"><li v-for="l in result.left" :key="l">{{ l }}</li></ul>
      </template>
      <div class="import-actions">
        <button type="button" class="primary" data-testid="import-open" :disabled="!result.first" @click="openIt">{{ S.open }}</button>
        <button type="button" @click="surface.close()">{{ S.close }}</button>
      </div>
    </template>
    <template v-else>
      <div
        v-if="!chosen"
        :class="['import-drop', { 'import-drop-over': over }]"
        data-testid="import-drop"
        @dragover.prevent="over = true"
        @dragleave="over = false"
        @drop.prevent="dropped"
      >
        <p>{{ S.drop }}</p>
        <p class="import-note">{{ S.or }}</p>
        <div class="import-actions">
          <button v-if="pick" type="button" data-testid="import-choose-file" @click="chooseFile">{{ S.chooseFile }}</button>
          <button v-if="pick?.folderFiles" type="button" data-testid="import-choose-project" @click="chooseFolder">{{ sources.length ? S.chooseFolder : S.chooseProject }}</button>
        </div>
      </div>
      <section v-if="!chosen" class="import-kinds" data-testid="import-kinds">
        <h4>{{ S.kindsHeading }}</h4>
        <dl>
          <template v-for="k in kinds" :key="k.name">
            <dt>{{ k.name }}</dt>
            <dd>{{ k.hint }}</dd>
          </template>
        </dl>
      </section>
      <template v-else>
        <p class="import-chosen" data-testid="import-chosen">
          {{ chosen.kind === 'word' ? S.chosenWord(chosen.name) : chosen.kind === 'source' ? S.chosenSource(chosen.name, chosen.label ?? '', chosen.files.length) : S.chosenProject(chosen.name, chosen.files.length) }}
          <button v-if="!busy" type="button" class="import-link" @click="another">{{ S.other }}</button>
        </p>
        <fieldset class="import-how" :disabled="busy" data-testid="import-how">
          <legend>{{ S.how }}</legend>
          <label><input v-model="how" type="radio" value="make" data-testid="import-how-make" /> {{ S.howMake }}</label>
          <label><input v-model="how" type="radio" value="keep" data-testid="import-how-keep" /> {{ S.howKeep }}</label>
        </fieldset>
        <fieldset v-for="q in how === 'make' ? questions : []" :key="q.id" class="import-how" :disabled="busy" data-testid="import-question">
          <legend>{{ q.text }}</legend>
          <label v-for="o in q.choices" :key="o.value"><input v-model="answers[q.id]" type="radio" :value="o.value" :data-testid="`import-answer-${o.value}`" /> {{ o.label }}</label>
        </fieldset>
        <label v-if="chosen.kind === 'word' && how === 'make'" class="import-field">
          <span>{{ S.split }}</span>
          <select v-model="split" :disabled="busy" data-testid="import-split">
            <option v-for="(label, k) in S.splits" :key="k" :value="k">{{ label }}</option>
          </select>
        </label>
        <p v-if="stage === 'sending'" class="import-status" data-testid="import-status">{{ S.sending(sent.done, sent.total) }}</p>
        <p v-else-if="stage === 'importing'" class="import-status" data-testid="import-status">{{ S.importing }}</p>
        <div class="import-actions">
          <button type="button" class="primary" data-testid="import-run" :disabled="busy" @click="run">{{ how === 'keep' ? S.add : S.import }}</button>
          <button type="button" @click="cancel">{{ S.cancel }}</button>
        </div>
      </template>
      <p v-if="error" class="import-warn" data-testid="import-error">
        {{ error }}
        <button v-if="keepable && !chosen" type="button" class="import-link" data-testid="import-keep-instead" @click="keepGiven">{{ S.keepInstead }}</button>
      </p>
    </template>
  </div>
</template>
