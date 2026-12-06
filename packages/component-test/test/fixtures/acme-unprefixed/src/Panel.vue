<script setup lang="ts">
// What it draws: a class of its own beside classes anyone might draw, one of them made as it runs.
defineProps<{ kind: string }>();
</script>

<template>
  <div class="panel acme-unprefixed-body">
    <span :class="`row-${kind}`">A row</span>
    <span :class="`acme-unprefixed-${kind}`">Its own</span>
  </div>
</template>
