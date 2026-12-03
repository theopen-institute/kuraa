<script setup lang="ts">
// A button of the tools' bar that opens a small menu under it (a colour, a width, a PDF's link): closed again by a
// choice in it (`close`, given to its slot), a press outside it, or Escape.
import { onBeforeUnmount, ref, useTemplateRef, watch } from 'vue';

defineProps<{
  /** What the button is called (its tooltip too). */
  label: string;
  /** Where the menu opens: from the button's left edge, or its right (at the bar's end). */
  align?: 'left' | 'right';
  /** No caret beside what the button shows (an icon that says enough). */
  bare?: boolean;
}>();

const open = ref(false);
const root = useTemplateRef<HTMLElement>('root');
const close = () => (open.value = false);

function away(e: Event) {
  if (e instanceof KeyboardEvent ? e.key === 'Escape' : !root.value?.contains(e.target as Node)) close();
}
watch(open, (o) => {
  for (const kind of ['pointerdown', 'keydown'] as const) {
    if (o) document.addEventListener(kind, away, true);
    else document.removeEventListener(kind, away, true);
  }
});
onBeforeUnmount(close);
</script>

<template>
  <span ref="root" class="bar-menu">
    <button type="button" class="bar-menu-button" :aria-expanded="open" aria-haspopup="menu" :aria-label="label" :title="label" data-testid="bar-menu-button" @click="open = !open">
      <slot name="button" />
      <svg v-if="!bare" class="bar-menu-caret" viewBox="0 0 8 8" width="8" height="8" aria-hidden="true"><path d="M1.5 3l2.5 2.5L6.5 3" fill="none" stroke="currentColor" stroke-width="1.2" /></svg>
    </button>
    <div v-if="open" class="bar-menu-pop" :class="align === 'right' ? 'bar-menu-right' : ''" role="menu" data-testid="bar-menu-pop">
      <slot :close="close" />
    </div>
  </span>
</template>

<style>
.bar-menu { position: relative; display: inline-flex; }
.bar-menu-button { display: inline-flex; align-items: center; gap: var(--sp-4); }
.bar-menu-caret { opacity: 0.6; flex: none; }
.bar-menu-pop { position: absolute; left: 0; top: calc(100% + var(--sp-4)); z-index: 5; display: flex; flex-direction: column; align-items: stretch; gap: var(--sp-2); width: max-content; max-width: min(380px, 80vw); padding: var(--sp-6); border: 1px solid var(--border); border-radius: var(--r-4, 6px); background: var(--bg); box-shadow: 0 4px 16px rgb(0 0 0 / 0.25); }
.bar-menu-right { left: auto; right: 0; }
.bar-menu-pop button[role^='menuitem'] { display: flex; align-items: center; gap: var(--sp-8); text-align: left; border: 0; background: none; padding: var(--sp-4) var(--sp-6); border-radius: var(--r-2); }
.bar-menu-pop button[role^='menuitem']:hover:not(:disabled) { background: var(--hover); }
.bar-menu-pop button[aria-checked='true'] { background: var(--accent-soft, var(--hover)); }
</style>
