<script setup lang="ts">
// The modal dialogs' shell: a native <dialog> opened modally while it is mounted (useDialog: focus taken in and given
// back, Escape answered once), named by its title (`labelledby`) or in words (`label`). Escape and a press outside
// its box (`@mousedown.self`) are said, for the dialog to do what each means there.
import { useTemplateRef } from 'vue';
import { useDialog } from './vue.js';

defineProps<{ labelledby?: string; label?: string }>();
const emit = defineEmits<{ escape: []; backdrop: [] }>();

const root = useTemplateRef<HTMLDialogElement>('root');
useDialog(root, () => emit('escape'));
</script>

<template>
  <dialog ref="root" class="modal-backdrop" :aria-labelledby="labelledby" :aria-label="label" @mousedown.self="emit('backdrop')">
    <slot />
  </dialog>
</template>
