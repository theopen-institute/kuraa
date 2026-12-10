<script setup lang="ts">
// Under an open observation's title, where it is in a Khaani project (0604): the field memos written from it, each
// opened at a click, and ＋ Field memo, a new one begun as a copy of it (its second draft: its body, under a header of
// the field memo's own, `from` linking back to it), opened to be rewritten. Nothing for any other document.
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import type { PageContext } from '@kuraa-writer/page-kit';
import type { TitleDocument } from '@kuraa-writer/editor/contract';
import { KIND_FIELD, titleFrom } from './method.js';
import { NEW_DOCUMENT, WRITTEN_FROM } from './routes.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; document: TitleDocument }>();
const { ctx, document: doc } = props;

const stemOf = (p: string) => p.slice(p.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '');

/** Its kind, as its header says now: the line is drawn for an observation alone. */
const kind = ref<unknown>(null);
const title = ref('');
function read() {
  const h = doc.header();
  kind.value = h?.get(KIND_FIELD) ?? null;
  const t = h?.get('title');
  title.value = typeof t === 'string' && t.trim() ? t.trim() : stemOf(doc.path());
}
const isObservation = computed(() => kind.value === 'observation');

/** Its project, and what has been written from it there (the host's). */
const found = shallowRef<{ folder: string | null; written: { path: string; title: string; kind: string }[] } | null>(null);
const memos = computed(() => (found.value?.written ?? []).filter((w) => w.kind === 'field-memo'));
let asked = 0;
async function load() {
  if (!isObservation.value) return;
  const n = ++asked;
  try {
    const r = await ctx.route(WRITTEN_FROM, { query: { path: doc.path() } });
    if (n === asked) found.value = r;
  } catch {
    // The host busy, or Khaani's host half not there: the line says nothing until it can.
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
  <div v-if="isObservation && found?.folder != null" class="khaani-memos" data-kind="field-memo" data-testid="khaani-field-memos">
    <span>{{ S.fieldMemosOf }}</span>
    <template v-for="(m, i) in memos" :key="m.path">
      <button type="button" class="khaani-link" :data-testid="`khaani-field-memo:${m.path}`" @click="ctx.files.open(m.path)">{{ m.title }}</button><span v-if="i < memos.length - 1" aria-hidden="true">·</span>
    </template>
    <button type="button" class="khaani-memos-copy" :title="S.copyToFieldMemoAbout" :disabled="making" data-testid="khaani-copy-field-memo" @click="copy">{{ S.copyToFieldMemo }}</button>
  </div>
</template>
