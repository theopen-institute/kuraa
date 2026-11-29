<script setup lang="ts">
// A (?) beside a setting (decision 0152): what more there is to say about it,
// out of the way until asked for. Pointing at it or focusing it shows the text;
// a click keeps it shown until another click, Escape, or a click elsewhere. The
// text is the button's description either way, for a screen reader.
//
// Drawn fixed, beside the (?), so the window's scrolling does not cut it off;
// scrolling closes it.
import { nextTick, onBeforeUnmount, ref, useId, useTemplateRef } from 'vue';
import { S } from './strings.js';

defineProps<{
  /** Its text; or, in its place, what is put in it (the default slot). */
  text?: string;
  /** What it is about, for the button's name ("About Relays"). */
  about?: string;
}>();

const id = useId();
const pinned = ref(false);
const pos = ref<{ left: number; top: number } | null>(null);
const button = useTemplateRef<HTMLButtonElement>('button');
const pop = useTemplateRef<HTMLElement>('pop');

/** Place it under the (?), within the window; above, if there is no room under. */
async function place() {
  pos.value = { left: -9999, top: -9999 };
  await nextTick();
  const b = button.value?.getBoundingClientRect();
  const p = pop.value?.getBoundingClientRect();
  if (!b || !p) return;
  const gap = 6;
  const left = Math.max(8, Math.min(b.left + b.width / 2 - p.width / 2, window.innerWidth - p.width - 8));
  const below = b.bottom + gap;
  const top = below + p.height > window.innerHeight - 8 ? Math.max(8, b.top - gap - p.height) : below;
  pos.value = { left, top };
}

function show() {
  if (!pos.value) void place();
  window.addEventListener('scroll', hide, true);
  window.addEventListener('resize', hide);
  document.addEventListener('mousedown', outside, true);
  document.addEventListener('keydown', key, true);
}
function hide() {
  pinned.value = false;
  pos.value = null;
  window.removeEventListener('scroll', hide, true);
  window.removeEventListener('resize', hide);
  document.removeEventListener('mousedown', outside, true);
  document.removeEventListener('keydown', key, true);
}
function outside(e: MouseEvent) {
  if (!button.value?.contains(e.target as Node) && !pop.value?.contains(e.target as Node)) hide();
}
function enter() {
  show();
}
function leave() {
  if (!pinned.value) hide();
}
function click() {
  if (pinned.value) return hide();
  pinned.value = true;
  show();
}
/** Escape closes it, and only it: Settings stays open (a clicked button keeps no focus in WebKit, so it is heard everywhere). */
function key(e: KeyboardEvent) {
  if (e.key !== 'Escape') return;
  e.preventDefault();
  hide();
}
onBeforeUnmount(hide);
</script>

<template>
  <span class="help-tip">
    <button
      ref="button"
      type="button"
      class="help-tip-button"
      :aria-label="about ? S.common.aboutThis(about) : S.common.moreAbout"
      :aria-describedby="id"
      :aria-expanded="!!pos"
      data-testid="help-tip"
      @mouseenter="enter"
      @mouseleave="leave"
      @focus="enter"
      @blur="leave"
      @click.prevent="click"
    >?</button>
    <span
      :id="id"
      ref="pop"
      v-show="pos"
      role="tooltip"
      class="help-tip-pop"
      :style="pos ? { left: `${pos.left}px`, top: `${pos.top}px` } : undefined"
      data-testid="help-tip-text"
    ><slot>{{ text }}</slot></span>
  </span>
</template>
