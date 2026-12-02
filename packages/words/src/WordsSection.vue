<script setup lang="ts">
// A document's words in the inspector (0210): how many, its target (kept in its
// header, target-words, for everyone) with how far along it is, and your total
// today; the Words panel a click away, for the days before and a day's target.
import { computed, ref, watch } from 'vue';
import type { FeatureClientContext } from '@kuraa/feature-kit/client';
import type { InspectorHere } from '@kuraa/inspector/contract';
import { targetOf } from './count.js';
import { useLiveWords } from './live.js';
import { day, days, load, yours } from './session.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: FeatureClientContext; here: InspectorHere }>();
const here = props.here;
const ctx = { ...props.ctx, path: here.path, view: here.view, header: here.header, onDocument: here.onDocument };
const { words, target, hasHeader, recount } = useLiveWords(ctx);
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
    <p class="words-section-count"><strong data-testid="words-section-count">{{ (words ?? 0).toLocaleString() }}</strong> {{ S.words }}<template v-if="target"> {{ S.ofTarget(target, percent) }}</template></p>
    <div v-if="target" class="words-progress" role="progressbar" :aria-valuenow="percent" aria-valuemin="0" aria-valuemax="100"><span :style="{ width: `${percent}%` }" /></div>
    <label class="inspector-field">
      <span>{{ S.documentTarget }}</span>
      <input v-model="field" type="text" inputmode="numeric" :placeholder="S.none" :disabled="!hasHeader" data-testid="words-section-target" @change="saveTarget" @keydown.enter="saveTarget" />
    </label>
    <p class="inspector-quiet">{{ S.todayLine(today.net) }} · <button type="button" class="inspector-link" data-testid="words-section-more" @click="ctx.openPanel('words')">{{ S.more }}</button></p>
  </div>
</template>

<style>
.words-section { display: grid; gap: var(--sp-8); }
.words-section-count { margin: 0; }
.words-section-count strong { font-size: var(--fs-18); font-weight: 600; font-variant-numeric: tabular-nums; }
.words-section .words-progress { height: 6px; border-radius: var(--r-3); background: var(--border); overflow: hidden; }
.words-section .words-progress > span { display: block; height: 100%; background: var(--accent); }
</style>
