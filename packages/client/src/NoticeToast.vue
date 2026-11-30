<script setup lang="ts">
// News in passing (an outside edit merged, a conflict, a version saved): a note
// in the corner. Information fades; warnings stay until dismissed.
import { shallowRef, watch } from 'vue';
import type { Notice } from './types.js';
import { S } from './strings.js';

const props = defineProps<{ notice: Notice | null }>();
const emit = defineEmits<{ dismiss: [notice: Notice] }>();
// The note that faded or was dismissed: that one, not its words, so the same words said again
// are shown again (0136: a second "Saved version", a second outside edit merged, were not).
const hidden = shallowRef<Notice | null>(null);

watch(() => props.notice, (notice, _prev, onCleanup) => {
  // Warnings, and notes with something to do, stay until dismissed.
  if (!notice || notice.kind === 'warn' || notice.actions?.length) return;
  const t = setTimeout(() => {
    hidden.value = notice;
    // Told as a dismissal is, so a note this one was said over can be shown again.
    emit('dismiss', notice);
  }, 6000);
  onCleanup(() => clearTimeout(t));
}, { immediate: true });

function dismiss() {
  const notice = props.notice;
  hidden.value = notice;
  if (notice) emit('dismiss', notice);
}
</script>

<template>
  <div
    v-if="notice && hidden !== notice"
    :class="['notice-toast', notice.kind]"
    :role="notice.kind === 'warn' ? 'alert' : 'status'"
    data-testid="notice"
  >
    <span class="notice-text">{{ notice.text }}</span>
    <button type="button" class="notice-dismiss" :aria-label="S.common.dismiss" @click="dismiss">×</button>
    <!-- On a line of their own, below the words: the last (the one to do) at the right. -->
    <span v-if="notice.actions?.length" class="notice-actions">
      <button v-for="a in notice.actions" :key="a.label" type="button" :data-testid="a.testid" @click="a.run()">{{ a.label }}</button>
    </span>
  </div>
</template>
