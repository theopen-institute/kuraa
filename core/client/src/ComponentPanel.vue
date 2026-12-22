<script setup lang="ts">
// A component's settings panel (`shell.settings`, 0417), on its page or in a topic's card (1009): whatever heads it, the
// place it is drawn for where it may be set otherwise in some (0669), and the panel, drawn by the component.
import { computed, ref } from 'vue';
import FeatureMount from '@kuraa-writer/feature-ui/FeatureMount.vue';
import type { PagePanel } from './settingsPanels.js';
import PlaceMenu from './PlaceMenu.vue';

const props = defineProps<{ panel: PagePanel; /** Its component, for people. */ title: string }>();
/** The place chosen: your default until another is, and again for one no longer offered. */
const chosen = ref<string | null>(null);
const at = computed(() => props.panel.places?.find((p) => p.key === chosen.value) ?? props.panel.places?.[0] ?? null);
</script>

<template>
  <div class="component-page-panel" :data-testid="panel.testid">
    <slot />
    <PlaceMenu v-if="panel.places && at" :of="panel.feature" :title="title" :places="panel.places" :at="at" @choose="(key) => (chosen = key)" />
    <FeatureMount :mount="at?.mount ?? panel.mount" />
  </div>
</template>
