<script setup lang="ts">
// A component's theme editor (0212), drawn in Settings › You in the theme chooser's place. It is given the themes'
// context: the theme to start from and the fonts it brings, the page shown in a theme as it is made, and a theme kept
// as one of the person's own with its fonts (checked again here, as any theme is) and chosen. Left, or Settings
// closed, the page shows the theme chosen.
import { onMounted, onUnmounted, useTemplateRef } from 'vue';
import type { ThemeEditorContext, ThemeEditorPanel } from '@kuraa/feature-kit/client';
import type { Theme } from '@kuraa/feature-kit/theme';
import { fontsOf, previewTheme, saveOwnTheme, type EditStart } from './theme.js';

const props = defineProps<{ editor: { id: string; panel: ThemeEditorPanel }; start: EditStart }>();
const emit = defineEmits<{ done: [] }>();

const el = useTemplateRef<HTMLElement>('el');
let dispose: (() => void) | null = null;
/** The person's own theme being edited: the one it started from, or once kept, the one kept (so it is not kept twice). */
let own = props.start.own;
/** A theme as plain data, whatever it came as (the chooser's is reactive, which structuredClone refuses). */
const copy = (theme: Theme): Theme => JSON.parse(JSON.stringify(theme)) as Theme;

onMounted(() => {
  const source = props.start.source ? { ...props.start.source, theme: copy(props.start.source.theme) } : null;
  const ctx: ThemeEditorContext = {
    start: { theme: copy(props.start.theme), own: props.start.own, fonts: () => (source ? fontsOf(source) : Promise.resolve([])) },
    preview: (theme, scheme, fonts) => previewTheme(theme, scheme, fonts),
    save: async (theme, fonts = []) => {
      const r = await saveOwnTheme(copy(theme), own, fonts);
      if ('problem' in r) return r;
      own = r.id;
      return { id: r.id };
    },
    done: () => emit('done'),
  };
  try {
    dispose = props.editor.panel.mount(el.value!, ctx);
  } catch (e) {
    console.error(`[kuraa] the theme editor of ${props.editor.id} could not be drawn`, e);
  }
});

onUnmounted(() => {
  try {
    dispose?.();
  } finally {
    previewTheme(null);
  }
});
</script>

<template>
  <div ref="el" class="theme-editor-mount" :data-testid="`theme-editor-${editor.id}`" />
</template>
