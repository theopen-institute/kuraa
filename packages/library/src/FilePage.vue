<script setup lang="ts">
// One of an item's files, in a tab of its own (decision 0185): opened from the
// item's page, never before. Fetched as it is shown (from this computer where
// kept, else from the library), how far it has come shown as it comes; then a
// PDF drawn by pdf.js, an image as it is. Its tab closed while it comes, the
// fetch is stopped.
import { onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import type { PageContext, PageTabFrame } from '@kuraa-writer/feature-kit/client';
import { SHOWN_VIEW, type ShownView } from '@kuraa-writer/editor/contract';
import { isPdf, sizeOf } from './files.js';
import { S } from './strings.js';
import type { ReferenceService } from './contract.js';
import { REFERENCE_SERVICE } from './contract.js';

// Its feature's context, and its tab (what it shows).
const props = defineProps<{ ctx: PageContext; tab: PageTabFrame }>();

/** What the item's page gave it: the item, the file's key, and what is known of it. */
interface Arg { item?: string; key?: string; title?: string; type?: string; name?: string | null; itemTitle?: string; from?: string }
const arg = (props.tab.arg() ?? {}) as Arg;
const file = { title: arg.title ?? arg.name ?? S.fileUnknown, type: arg.type ?? '', name: arg.name ?? null };

const refs: ReferenceService | undefined = props.ctx.service<ReferenceService>(REFERENCE_SERVICE) ?? undefined;

const got = ref(0);
const total = ref<number | null>(null);
const failed = ref<string | null>(null);
const shown = shallowRef<{ blob: Blob; url: string } | null>(null);
let stop: AbortController | null = null;

async function fetchIt() {
  if (!refs || !arg.item || !arg.key) return void (failed.value = S.noItem);
  failed.value = null;
  got.value = 0;
  total.value = null;
  stop = new AbortController();
  const signal = stop.signal;
  try {
    const blob = await refs.file(arg.item, arg.key, {
      signal,
      progress: (n, of) => {
        got.value = n;
        total.value = of;
      },
    });
    if (signal.aborted) return;
    shown.value = { blob, url: URL.createObjectURL(blob) };
  } catch (e) {
    if (!signal.aborted) failed.value = e instanceof Error ? e.message : String(e);
  }
}
onMounted(fetchIt);

// A PDF drawn by the page's view of PDFs (`shown.view`, 0417 §3), once its bytes have come.
const viewer = props.ctx.service<ShownView>(SHOWN_VIEW);
const pdfBox = useTemplateRef<HTMLElement>('pdfBox');
let unmountPdf: (() => void) | null = null;
watch([shown, pdfBox], ([s, box]) => {
  unmountPdf?.();
  unmountPdf = null;
  if (!s || !box || !viewer) return;
  try {
    unmountPdf = viewer.mount(box, { bytes: s.blob, name: file.title, mediaType: 'application/pdf' });
  } catch (e) {
    failed.value = e instanceof Error ? e.message : String(e);
  }
});
onBeforeUnmount(() => {
  stop?.abort();
  unmountPdf?.();
  if (shown.value) URL.revokeObjectURL(shown.value.url);
});

const percent = () => (total.value ? Math.min(100, Math.floor((got.value / total.value) * 100)) : null);
</script>

<template>
  <div class="file-page" data-testid="file-page">
    <template v-if="shown">
      <div v-if="isPdf(file)" ref="pdfBox" class="file-shown" />
      <div v-else class="item-image"><img :src="shown.url" :alt="file.title" data-testid="item-image"></div>
    </template>
    <div v-else class="file-coming">
      <p class="file-coming-title">{{ file.title }}</p>
      <p v-if="arg.itemTitle" class="muted">{{ arg.itemTitle }}</p>
      <template v-if="failed">
        <p class="library-note warn" role="alert">{{ S.fileFailed(failed) }}</p>
        <button type="button" data-testid="file-retry" @click="fetchIt">{{ S.tryAgain }}</button>
      </template>
      <template v-else>
        <progress class="file-progress" :value="total ? got : undefined" :max="total ?? undefined" :aria-label="S.fetching(arg.from)" data-testid="file-progress" />
        <p class="muted" data-testid="file-progress-text">
          {{ S.fetching(arg.from) }}
          <template v-if="got || total">{{ total ? S.progressOf(sizeOf(got), sizeOf(total), percent()!) : sizeOf(got) }}</template>
        </p>
      </template>
    </div>
  </div>
</template>

<style>
.file-page { height: 100%; min-height: 0; display: flex; flex-direction: column; }
.file-page > .file-shown { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.file-shown > .shown-file-view { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.file-coming { margin: auto; width: min(420px, 100% - 32px); text-align: center; }
.file-coming p { margin: 0 0 6px; overflow-wrap: anywhere; }
.file-coming-title { font-weight: 600; }
.file-progress { width: 100%; margin: 14px 0 6px; }
.item-image { flex: 1; overflow: auto; padding: var(--sp-16); text-align: center; }
.item-image img { max-width: 100%; }
</style>
