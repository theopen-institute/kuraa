<script setup lang="ts">
// The modal dialogs' shell: a native <dialog> opened modally while it is mounted (useDialog: focus taken in and given
// back, Escape answered once), named by its title (`labelledby`) or in words (`label`). Escape and a press outside
// its box (`@mousedown.self`) are said, for the dialog to do what each means there.
//
// A mouse's back button in it goes back out of the page shown in it (a person's in Settings › Workspace, a theme in
// You, …), as its ‹ link does: the last of those links shown (`.subpanel-back`, or a button marked `data-back`). Its back
// and forward buttons never take the window behind it back or forward (0192, 0395): the page beneath stays as it is.
// On a touch screen, a finger drawn in from its left edge does the same (0992, dialogSwipe.ts).
import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue';
import { backLink, dialogSwipe } from './dialogSwipe.js';
import { useDialog } from './vue.js';

defineProps<{ labelledby?: string; label?: string }>();
const emit = defineEmits<{ escape: []; backdrop: [] }>();

const root = useTemplateRef<HTMLDialogElement>('root');
useDialog(root, () => emit('escape'));
let stopSwipe: (() => void) | null = null;
onMounted(() => {
  if (root.value) stopSwipe = dialogSwipe(root.value);
});
onBeforeUnmount(() => stopSwipe?.());

function onMouseBack(e: MouseEvent) {
  if (e.button !== 3 && e.button !== 4) return;
  e.preventDefault();
  if (e.button !== 3 || !root.value) return;
  backLink(root.value)?.click();
}
</script>

<template>
  <dialog ref="root" class="modal-backdrop" :aria-labelledby="labelledby" :aria-label="label" @mousedown.self="emit('backdrop')" @mouseup="onMouseBack">
    <slot />
  </dialog>
</template>
