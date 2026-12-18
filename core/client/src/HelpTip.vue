<script setup lang="ts">
// A (?) beside a setting (decision 0152): what more there is to say about it,
// out of the way until asked for. Pointing at it or focusing it shows the text;
// a click keeps it shown until another click, Escape, a click elsewhere or
// scrolling. Reka UI's tooltip (0160): placed beside the (?), kept within the
// window, and the button's description while shown; Escape closes it alone
// (Settings stays open), and it stays closed while the pointer rests on the (?). Drawn where it is (not at the page's end), so it is in the
// dialog, above it and not inert.
import { onBeforeUnmount, ref } from 'vue';
import { TooltipContent, TooltipProvider, TooltipRoot, TooltipTrigger } from 'reka-ui';
import { S } from './strings.js';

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
    if (!dismissed) show();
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
</script>

<template>
  <span class="help-tip">
    <TooltipProvider :delay-duration="0" disable-closing-trigger>
      <TooltipRoot :open="shown" @update:open="update">
        <!-- Its ? drawn, not typed (0899): centred in its circle whatever the font's metrics. -->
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
  </span>
</template>
