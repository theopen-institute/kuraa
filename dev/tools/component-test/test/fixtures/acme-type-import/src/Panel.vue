<script setup lang="ts">
// A type from the host half's module, written inline: Vue's compiler drops an import whose every member is a type, so
// it reaches nothing.
import { type Mark } from './host.js';

defineProps<{ mark?: Mark }>();
</script>

<template>
  <div class="acme-type-import-panel" />
</template>
