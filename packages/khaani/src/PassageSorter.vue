<script setup lang="ts">
// A code's passages sorted (0609: a code split, as ATLAS.ti's Split Code does it): each passage coded with it itself,
// with its document, and a button for each code it may go to; pressed, a passage of yours is given that code (Coding's
// `recode`) and says where it went. Others' passages are shown, theirs to recode; those left stay where they are.
import { onMounted, ref } from 'vue';
import type { CodebookCode, CodedPassage } from '@kuraa-writer/coding/contract';
import type { ProjectView } from './project.js';
import { S } from './strings.js';

const props = defineProps<{ p: ProjectView; code: CodebookCode; into: CodebookCode[] }>();
const emit = defineEmits<{ done: [] }>();

const passages = ref<CodedPassage[] | null>(null);
/** Where each passage went, by its document and id. */
const sent = ref<Record<string, string>>({});
const key = (x: Pick<CodedPassage, 'path' | 'id'>) => `${x.path}\n${x.id}`;
const busy = ref<string | null>(null);

onMounted(async () => {
  passages.value = await props.p.passagesOf(props.code.id).catch(() => []);
});

async function send(x: CodedPassage, to: CodebookCode) {
  if (busy.value) return;
  busy.value = key(x);
  try {
    if (await props.p.recode([{ path: x.path, id: x.id }], to)) sent.value = { ...sent.value, [key(x)]: to.label };
  } finally {
    busy.value = null;
  }
}
const shortQuote = (q: string) => (q.length > 280 ? `${q.slice(0, 277).trimEnd()}…` : q);
</script>

<template>
  <div class="khaani-code-panel" data-testid="khaani-code-sort">
    <p class="khaani-code-panel-head">{{ S.sortHead(code.label) }}</p>
    <p class="khaani-muted">{{ S.sortAbout }}</p>
    <p v-if="passages === null" class="khaani-muted">{{ S.loading }}</p>
    <p v-else-if="!passages.length" class="khaani-muted">{{ S.sortNone }}</p>
    <ul v-else class="khaani-sort-list">
      <li v-for="x in passages" :key="key(x)" class="khaani-sort-item" :class="{ 'khaani-sort-sent': sent[key(x)] }" data-testid="khaani-sort-passage">
        <blockquote class="khaani-sort-quote">{{ x.quote ? shortQuote(x.quote) : x.whole ? S.sortWhole : S.sortPoint }}</blockquote>
        <div class="khaani-sort-meta">
          <button type="button" class="khaani-item-link" @click="p.open(x.path, $event)">{{ p.titleOf(x.path) }}</button>
          <span v-if="!x.mine" class="khaani-muted">{{ S.sortBy(x.by) }}</span>
          <span v-if="sent[key(x)]" class="khaani-muted">{{ S.sortSent(sent[key(x)]!) }}</span>
          <template v-else-if="x.mine">
            <button v-for="c in into" :key="c.id" type="button" class="khaani-sort-to" :disabled="!!busy" :style="{ '--khaani-code': c.color ?? 'var(--muted)' }" :data-testid="`khaani-sort-to:${c.label}`" @click="send(x, c)">{{ c.label }}</button>
          </template>
        </div>
      </li>
    </ul>
    <div class="khaani-code-panel-actions">
      <button type="button" class="khaani-step-do" @click="emit('done')">{{ S.sortDone }}</button>
    </div>
  </div>
</template>
