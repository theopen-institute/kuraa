<script setup lang="ts">
// What it draws: a panel of its own classes, its state in a class of its own too.
import { ref } from 'vue';

const open = ref(false);
</script>

<template>
  <div :class="['acme-styled-panel', { 'acme-styled-open': open }]">
    <button type="button" class="acme-styled-toggle" @click="open = !open">Toggle</button>
    <span class="sr-only">{{ open ? 'Open' : 'Closed' }}</span>
  </div>
</template>
