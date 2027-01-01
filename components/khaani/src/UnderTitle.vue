<script setup lang="ts">
// Under the title of an open document of a Khaani project: its star (1033, 1111), one of the project's favorites or not;
// and for an observation (0604) the field memos written from it, each opened at a click, and ＋ Field memo, a new one
// begun as a copy of it (its second draft: its body, under a header of the field memo's own, `from` linking back to it),
// opened to be rewritten. For a document of the project with no kind yet, the kinds to choose from (1147), as the dashboard
// lists them, where the person may change it; once of one, Shapes says it, and changes it (0594). For a reading response,
// that what it says it reads is not in the project's library (1152, 0600), where it is not: typed by hand, it may be anything.
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import type { PageContext } from '@kuraa-writer/page-kit';
import type { TitleDocument } from '@kuraa-writer/editor/contract';
import { REFERENCE_SERVICE } from '@kuraa-writer/library/contract';
import FavoriteStar from './FavoriteStar.vue';
import { outsideLibrary } from './libraries.js';
import { isKind, KIND, KIND_FIELD, KINDS, titleFrom, type Kind, type ProjectLibrary } from './method.js';
import { FAVORITE, NEW_DOCUMENT, SET_KIND, WRITTEN_FROM } from './routes.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; document: TitleDocument }>();
const { ctx, document: doc } = props;

const stemOf = (p: string) => p.slice(p.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '');

/** Its kind, as its header says now. */
const kind = ref<unknown>(null);
const title = ref('');
/** What a reading response says it reads. */
const reads = ref('');
const readOnly = ref(false);
function read() {
  readOnly.value = doc.readOnly();
  const h = doc.header();
  kind.value = h?.get(KIND_FIELD) ?? null;
  const s = h?.get('source');
  reads.value = kind.value === 'reading-response' && typeof s === 'string' ? s.trim() : '';
  const t = h?.get('title');
  title.value = typeof t === 'string' && t.trim() ? t.trim() : stemOf(doc.path());
}
const isObservation = computed(() => kind.value === 'observation');

/** Its project, whether it is a favorite of it, and what has been written from it there (the host's). */
const found = shallowRef<{ folder: string | null; favorite?: boolean | undefined; unkinded?: boolean | undefined; library?: ProjectLibrary | null | undefined; written: { path: string; title: string; kind: string }[] } | null>(null);
const memos = computed(() => (found.value?.written ?? []).filter((w) => w.kind === 'field-memo'));
let asked = 0;
async function load() {
  const n = ++asked;
  try {
    const r = await ctx.route(WRITTEN_FROM, { query: { path: doc.path() } });
    if (n === asked) found.value = r;
  } catch {
    // The host busy, or Khaani's host half not there: the line says nothing until it can.
  }
}

/** The project's library, where what is read is not in it; said only where this writer's key reaches it, so that it can be known. */
const outside = ref<string | null>(null);
const refs = ctx.service(REFERENCE_SERVICE);
let checking = 0;
async function check() {
  const n = ++checking;
  const library = found.value?.library;
  const is = !!refs && !!library && !!reads.value && await outsideLibrary(refs, library, reads.value).catch(() => false);
  if (n === checking) outside.value = is ? library.name : null;
}
watch([reads, () => found.value?.library], () => void check());

/** Made a favorite, or no longer one: shown so at once, put back where it could not be. */
async function setFavorite(path: string, favorite: boolean) {
  const show = (to: boolean) => {
    if (found.value) found.value = { ...found.value, favorite: to };
  };
  const folder = found.value?.folder;
  if (folder === null || folder === undefined) return;
  show(favorite);
  try {
    await ctx.route(FAVORITE, { body: { folder, path, favorite } });
  } catch (e) {
    show(!favorite);
    ctx.notify(ctx.explain(e).text, 'warn');
  }
}

/** A kind given to a document with none (1147): its header's, as the dashboard's choice gives it. */
async function choose(list: HTMLSelectElement) {
  const to = list.value;
  if (!isKind(to)) return;
  try {
    await ctx.route(SET_KIND, { body: { path: doc.path(), kind: to satisfies Kind } });
  } catch (e) {
    list.value = '';
    ctx.notify(ctx.explain(e).text, 'warn');
  }
}

const making = ref(false);
async function copy() {
  const folder = found.value?.folder;
  if (folder === null || folder === undefined || making.value) return;
  making.value = true;
  try {
    const r = await ctx.route(NEW_DOCUMENT, { body: { folder, kind: 'field-memo', title: titleFrom('field-memo', title.value), from: doc.path(), copy: true } });
    ctx.files.changed();
    ctx.files.open(r.path);
  } catch (e) {
    ctx.notify(ctx.explain(e).text, 'warn');
  } finally {
    making.value = false;
  }
}

read();
void load();
const stopDocument = doc.onDocument(() => {
  const was = kind.value;
  read();
  if (kind.value !== was) void load();
});
const stopMessage = ctx.onMessage(() => void load());
onBeforeUnmount(() => {
  stopDocument();
  stopMessage();
  asked++;
});
</script>

<template>
  <div v-if="isKind(kind) && found?.folder != null" class="khaani-memos" :data-kind="kind" data-testid="khaani-under-title">
    <FavoriteStar :p="{ setFavorite }" :d="{ path: doc.path(), favorite: !!found.favorite }" />
    <span v-if="outside" class="khaani-warn" data-testid="khaani-source-outside">{{ S.sourceOutside(outside) }}</span>
    <template v-if="isObservation">
      <span>{{ S.fieldMemosOf }}</span>
      <template v-for="(m, i) in memos" :key="m.path">
        <button type="button" class="khaani-link" :data-testid="`khaani-field-memo:${m.path}`" @click="ctx.files.open(m.path)">{{ m.title }}</button><span v-if="i < memos.length - 1" aria-hidden="true">·</span>
      </template>
      <button type="button" class="khaani-memos-copy" :title="S.copyToFieldMemoAbout" :disabled="making" data-testid="khaani-copy-field-memo" @click="copy">{{ S.copyToFieldMemo }}</button>
    </template>
  </div>
  <div v-else-if="found?.unkinded && !isKind(kind) && !readOnly" class="khaani-memos" data-testid="khaani-under-title">
    <select class="khaani-kind-choice" :aria-label="S.chooseKind" data-testid="khaani-choose-kind" @change="choose($event.target as HTMLSelectElement)">
      <option value="">{{ S.chooseKind }}</option>
      <option v-for="k in KINDS" :key="k" :value="k">{{ KIND[k].one }}</option>
    </select>
  </div>
</template>
