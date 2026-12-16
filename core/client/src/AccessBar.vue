<script setup lang="ts">
// Above a document, who reads it (if fewer than everyone); for someone who may
// not change it, a quiet "Read only" at its top right, who may in its tooltip
// (0066, 0508, 0639). And, once, that changes of this person's were not kept
// (0072), with a way to see them.
import { computed, ref } from 'vue';
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import type { FileAccess } from './api.js';
import { S } from './strings.js';

const props = defineProps<{ access: FileAccess }>();
/** Why it is read only, and whom to ask: the mark's tooltip, and what a screen reader reads of it. */
const readOnlyWhy = computed(() => props.access.onlyReading
  ? S.access.onlyReading(props.access.onlyReading)
  : S.access.readOnly(props.access.rule?.by ?? []));
const emit = defineEmits<{ show: [commit: string] }>();

/** Told once, on this browser: the changes not kept that this person has seen to. */
const seenKey = (commit: string) => `kuraa.notKept.${commit}`;
const seenNow = ref(0);
const unseen = computed(() => {
  void seenNow.value;
  return (props.access.notKept ?? []).find((n) => {
    return !browserStorage().local.get(seenKey(n.commit));
  }) ?? null;
});
function seen(commit: string) {
  browserStorage().local.set(seenKey(commit), '1');
  seenNow.value++;
}
</script>

<template>
  <div v-if="unseen" class="banner warn access-bar" data-testid="not-kept-notice">
    <span>{{ S.access.notKept(S.versions.date(unseen.date)) }}</span>
    <button type="button" data-testid="not-kept-show" @click="emit('show', unseen.commit); seen(unseen.commit)">{{ S.access.show }}</button>
    <button type="button" data-testid="not-kept-ok" @click="seen(unseen.commit)">{{ S.access.dismiss }}</button>
  </div>
  <div v-if="access.readers" class="banner info access-bar" data-testid="access">
    <span data-testid="readers-line">{{ S.readers.line(access.readers.words) }}</span>
  </div>
  <!-- Read only (0639): a quiet mark at the document's top right, not a bar over it; why, and whom to ask (reading only
       the workspace, 0508, or a rule's names), in its tooltip and for a screen reader. -->
  <span v-if="!access.canWrite" class="read-only-mark" :title="readOnlyWhy" tabindex="0" data-testid="read-only">
    <svg width="11" height="11" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7.5" rx="1.5" fill="currentColor" /><path d="M5.25 7V5a2.75 2.75 0 0 1 5.5 0v2" fill="none" stroke="currentColor" stroke-width="1.6" /></svg>
    <span aria-hidden="true">{{ S.access.readOnlyMark }}</span>
    <span class="sr-only">{{ readOnlyWhy }}</span>
  </span>
</template>
