<script setup lang="ts">
// A PDF of the workspace, shown: fetched from the host, then drawn. Its fetch
// stopped if it is closed first; a failure said, with Try again.
import { onBeforeUnmount, onMounted, shallowRef } from 'vue';
import type { FormatViewContext } from '@kuraa/editor-kit';
import PdfView from '@kuraa/feature-ui/PdfView.vue';

/** What it says. */
const S = {
  loading: 'Loading…',
  failed: (why: string) => `The PDF could not be had from the host: ${why}`,
  again: 'Try again',
};

const props = defineProps<{ ctx: FormatViewContext }>();

const blob = shallowRef<Blob | null>(null);
const failed = shallowRef<string | null>(null);
let stop: AbortController | null = null;

async function load() {
  stop?.abort();
  const mine = (stop = new AbortController());
  failed.value = null;
  blob.value = null;
  try {
    const b = await props.ctx.file({ signal: mine.signal });
    if (!mine.signal.aborted) blob.value = b;
  } catch (e) {
    if (!mine.signal.aborted) failed.value = e instanceof Error ? e.message : String(e);
  }
}

onMounted(load);
onBeforeUnmount(() => stop?.abort());
</script>

<template>
  <div class="pdf-file" data-testid="pdf-file">
    <PdfView v-if="blob" :blob="blob" :title="ctx.name" />
    <div v-else-if="failed" class="pdf-file-failed" role="alert">
      <p>{{ S.failed(failed) }}</p>
      <button type="button" data-testid="pdf-file-again" @click="load">{{ S.again }}</button>
    </div>
    <p v-else class="muted pdf-file-loading">{{ S.loading }}</p>
  </div>
</template>

<style>
.pdf-file { height: 100%; min-height: 0; display: flex; flex-direction: column; }
.pdf-file > .pdf-view { flex: 1; }
.pdf-file-failed { padding: 16px; font-size: 13px; }
.pdf-file-failed p { margin: 0 0 8px; color: var(--warn, #b45309); }
.pdf-file-loading { padding: 16px; margin: 0; font-size: 13px; }
</style>
