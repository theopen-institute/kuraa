<script setup lang="ts">
// The change to confirm with the passkey (0174, step 2), in words: Confirm with your passkey, or Cancel.
import { S } from './strings.js';
import ModalDialog from './ModalDialog.vue';

defineProps<{ what: string; busy: boolean; error: string | null }>();
const emit = defineEmits<{ confirm: []; cancel: [] }>();
</script>

<template>
  <ModalDialog labelledby="present-sign-title" @escape="emit('cancel')" @backdrop="emit('cancel')">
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
  </ModalDialog>
</template>
