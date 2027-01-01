<script setup lang="ts">
// One of an item's files, in a tab of its own (decision 0185): opened from the
// item's page, never before. Fetched as it is shown (from this computer where
// kept, else from the library), how far it has come shown as it comes; then a
// PDF, an EPUB (0460) or a web page (1155) drawn by its format's view, an image as it is. Its tab closed while it comes, the
// fetch is stopped.
import { onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import type { PageContext, PageTabFrame } from '@kuraa-writer/page-kit';
import { SHOWN_VIEW } from '@kuraa-writer/editor/contract';
import { EPUB, isEpub, isImage, isPdf, isWebPage, sizeOf, WEB_PAGE } from './files.js';
import { marksOver } from './marks.js';
import { quoteFrom } from './quote.js';
import { S } from './strings.js';
import type { ReferenceService } from './contract.js';
import { REFERENCE_SERVICE } from './contract.js';

// Its feature's context, and its tab (what it shows).
const props = defineProps<{ ctx: PageContext; tab: PageTabFrame }>();

/** What the item's page gave it: the item, the file's key, and what is known of it. */
interface Arg { item?: string; key?: string; title?: string; type?: string; name?: string | null; itemTitle?: string; from?: string }
const arg = (props.tab.arg() ?? {}) as Arg;
const file = { title: arg.title ?? arg.name ?? S.fileUnknown, type: arg.type ?? '', name: arg.name ?? null };

const refs: ReferenceService | undefined = props.ctx.service(REFERENCE_SERVICE) ?? undefined;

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

// A PDF, an EPUB or a web page drawn by the page's view of its kind (`shown.view`, 0417 §3), once its bytes have come.
const viewer = props.ctx.service(SHOWN_VIEW);
const viewBox = useTemplateRef<HTMLElement>('viewBox');
let unmountView: (() => void) | null = null;
watch([shown, viewBox], ([s, box]) => {
  unmountView?.();
  unmountView = null;
  if (!s || !box || !viewer) return;
  try {
    unmountView = viewer.mount(box, { bytes: s.blob, name: file.title, mediaType: isEpub(file) ? EPUB : isWebPage(file) ? WEB_PAGE : 'application/pdf' }, {
      // A passage of its PDF quoted (1117), as from a PDF of the workspace (0215).
      ...(isPdf(file) && arg.item ? {
        selectionActions: (sel, places) => quoteFrom(props.ctx, arg.item!, places)(sel),
        // What is marked on it at its library, over it (1118).
        ...(arg.key ? { layer: marksOver(props.ctx, arg.item, arg.key) } : {}),
      } : {}),
    });
  } catch (e) {
    failed.value = e instanceof Error ? e.message : String(e);
  }
});
onBeforeUnmount(() => {
  stop?.abort();
  unmountView?.();
  if (shown.value) URL.revokeObjectURL(shown.value.url);
});

const percent = () => (total.value ? Math.min(100, Math.floor((got.value / total.value) * 100)) : null);
</script>

<template>
  <div class="library-file-page" data-testid="file-page">
    <template v-if="shown">
      <div v-if="!isImage(file)" ref="viewBox" class="library-file-shown" />
      <div v-else class="library-item-image"><img :src="shown.url" :alt="file.title" data-testid="item-image"></div>
    </template>
    <div v-else class="library-file-coming">
      <p class="library-file-coming-title">{{ file.title }}</p>
      <p v-if="arg.itemTitle" class="muted">{{ arg.itemTitle }}</p>
      <template v-if="failed">
        <p class="library-note warn" role="alert">{{ S.fileFailed(failed) }}</p>
        <button type="button" data-testid="file-retry" @click="fetchIt">{{ S.tryAgain }}</button>
      </template>
      <template v-else>
        <progress class="library-file-progress" :value="total ? got : undefined" :max="total ?? undefined" :aria-label="S.fetching(arg.from)" data-testid="file-progress" />
        <p class="muted" data-testid="file-progress-text">
          {{ S.fetching(arg.from) }}
          <template v-if="got || total">{{ total ? S.progressOf(sizeOf(got), sizeOf(total), percent()!) : sizeOf(got) }}</template>
        </p>
      </template>
    </div>
  </div>
</template>

