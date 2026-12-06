<script setup lang="ts">
// What it does on the page: clears the device's notifications (platform.notify 1.1), and nothing with haptics.
import type { PageContext } from '@kuraa-writer/feature-kit/client';

const props = defineProps<{ ctx: PageContext }>();

async function clear() {
  await props.ctx.platform('notify')?.clear?.();
}
</script>

<template>
  <button type="button" @click="clear">Clear</button>
</template>
