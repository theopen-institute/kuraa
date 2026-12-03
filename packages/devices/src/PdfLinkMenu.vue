<script setup lang="ts">
// A PDF opened from a device and a library's file (0251), at the end of the bar above it: how it stands, in a few
// words (in step with Zotero, not kept in step, in Zotero), and a ⋯ menu that says it in full with what may be done:
// Unlink, where linked; Copy marks and Link, where it is the same file as the library's; or why marks may not be
// written there.
import { onBeforeUnmount, ref, watch } from 'vue';
import type { PdfLinkMatch, PdfLinkView } from '@kuraa/feature-kit/client';
import { S } from './strings.js';

const props = defineProps<{
  link: PdfLinkView | null;
  match: PdfLinkMatch | null;
  /** The device's label: 'reMarkable'. */
  label: string;
  /** What is under way: nothing may be started meanwhile. */
  busy: 'link' | 'copy' | 'unlink' | null;
}>();
const emit = defineEmits<{ act: [what: 'link' | 'copy' | 'unlink'] }>();

const open = ref(false);
const root = ref<HTMLElement | null>(null);
const source = () => props.link?.source.label ?? props.match?.sourceLabel ?? '';

/** Today's time, else the date. */
const when = (at: string | null) => {
  if (!at) return '';
  const d = new Date(at);
  return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString();
};

/** How it stands, in a few words; what is under way, while it is. */
const state = () => {
  const p = props.link;
  if (props.busy) return props.busy === 'copy' ? S.pdfLink.copying : props.busy === 'link' ? S.pdfLink.linking : S.pdfLink.unlinking;
  if (!p) return S.pdfLink.inSource(source());
  return p.state === 'stopped' ? S.pdfLink.stoppedShort(source()) : S.pdfLink.inStepWith(source(), when(p.at));
};

function act(what: 'link' | 'copy' | 'unlink') {
  open.value = false;
  emit('act', what);
}

/** Closed by a press outside it, or Escape. */
function away(e: Event) {
  if (e instanceof KeyboardEvent ? e.key === 'Escape' : !root.value?.contains(e.target as Node)) open.value = false;
}
watch(open, (o) => {
  for (const kind of ['pointerdown', 'keydown'] as const) {
    if (o) document.addEventListener(kind, away, true);
    else document.removeEventListener(kind, away, true);
  }
});
onBeforeUnmount(() => (open.value = false));
</script>

<template>
  <span ref="root" class="pdf-link-menu" data-testid="device-pdf-link">
    <span
      class="pdf-link-state"
      :class="{ 'pdf-link-warn': link?.state === 'stopped', muted: !link }"
      data-testid="device-pdf-link-state"
    >{{ state() }}</span>
    <button
      type="button"
      class="pdf-link-more"
      :aria-expanded="open"
      aria-haspopup="menu"
      :aria-label="S.pdfLink.more(source())"
      :title="S.pdfLink.more(source())"
      data-testid="device-pdf-link-more"
      @click="open = !open"
    >⋯</button>
    <div v-if="open" class="pdf-link-pop" role="menu" data-testid="device-pdf-link-menu">
      <template v-if="link">
        <p class="pdf-link-said" :class="{ 'pdf-link-warn': link.state === 'stopped' }">
          {{ S.pdfLink.from(source()) }} ·
          <template v-if="link.state === 'stopped'">{{ S.pdfLink.stopped }}: {{ link.why.join(' ') }}</template>
          <template v-else>{{ S.pdfLink.marks(link.marks.written, source()) }} · <span :title="link.at ? new Date(link.at).toLocaleString() : ''">{{ link.at ? S.pdfLink.inStep(when(link.at)) : S.pdfLink.notYet }}</span></template>
          <span v-if="link.notWritten.length" class="muted" :title="link.notWritten.join(' ')"> · {{ S.pdfLink.notWritten(link.notWritten.length) }}</span>
        </p>
        <button type="button" role="menuitem" :disabled="!!busy" :title="S.pdfLink.unlinkTitle(source())" data-testid="device-pdf-unlink" @click="act('unlink')">{{ S.pdfLink.unlink }}</button>
      </template>
      <template v-else-if="match">
        <p class="pdf-link-said">{{ S.pdfLink.same(match.title, source(), match.libraryName) }}<span v-if="match.mayWrite" class="muted"> · {{ match.mayWrite }}</span></p>
        <template v-if="!match.mayWrite">
          <button type="button" role="menuitem" :disabled="!!busy" :title="S.pdfLink.copyTitle(source())" data-testid="device-pdf-copy" @click="act('copy')">{{ S.pdfLink.copyTo(source()) }}</button>
          <button type="button" role="menuitem" :disabled="!!busy" :title="S.pdfLink.linkTitle(label, source())" data-testid="device-pdf-link-it" @click="act('link')">{{ S.pdfLink.linkTo(source()) }}</button>
        </template>
      </template>
    </div>
  </span>
</template>

<style>
.pdf-link-menu { position: relative; display: inline-flex; align-items: center; gap: var(--sp-4); margin-left: auto; min-width: 0; }
.pdf-link-state { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pdf-link-warn { color: var(--warn, #b45309); }
.pdf-link-more { padding: 0 var(--sp-8); line-height: 1.6; }
.pdf-link-pop { position: absolute; right: 0; top: calc(100% + var(--sp-4)); z-index: 5; display: flex; flex-direction: column; align-items: stretch; gap: var(--sp-2); width: max-content; max-width: min(380px, 80vw); padding: var(--sp-6); border: 1px solid var(--border); border-radius: var(--r-4, 6px); background: var(--bg); box-shadow: 0 4px 16px rgb(0 0 0 / 0.25); }
.pdf-link-said { margin: 0 0 var(--sp-4); padding: var(--sp-2) var(--sp-6); white-space: normal; overflow-wrap: anywhere; }
.pdf-link-pop button[role='menuitem'] { text-align: left; border: 0; background: none; padding: var(--sp-4) var(--sp-6); border-radius: var(--r-2); }
.pdf-link-pop button[role='menuitem']:hover:not(:disabled) { background: var(--hover); }
</style>
