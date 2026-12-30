<script setup lang="ts">
// The sign beside what waits for you (0514; the mark, 1114 §1), in the window's row or at its lower right: an update's
// arrow down, your recovery key's key (0949), a dot for one of the device's notifications.
defineProps<{ kind: 'update' | 'recovery' | 'notification' }>();
</script>

<template>
  <svg v-if="kind === 'notification'" class="waiting-dot" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><circle cx="8" cy="8" r="3.25" fill="currentColor" /></svg>
  <svg v-else-if="kind === 'recovery'" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><circle cx="5.25" cy="8" r="3" fill="none" stroke="currentColor" stroke-width="1.3" /><path d="M8.25 8h6M12.25 8v2.25M14.25 8v1.75" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" /></svg>
  <svg v-else viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" stroke-width="1.3" /><path d="M8 4.75v5M5.75 7.75 8 10l2.25-2.25" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" /></svg>
</template>
