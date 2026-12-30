<script setup lang="ts">
// A document's values after its title (0546, 1116), each as ./chips says it reads.
import type { Chip } from './chips.js';

defineProps<{ chips: readonly Chip[] }>();
</script>

<template>
  <span
    v-for="(c, n) in chips"
    :key="n"
    :class="['sets-card-chip', `sets-card-${c.kind}`, { 'sets-imputed': c.imputed }]"
    :data-key="c.key"
    :title="c.title"
  ><span v-if="c.kind === 'flag'" class="sets-card-mark" aria-hidden="true">✓</span><span v-if="c.name" class="sets-card-name">{{ c.name }}</span>{{ c.text }}</span>
</template>
