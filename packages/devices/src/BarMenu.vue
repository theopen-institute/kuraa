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
  }, { label: props.label, testid: 'bar-menu-pop', className: 'devices-bar-menu-pop', role: 'menu', owner: () => button.value });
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
  <span class="devices-bar-menu">
    <button ref="button" type="button" class="devices-bar-menu-button" :aria-expanded="open" aria-haspopup="menu" :aria-label="label" :title="label" data-testid="bar-menu-button" @click="press">
      <slot name="button" />
      <svg v-if="!bare" class="devices-bar-menu-caret" viewBox="0 0 8 8" width="8" height="8" aria-hidden="true"><path d="M1.5 3l2.5 2.5L6.5 3" fill="none" stroke="currentColor" stroke-width="1.2" /></svg>
    </button>
    <Teleport v-if="target" :to="target"><slot :close="close" /></Teleport>
  </span>
</template>
