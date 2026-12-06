<script setup lang="ts">
// A component's theme editor (0212), drawn in Settings › You in the theme chooser's place. It is given the themes'
// context: the theme to start from and the fonts it brings, the page shown in a theme as it is made, and a theme kept
// as one of the person's own with its fonts (checked again here, as any theme is) and chosen. Left, or Settings
// closed, the page shows the theme chosen. The editor saves as the theme changes (0405), as it is left too: a save
// may come as it is disposed, and is kept still. A theme it made, forgotten when it is back where it started (0409).
import { onMounted, onUnmounted, useTemplateRef } from 'vue';
import type { ThemeEditorContext, ThemeEditorPanel } from '@kuraa-writer/feature-kit/client';
import type { Theme } from '@kuraa-writer/feature-kit/theme';
import { chooseTheme, chosenTheme, fontsOf, previewTheme, removeOwnTheme, saveOwnTheme, type EditStart } from './theme.js';

const props = defineProps<{ editor: { id: string; panel: ThemeEditorPanel }; start: EditStart }>();
const emit = defineEmits<{ done: [] }>();

const el = useTemplateRef<HTMLElement>('el');
let dispose: (() => void) | null = null;
/** The person's own theme being edited: the one it started from, or once kept, the one kept (so it is not kept twice). */
let own = props.start.own;
/** The theme chosen as the editor opened: chosen again if a theme it made is forgotten (0409). */
const before = chosenTheme();
/** A theme as plain data, whatever it came as (the chooser's is reactive, which structuredClone refuses). */
const copy = (theme: Theme): Theme => JSON.parse(JSON.stringify(theme)) as Theme;
/** The fonts `own` has kept, as the editor was given them or last saved them: not written again while the same (0405). */
let keptFonts: ArrayBuffer[] | null = null;
const sameFonts = (a: readonly ArrayBuffer[], b: readonly ArrayBuffer[] | null) => !!b && a.length === b.length && a.every((x, n) => x === b[n]);

onMounted(() => {
  const source = props.start.source ? { ...props.start.source, theme: copy(props.start.source.theme) } : null;
  const fonts = async () => {
    if (!source) return [];
    const bytes = await fontsOf(source);
    // Its own theme's fonts, as kept: the same bytes, unless the editor changes them.
    if (own && source.from === 'own' && source.id === own) keptFonts = bytes;
    return bytes;
  };
  const ctx: ThemeEditorContext = {
    start: { theme: copy(props.start.theme), own: props.start.own, fonts },
    preview: (theme, scheme, fonts) => previewTheme(theme, scheme, fonts),
    save: async (theme, fonts = []) => {
      const r = await saveOwnTheme(copy(theme), own, fonts, sameFonts(fonts, keptFonts));
      if ('problem' in r) return r;
      own = r.id;
      keptFonts = fonts;
      return { id: r.id };
    },
    forget: () => {
      // Only a theme made here: one it started from stays, whatever it is changed back to.
      if (props.start.own || !own) return Promise.resolve();
      removeOwnTheme(own);
      own = null;
      keptFonts = null;
      chooseTheme(before);
      return Promise.resolve();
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
