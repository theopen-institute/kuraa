<script setup lang="ts">
// An element a component draws into (0082): a panel, a part of Settings, a band over or under a document's title
// (0375, 0414). Its `mount` is given it once it is on the page, and what it returns takes it down when this goes, or when
// what is mounted changes. The page's one copy (0423 step 5), the core's and the editor's. It draws no class of its own:
// whoever draws it gives it theirs (`class="…"`, on its element).
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue';

const props = defineProps<{ mount: (element: HTMLElement) => () => void; testid?: string }>();
const root = useTemplateRef<HTMLDivElement>('root');
let unmount: (() => void) | null = null;

function take() {
  try {
    unmount?.();
  } catch (e) {
    console.error('[kuraa] a feature did not take down what it drew', e);
  }
  unmount = null;
}
function put() {
  take();
  if (!root.value) return;
  root.value.replaceChildren();
  try {
    unmount = props.mount(root.value);
  } catch (e) {
    console.error('[kuraa] a feature could not draw', e);
  }
}
onMounted(put);
watch(() => props.mount, put);
onBeforeUnmount(take);
</script>

<template>
  <div ref="root" :data-testid="testid" />
</template>
