<script setup lang="ts">
// A component's theme editor (0212), drawn in Settings › You in the theme chooser's place. It is given the themes'
// context: the theme to start from and the fonts it brings, the page shown in a theme as it is made, and a theme kept
// as one of the person's own with its fonts (checked again here, as any theme is) and chosen. Left, or Settings
// closed, the page shows the theme chosen. The editor saves as the theme changes (0405), as it is left too: a save
// may come as it is disposed, and is kept still. A theme it made, forgotten when it is back where it started (0409).
// Under it, Remove this theme…, once it is one of the person's own: asked first (0560), then removed, the editor left,
// nothing saved after, and You shown again.
// The theme it is based on (0565): every theme the chooser lists offered as one (but the theme being edited), Kuraa's
// own first; the one chosen kept beside the theme as it is saved, never in it.
import { onMounted, onUnmounted, ref, useTemplateRef } from 'vue';
import type { ThemeEditorBase, ThemeEditorContext, ThemeEditorPanel } from '@kuraa-writer/page-kit';
import type { Theme, ThemeBase } from '@kuraa-writer/theme-kit';
import { askConfirm } from './ask.js';
import { S } from './strings.js';
import { baseKey, baseOf, chooseTheme, chosenTheme, fontsOf, ownThemes, pageScheme, previewTheme, removeOwnTheme, saveOwnTheme, type EditStart, type ThemeChoice } from './theme.js';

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

/** The themes it may be based on, by key: those the chooser lists, but the one being edited (0565). */
const choices = (): ThemeChoice[] => props.start.bases.filter((c) => !(c.from === 'own' && c.id === own.value));
const GROUPS: Record<ThemeChoice['from'], string | undefined> = { kuraa: undefined, host: S.theme.hostGroup, own: S.theme.yoursGroup };
const bases = (): ThemeEditorBase[] => [{ key: '', label: S.theme.own }, ...choices().map((c) => ({ key: baseKey(c), label: c.theme.label, ...(GROUPS[c.from] ? { group: GROUPS[c.from] } : {}) }))];
/** The base kept with it: as it started, until the editor says another (a base gone, kept as it was until then). */
let base: ThemeBase | null = props.start.base;
function baseFor(key: string | undefined): ThemeBase | null {
  if (key === undefined || key === baseKey(base)) return base;
  return baseOf(choices().find((c) => baseKey(c) === key) ?? null);
}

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
    start: { theme: copy(props.start.theme), own: props.start.own, fonts, scheme: pageScheme(), ...(base ? { base: { key: baseKey(base), label: base.label } } : {}) },
    bases: bases(),
    base: (key) => {
      if (key === '') return Promise.resolve({ theme: { label: S.theme.own }, fonts: () => Promise.resolve([]) });
      const c = choices().find((x) => baseKey(x) === key);
      return Promise.resolve(c ? { theme: copy(c.theme), fonts: () => fontsOf(c) } : null);
    },
    preview: (theme, scheme, fonts) => previewTheme(theme, scheme, fonts),
    save: async (theme, fonts = [], key) => {
      if (removed) return { problem: S.theme.removed };
      const kept = baseFor(key);
      // Kept whatever its colours (0559): those that cannot be read held back as its draft, the theme in use without them.
      const r = await saveOwnTheme(copy(theme), own.value, fonts, sameFonts(fonts, keptFonts), true, kept);
      if ('problem' in r) return r;
      if (removed) {
        removeOwnTheme(r.id);
        return { problem: S.theme.removed };
      }
      own.value = r.id;
      keptFonts = fonts;
      base = kept;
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

/**
 * Remove this theme…: asked first, as it cannot be undone (0560); then the editor let go (a save as it goes is not
 * kept), the theme removed, and You again.
 */
async function remove(): Promise<void> {
  const id = own.value;
  if (!id) return;
  const label = ownThemes().find((t) => t.id === id)?.theme.label ?? props.start.theme.label;
  if (!(await askConfirm(S.theme.removeAsk(label), S.theme.removeOk, true))) return;
  // Gone meanwhile (removed elsewhere), or the editor already let go: nothing more to do here.
  if (own.value !== id || removed) return;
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
    <button type="button" class="danger" data-testid="theme-remove" @click="void remove()">{{ S.theme.remove }}</button>
  </div>
</template>

<style scoped>
/* Under the editor's cards and its own buttons, apart from them. */
.theme-remove-row { margin-top: var(--sp-16); }
</style>
