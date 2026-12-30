<script setup lang="ts">
// Under the title of an open document of a Khaani project: its star (1033, 1111), one of the project's favorites or not;
// and for an observation (0604) the field memos written from it, each opened at a click, and ＋ Field memo, a new one
// begun as a copy of it (its second draft: its body, under a header of the field memo's own, `from` linking back to it),
// opened to be rewritten. Nothing for a document of no kind.
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import type { PageContext } from '@kuraa-writer/page-kit';
import type { TitleDocument } from '@kuraa-writer/editor/contract';
import FavoriteStar from './FavoriteStar.vue';
import { isKind, KIND_FIELD, titleFrom } from './method.js';
import { FAVORITE, NEW_DOCUMENT, WRITTEN_FROM } from './routes.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; document: TitleDocument }>();
const { ctx, document: doc } = props;

const stemOf = (p: string) => p.slice(p.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '');

/** Its kind, as its header says now: the line is drawn for a document of one. */
const kind = ref<unknown>(null);
const title = ref('');
function read() {
  const h = doc.header();
  kind.value = h?.get(KIND_FIELD) ?? null;
  const t = h?.get('title');
  title.value = typeof t === 'string' && t.trim() ? t.trim() : stemOf(doc.path());
}
const isObservation = computed(() => kind.value === 'observation');

/** Its project, whether it is a favorite of it, and what has been written from it there (the host's). */
const found = shallowRef<{ folder: string | null; favorite?: boolean | undefined; written: { path: string; title: string; kind: string }[] } | null>(null);
const memos = computed(() => (found.value?.written ?? []).filter((w) => w.kind === 'field-memo'));
let asked = 0;
async function load() {
  if (!isKind(kind.value)) return;
  const n = ++asked;
  try {
    const r = await ctx.route(WRITTEN_FROM, { query: { path: doc.path() } });
    if (n === asked) found.value = r;
  } catch {
    // The host busy, or Khaani's host half not there: the line says nothing until it can.
  }
}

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
    <template v-if="isObservation">
      <span>{{ S.fieldMemosOf }}</span>
      <template v-for="(m, i) in memos" :key="m.path">
        <button type="button" class="khaani-link" :data-testid="`khaani-field-memo:${m.path}`" @click="ctx.files.open(m.path)">{{ m.title }}</button><span v-if="i < memos.length - 1" aria-hidden="true">·</span>
      </template>
      <button type="button" class="khaani-memos-copy" :title="S.copyToFieldMemoAbout" :disabled="making" data-testid="khaani-copy-field-memo" @click="copy">{{ S.copyToFieldMemo }}</button>
    </template>
  </div>
</template>
