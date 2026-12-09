<script setup lang="ts">
// A component's theme editor (0212), drawn in Settings › You in the theme chooser's place. It is given the themes'
// context: the theme to start from and the fonts it brings, the page shown in a theme as it is made, and a theme kept
// as one of the person's own with its fonts (checked again here, as any theme is) and chosen. Left, or Settings
// closed, the page shows the theme chosen. The editor saves as the theme changes (0405), as it is left too: a save
// may come as it is disposed, and is kept still. A theme it made, forgotten when it is back where it started (0409).
// Under it, Remove this theme, once it is one of the person's own: removed, the editor left, nothing saved after.
import { onMounted, onUnmounted, ref, useTemplateRef } from 'vue';
import type { ThemeEditorContext, ThemeEditorPanel } from '@kuraa-writer/page-kit';
import type { Theme } from '@kuraa-writer/theme-kit';
import { S } from './strings.js';
import { chooseTheme, chosenTheme, fontsOf, previewTheme, removeOwnTheme, saveOwnTheme, type EditStart } from './theme.js';

const props = defineProps<{ editor: { id: string; panel: ThemeEditorPanel }; start: EditStart }>();
const emit = defineEmits<{
  done: [];
  /** Changes the editor cannot keep, and why; null once none (0557): Settings' Done says so rather than leaving. */
  unsaved: [why: string | null];
}>();

const el = useTemplateRef<HTMLElement>('el');
let dispose: (() => void) | null = null;
/** The person's own theme being edited: the one it started from, or once kept, the one kept (so it is not kept twice). */
const own = ref(props.start.own);
/** Removed (Remove this theme): what the editor saves after, as it is disposed, is not kept. */
let removed = false;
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
    if (own.value && source.from === 'own' && source.id === own.value) keptFonts = bytes;
    return bytes;
  };
  const ctx: ThemeEditorContext = {
    start: { theme: copy(props.start.theme), own: props.start.own, fonts },
    preview: (theme, scheme, fonts) => previewTheme(theme, scheme, fonts),
    save: async (theme, fonts = []) => {
      if (removed) return { problem: S.theme.removed };
      // Kept whatever its colours (0559): those that cannot be read held back as its draft, the theme in use without them.
      const r = await saveOwnTheme(copy(theme), own.value, fonts, sameFonts(fonts, keptFonts), true);
      if ('problem' in r) return r;
      if (removed) {
        removeOwnTheme(r.id);
        return { problem: S.theme.removed };
      }
      own.value = r.id;
      keptFonts = fonts;
      return r.held ? { id: r.id, held: r.held } : { id: r.id };
    },
    forget: () => {
      // Only a theme made here: one it started from stays, whatever it is changed back to.
      if (props.start.own || !own.value) return Promise.resolve();
      removeOwnTheme(own.value);
      own.value = null;
      keptFonts = null;
      chooseTheme(before);
      return Promise.resolve();
    },
    unsaved: (why) => emit('unsaved', why),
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

/** Remove this theme: the editor let go first (a save as it goes is not kept), then the theme, and the chooser again. */
function remove(): void {
  const id = own.value;
  if (!id) return;
  removed = true;
  try {
    dispose?.();
  } finally {
    dispose = null;
    removeOwnTheme(id);
    own.value = null;
    emit('done');
  }
}
</script>

<template>
  <div ref="el" class="theme-panel-mount" :data-testid="`theme-editor-${editor.id}`" />
  <div v-if="own" class="menu-actions theme-remove-row">
    <button type="button" class="danger" data-testid="theme-remove" @click="remove">{{ S.theme.remove }}</button>
  </div>
</template>

<style scoped>
.theme-remove-row { margin-top: var(--sp-8); padding-top: var(--sp-12); border-top: 1px solid var(--border); }
</style>
