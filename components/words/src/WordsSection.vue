<script setup lang="ts">
// A document's words in the inspector (0210): how many, its target (kept in its
// header, target-words, for everyone) with how far along it is, and your total
// today; the Words panel a click away, for the days before and a day's target.
import { computed, ref, watch } from 'vue';
import type { PageContext } from '@kuraa-writer/page-kit';
import type { InspectorHere } from '@kuraa-writer/inspector/contract';
import { targetOf, viewWords } from './count.js';
import { useLiveWords } from './live.js';
import { day, days, load, yours } from './session.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; here: InspectorHere }>();
const here = props.here;
const ctx = props.ctx;
// The inspector gives the open document's view (inspector.sections 1.0): its words counted from it as it is typed.
const { words, target, hasHeader, recount } = useLiveWords(ctx, { path: here.path, header: here.header, words: () => { const path = here.path(); return viewWords(here.view(), path ? ctx.files.typeOf(path) : undefined); }, onDocument: here.onDocument });
void load(ctx);

const today = computed(() => {
  void days.value;
  return yours(ctx, day());
});
const percent = computed(() => (target.value ? Math.min(100, Math.round(((words.value ?? 0) / target.value) * 100)) : 0));
const field = ref('');
watch(target, (t) => (field.value = t ? String(t) : ''), { immediate: true });
function saveTarget() {
  const t = targetOf(field.value);
  if (t === target.value) return;
  here.header()?.set({ 'target-words': t });
  recount();
}
</script>

<template>
  <div class="words-section" data-testid="words-section">
    <p class="words-section-count"><strong data-testid="words-section-count">{{ words === null ? '…' : words.toLocaleString() }}</strong> {{ S.words }}<template v-if="target"> {{ S.ofTarget(target, percent) }}</template></p>
    <div v-if="target" class="words-progress" role="progressbar" :aria-valuenow="percent" aria-valuemin="0" aria-valuemax="100"><span :style="{ width: `${percent}%` }" /></div>
    <label class="words-section-field">
      <span>{{ S.documentTarget }}</span>
      <input v-model="field" type="text" inputmode="numeric" :placeholder="S.none" :disabled="!hasHeader" data-testid="words-section-target" @change="saveTarget" @keydown.enter="saveTarget" />
    </label>
    <p class="words-section-quiet">{{ S.todayLine(today.net) }} · <button type="button" class="words-section-link" data-testid="words-section-more" @click="ctx.window.open('words')">{{ S.more }}</button></p>
  </div>
</template>
