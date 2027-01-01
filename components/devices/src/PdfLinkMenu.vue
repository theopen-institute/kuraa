<script setup lang="ts">
// A PDF opened from a device and a library's file (0251), at the end of the tools' bar: a link icon that says how it
// stands by how it looks (linked; linked but not kept in step; not linked, a link to be made), in words on hovering,
// and opens a popover (the window's, 0417) that says it in full with what may be done: Unlink, where linked; Copy marks
// and Link, where it is the same file as the library's; or why marks may not be written there. Its item's page in the
// Library first (1152), where the Library is in use.
import type { FeatureWindow } from '@kuraa-writer/page-kit';
import type { PdfLinkMatch, PdfLinkView } from './contract.js';
import BarMenu from './BarMenu.vue';
import { S } from './strings.js';

const props = defineProps<{
  /** The window, whose popover it opens. */
  win: FeatureWindow;
  link: PdfLinkView | null;
  match: PdfLinkMatch | null;
  /** The device's label: 'reMarkable'. */
  label: string;
  /** What is under way: nothing may be started meanwhile. */
  busy: 'link' | 'copy' | 'unlink' | null;
  /** Whether its item has a page to show. */
  page: boolean;
}>();
const emit = defineEmits<{ act: [what: 'link' | 'copy' | 'unlink']; item: [e: MouseEvent] }>();

const source = () => props.link?.source.label ?? props.match?.sourceLabel ?? '';

/** Today's time, else the date. */
const when = (at: string | null) => {
  if (!at) return '';
  const d = new Date(at);
  return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString();
};

/** How it stands: linked, stopped, or a link to be made. */
const kind = () => (props.link ? (props.link.state === 'stopped' ? 'stopped' : 'linked') : 'available');

/** How it stands, in a few words (the icon's name and tooltip); what is under way, while it is. */
const state = () => {
  const p = props.link;
  if (props.busy) return props.busy === 'copy' ? S.pdfLink.copying : props.busy === 'link' ? S.pdfLink.linking : S.pdfLink.unlinking;
  if (!p) return S.pdfLink.inSource(source());
  return p.state === 'stopped' ? S.pdfLink.stoppedShort(source()) : S.pdfLink.inStepWith(source(), when(p.at));
};
</script>

<template>
  <BarMenu class="devices-pdf-link-menu" :class="`devices-pdf-link-${kind()}`" :win="win" :label="state()" bare data-testid="device-pdf-link" :data-state="kind()">
    <template #button>
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        <g fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round">
          <path d="M6.9 9.1a2.5 2.5 0 0 0 3.5 0l2.3-2.3a2.5 2.5 0 0 0-3.5-3.5l-.8.8" />
          <path d="M9.1 6.9a2.5 2.5 0 0 0-3.5 0L3.3 9.2a2.5 2.5 0 0 0 3.5 3.5l.8-.8" />
        </g>
      </svg>
      <!-- Not kept in step: a mark of warning; a link to be made: a plus. -->
      <span v-if="kind() !== 'linked'" class="devices-pdf-link-badge" aria-hidden="true">{{ kind() === 'stopped' ? '!' : '+' }}</span>
    </template>
    <template #default="{ close }">
      <template v-if="link">
        <p class="devices-pdf-link-said" :class="{ 'devices-pdf-link-warn': link.state === 'stopped' }" data-testid="device-pdf-link-menu">
          {{ S.pdfLink.from(source()) }} ·
          <template v-if="link.state === 'stopped'">{{ S.pdfLink.stopped }}: {{ link.why.join(' ') }}</template>
          <template v-else>{{ S.pdfLink.marks(link.marks.written, source()) }} · <span :title="link.at ? new Date(link.at).toLocaleString() : ''">{{ link.at ? S.pdfLink.inStep(when(link.at)) : S.pdfLink.notYet }}</span></template>
          <span v-if="link.notWritten.length" class="muted" :title="link.notWritten.join(' ')"> · {{ S.pdfLink.notWritten(link.notWritten.length) }}</span>
        </p>
        <button v-if="page" type="button" role="menuitem" data-testid="device-pdf-item" @click="close(); emit('item', $event)">{{ S.pdfLink.item }}</button>
        <button type="button" role="menuitem" :disabled="!!busy" :title="S.pdfLink.unlinkTitle(source())" data-testid="device-pdf-unlink" @click="close(); emit('act', 'unlink')">{{ S.pdfLink.unlink }}</button>
      </template>
      <template v-else-if="match">
        <p class="devices-pdf-link-said" data-testid="device-pdf-link-menu">{{ S.pdfLink.same(match.title, source(), match.libraryName) }}<span v-if="match.mayWrite" class="muted"> · {{ match.mayWrite }}</span></p>
        <button v-if="page" type="button" role="menuitem" data-testid="device-pdf-item" @click="close(); emit('item', $event)">{{ S.pdfLink.item }}</button>
        <template v-if="!match.mayWrite">
          <button type="button" role="menuitem" :disabled="!!busy" :title="S.pdfLink.copyTitle(source())" data-testid="device-pdf-copy" @click="close(); emit('act', 'copy')">{{ S.pdfLink.copyTo(source()) }}</button>
          <button type="button" role="menuitem" :disabled="!!busy" :title="S.pdfLink.linkTitle(label, source())" data-testid="device-pdf-link-it" @click="close(); emit('act', 'link')">{{ S.pdfLink.linkTo(source()) }}</button>
        </template>
      </template>
    </template>
  </BarMenu>
</template>
