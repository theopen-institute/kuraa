<script setup lang="ts">
// News in passing (an outside edit merged, a conflict, a version saved): a note in the corner, on reka-ui's toast
// (0351), which says it to a screen reader, pauses while the pointer or focus is on it or the window is away, is
// swiped away on a touch screen, and is reached with F6 (not reka-ui's F8, which is Next conflict's: 0156). Information fades; warnings, and notes with something to do,
// stay until dismissed.
import { ToastAction, ToastClose, ToastDescription, ToastProvider, ToastRoot, ToastViewport } from 'reka-ui';
import { computed, shallowRef } from 'vue';
import type { Notice } from './types.js';
import { S } from './strings.js';

const props = defineProps<{ notice: Notice | null }>();
const emit = defineEmits<{ dismiss: [notice: Notice] }>();

/** How long information is shown, the pointer, focus and window allowing. */
const FADES_MS = 6000;

// The note that faded or was dismissed: that one, not its words, so the same words said again
// are shown again (0136: a second "Saved version", a second outside edit merged, were not).
const hidden = shallowRef<Notice | null>(null);
const stays = computed(() => props.notice?.kind === 'warn' || (!!props.notice?.actions?.length && !props.notice.fades));
/** How long a note that fades with something to do in it is shown (0397: Undo): long enough to reach it. */
const ACTS_FADES_MS = 10_000;
/** Each note a toast of its own, so a new one starts its time afresh. */
const ids = new WeakMap<Notice, number>();
let next = 0;
const idOf = (n: Notice) => ids.get(n) ?? (ids.set(n, ++next), next);

/** Faded, swiped or closed: told as a dismissal is, so a note this one was said over can be shown again. */
function closed(open: boolean) {
  const notice = props.notice;
  if (open || !notice) return;
  hidden.value = notice;
  emit('dismiss', notice);
}

/** reka-ui hears Escape anywhere in the window; a note is dismissed by it only from its corner (F6), so the Escape that
 * closes a menu or leaves composition mode doesn't take a warning away with it. */
function escaped(event: KeyboardEvent) {
  if (!(event.target instanceof Element && event.target.closest('.notice-viewport'))) event.preventDefault();
}
</script>

<template>
  <ToastProvider :label="S.common.notification" :duration="FADES_MS" swipe-direction="right">
    <ToastRoot
      v-if="notice"
      :key="idOf(notice)"
      :open="hidden !== notice"
      :duration="stays ? Infinity : notice.actions?.length ? ACTS_FADES_MS : FADES_MS"
      :type="notice.kind === 'warn' ? 'foreground' : 'background'"
      :class="['notice-toast', notice.kind]"
      data-testid="notice"
      @update:open="closed"
      @escape-key-down="escaped"
    >
      <ToastDescription class="notice-text">{{ notice.text }}<span v-if="notice.detail" class="notice-detail muted" data-testid="notice-detail">{{ notice.detail }}</span></ToastDescription>
      <ToastClose class="notice-dismiss" :aria-label="S.common.dismiss">×</ToastClose>
      <!-- On a line of their own, below the words: the last (the one to do) at the right. -->
      <span v-if="notice.actions?.length" class="notice-actions">
        <ToastAction v-for="a in notice.actions" :key="a.label" :alt-text="a.label" as-child>
          <button type="button" :data-testid="a.testid" @click="a.run()">{{ a.label }}</button>
        </ToastAction>
      </span>
    </ToastRoot>
    <ToastViewport class="notice-viewport" :hotkey="['F6']" :label="S.common.notifications" />
  </ToastProvider>
</template>
