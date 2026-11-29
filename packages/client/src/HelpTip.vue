<script setup lang="ts">
// A (?) beside a setting (decision 0152): what more there is to say about it,
// out of the way until asked for. Pointing at it or focusing it shows the text;
// a click keeps it shown until another click, Escape, a click elsewhere or
// scrolling. Reka UI's tooltip (0158): placed beside the (?), kept within the
// window, and the button's description while shown; Escape closes it alone
// (Settings stays open). Drawn where it is (not at the page's end), so it is in the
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

function hide() {
  pinned.value = false;
  shown.value = false;
  window.removeEventListener('scroll', hide, true);
  window.removeEventListener('resize', hide);
  document.removeEventListener('keydown', key, true);
}
/** The tooltip's own showing and hiding (pointing, focus), except that a click keeps it. */
function update(open: boolean) {
  if (open) show();
  else if (!pinned.value) hide();
}
function show() {
  shown.value = true;
  window.addEventListener('scroll', hide, true);
  window.addEventListener('resize', hide);
  document.addEventListener('keydown', key, true);
}
function click() {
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
        <TooltipTrigger
          as="button"
          type="button"
          class="help-tip-button"
          :aria-label="about ? S.common.aboutThis(about) : S.common.moreAbout"
          data-testid="help-tip"
          @click.prevent="click"
        >?</TooltipTrigger>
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
