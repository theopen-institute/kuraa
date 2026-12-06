<script setup lang="ts">
// A button of the tools' bar that opens what is under it through the window's primitives (0417): a menu of `items` (a
// colour, a width), the System's where the device draws the page's menus; or, with none, a popover its slot draws (a
// PDF's link: how it stands, in words, and what may be done). The shell keeps it: closed by a choice in it (`close`,
// given to the slot), a press outside it, Escape, or the button pressed again, focus given back.
import { nextTick, onBeforeUnmount, ref, shallowRef, useTemplateRef } from 'vue';
import type { FeatureWindow, WindowMenuItem, WindowTransient } from '@kuraa-writer/feature-kit/client';

const props = defineProps<{
  /** What the button is called (its tooltip too). */
  label: string;
  /** The window, whose menu or popover it opens. */
  win: FeatureWindow;
  /** Its menu's items, made as it opens; none: a popover its slot draws. */
  items?: () => WindowMenuItem[];
  /** No caret beside what the button shows (an icon that says enough). */
  bare?: boolean;
}>();

const open = ref(false);
const button = useTemplateRef<HTMLButtonElement>('button');
/** The popover's element, while it is open: where the slot is drawn. */
const target = shallowRef<HTMLElement | null>(null);
let pop: WindowTransient | null = null;

async function press() {
  const at = button.value;
  if (!at) return;
  if (pop?.open()) return pop.close();
  open.value = true;
  if (props.items) {
    await props.win.menu(at, props.items());
    open.value = false;
    return;
  }
  const shown = props.win.popover(at, (el) => {
    target.value = el;
    return () => (target.value = null);
  }, { label: props.label, testid: 'bar-menu-pop', className: 'bar-menu-pop', role: 'menu', owner: () => button.value });
  pop = shown;
  void shown.closed.then(() => {
    if (pop !== shown) return;
    pop = null;
    open.value = false;
  });
  // Placed again once its slot is drawn in it, at the size it then has.
  await nextTick();
  shown.move();
}
const close = () => pop?.close();
onBeforeUnmount(() => pop?.close());
</script>

<template>
  <span class="bar-menu">
    <button ref="button" type="button" class="bar-menu-button" :aria-expanded="open" aria-haspopup="menu" :aria-label="label" :title="label" data-testid="bar-menu-button" @click="press">
      <slot name="button" />
      <svg v-if="!bare" class="bar-menu-caret" viewBox="0 0 8 8" width="8" height="8" aria-hidden="true"><path d="M1.5 3l2.5 2.5L6.5 3" fill="none" stroke="currentColor" stroke-width="1.2" /></svg>
    </button>
    <Teleport v-if="target" :to="target"><slot :close="close" /></Teleport>
  </span>
</template>

<style>
.bar-menu { position: relative; display: inline-flex; }
.bar-menu-button { display: inline-flex; align-items: center; gap: var(--sp-4); }
.bar-menu-caret { opacity: 0.6; flex: none; }
.bar-menu-pop { display: flex; flex-direction: column; align-items: stretch; gap: var(--sp-2); width: max-content; max-width: min(380px, 80vw); padding: var(--sp-6); border: 1px solid var(--border); border-radius: var(--r-4, 6px); background: var(--bg); box-shadow: 0 4px 16px rgb(0 0 0 / 0.25); font-size: var(--fs-12); }
.bar-menu-pop button[role^='menuitem'] { display: flex; align-items: center; gap: var(--sp-8); text-align: left; border: 0; background: none; padding: var(--sp-4) var(--sp-6); border-radius: var(--r-2); font-size: var(--fs-12); }
.bar-menu-pop button[role^='menuitem']:hover:not(:disabled) { background: var(--selected); }
.bar-menu-pop button[aria-checked='true'] { background: var(--accent-soft); }
</style>
