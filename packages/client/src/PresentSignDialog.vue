<script setup lang="ts">
// The change to confirm with the passkey (0174, step 2), in words: Confirm with your passkey, or Cancel.
import { useTemplateRef } from 'vue';
import { S } from './strings.js';
import { useDialog } from './vue.js';

defineProps<{ what: string; busy: boolean; error: string | null }>();
const emit = defineEmits<{ confirm: []; cancel: [] }>();

const root = useTemplateRef<HTMLDialogElement>('root');
useDialog(root, () => emit('cancel'));
</script>

<template>
  <dialog ref="root" class="modal-backdrop" aria-labelledby="present-sign-title" @mousedown.self="emit('cancel')">
    <form class="modal naming" data-testid="present-sign" @submit.prevent="emit('confirm')">
      <h2 id="present-sign-title">{{ S.present.title }}</h2>
      <p data-testid="present-sign-what">{{ what }}</p>
      <p class="naming-hint">{{ S.present.about }}</p>
      <p v-if="error" class="naming-error" role="alert">{{ error }}</p>
      <div class="modal-actions">
        <button type="button" @click="emit('cancel')">{{ S.common.cancel }}</button>
        <button type="submit" class="primary" :disabled="busy" data-testid="present-sign-confirm">{{ S.present.confirm }}</button>
      </div>
    </form>
  </dialog>
</template>
