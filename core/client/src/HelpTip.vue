<script setup lang="ts">
// A (?) beside a setting (decision 0152): what more there is to say about it,
// out of the way until asked for. Pointing at it or focusing it shows the text;
// a click keeps it shown until another click, Escape, a click elsewhere or
// scrolling. Reka UI's tooltip (0160): placed beside the (?), kept within the
// window, and the button's description while shown; Escape closes it alone
// (Settings stays open), and it stays closed while the pointer rests on the (?). Drawn where it is (not at the page's end), so it is in the
// dialog, above it and not inert. On a phone's width, where nothing is pointed at and a box beside it covers what it is
// about, a sheet at the window's foot instead (1108): opened by a press, closed as a phone's other sheets are.
import { onBeforeUnmount, ref, useTemplateRef, watch } from 'vue';
import { TooltipContent, TooltipProvider, TooltipRoot, TooltipTrigger } from 'reka-ui';
import ModalDialog from './ModalDialog.vue';
import { sheetSwipe } from './sheetSwipe.js';
import { S } from './strings.js';
import { narrowNow, PHONE_QUERY } from './widths.js';

defineProps<{
  /** Its text; or, in its place, what is put in it (the default slot). */
  text?: string;
  /** What it is about, for the button's name ("About Relays"). */
  about?: string;
}>();

const shown = ref(false);
/** Kept shown by a click. */
const pinned = ref(false);
/**
 * Closed by Escape while pointed at or focused: not shown again by that same pointing or focus (the tooltip's own
 * opening on pointing may come just after, as a click came quickly), until the pointer comes or goes or focus leaves.
 */
let dismissed = false;
const undismiss = () => {
  dismissed = false;
};

function hide() {
  pinned.value = false;
  shown.value = false;
  window.removeEventListener('scroll', hide, true);
  window.removeEventListener('resize', hide);
  document.removeEventListener('keydown', key, true);
}
/** The tooltip's own showing and hiding (pointing, focus), except that a click keeps it. */
function update(open: boolean) {
  if (open) {
    if (!dismissed && !narrowNow(PHONE_QUERY)) show();
  } else if (!pinned.value) hide();
}
function show() {
  shown.value = true;
  window.addEventListener('scroll', hide, true);
  window.addEventListener('resize', hide);
  document.addEventListener('keydown', key, true);
}
function click() {
  undismiss();
  if (narrowNow(PHONE_QUERY)) {
    asSheet.value = true;
    return;
  }
  if (pinned.value) return hide();
  pinned.value = true;
  show();
}
/**
 * Escape closes it, and only it: taken before the dialog it is in hears it (the tooltip's own
 * Escape comes after), and wherever focus is (a clicked button keeps none in WebKit).
 */
function key(e: KeyboardEvent) {
  if (e.key !== 'Escape') return;
  e.preventDefault();
  dismissed = true;
  hide();
}
/** A press elsewhere closes it; on the (?) itself, its click does. */
const outside = (e: Event) => e.defaultPrevented || hide();
onBeforeUnmount(hide);

/** On a phone: shown as a sheet. */
const asSheet = ref(false);
const sheet = useTemplateRef<HTMLElement>('sheet');
const grab = useTemplateRef<HTMLElement>('grab');
watch(sheet, (el, _was, onCleanup) => {
  if (el && grab.value) onCleanup(sheetSwipe(el, grab.value, { enabled: () => true, close: closeSheet }));
});
const closeSheet = () => {
  asSheet.value = false;
};
</script>

<template>
  <span class="help-tip">
    <TooltipProvider :delay-duration="0" disable-closing-trigger>
      <TooltipRoot :open="shown" @update:open="update">
        <!-- Its ? drawn, not typed (0900): centred in its circle whatever the font's metrics. -->
        <TooltipTrigger
          as="button"
          type="button"
          class="help-tip-button"
          :aria-label="about ? S.common.aboutThis(about) : S.common.moreAbout"
          data-testid="help-tip"
          @click.prevent="click"
          @pointerenter="undismiss"
          @pointerleave="undismiss"
          @blur="undismiss"
        >
          <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M5.75 5.7a2.25 2.25 0 1 1 3.97 1.45C9.08 7.92 8 8.6 8 9.3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /><circle cx="8" cy="11.75" r="0.95" fill="currentColor" /></svg>
        </TooltipTrigger>
        <TooltipContent
          class="help-tip-pop"
          side="bottom"
          :side-offset="6"
          :collision-padding="8"
          data-testid="help-tip-text"
          @pointer-down-outside="outside"
        ><slot>{{ text }}</slot></TooltipContent>
      </TooltipRoot>
    </TooltipProvider>
    <Teleport v-if="asSheet" to="body">
      <ModalDialog class="help-tip-sheet-over" :label="about ? S.common.aboutThis(about) : S.common.moreAbout" @escape="closeSheet" @backdrop="closeSheet">
        <div ref="sheet" class="modal help-tip-sheet" data-testid="help-tip-sheet">
          <button ref="grab" type="button" class="window-sheet-grab" :aria-label="S.common.close" @click="closeSheet" />
          <div class="help-tip-sheet-text"><slot>{{ text }}</slot></div>
        </div>
      </ModalDialog>
    </Teleport>
  </span>
</template>
