<script setup lang="ts">
// The tools for drawing on a device's pages in the Devices view (0252, step 3): reading
// (nothing in hand), a pen, the highlighter, the eraser, each an icon, and Undo; the pen's kind,
// colour and width (the tablet's own, a few of them), each a dropdown; and
// whether what was done is being written. On a notebook, the text tool (0389): its
// paragraph's style, the tablet's own, a dropdown (Undo is the text's own, ⌘Z).
import { computed } from 'vue';
import BarMenu from './BarMenu.vue';
import type { Style } from './notebookText.js';
import type { InkTool } from './PageInk.vue';
import { S } from './strings.js';

const props = defineProps<{
  tool: InkTool;
  /** A PDF's text may be highlighted (step 4). */
  highlights?: boolean;
  /** A notebook's text may be typed on (0389); and the style of the paragraph the caret is in, once it is in one. */
  typing?: boolean;
  paragraph?: Style | null;
  /** How many edits Undo can take back. */
  undoable: number;
  writing: boolean;
  failed: string | null;
  label: string;
}>();
const emit = defineEmits<{
  undo: [];
  /** What the person holds, changed. */
  set: [change: Partial<InkTool>];
  /** A style for the paragraph the caret is in (0389). */
  restyle: [style: Style];
}>();

/** What may be in hand, each drawn as an icon (16 units square). */
const MODES = computed(() => [
  { mode: 'look' as const, label: S.ink.look, title: S.ink.look, paths: ['M4 2.5v10l2.8-2.6 1.9 4.1 1.8-.8-1.9-4h3.9z'] },
  { mode: 'pen' as const, label: S.ink.pen, title: S.ink.pen, paths: ['M11.2 2.3l2.5 2.5-8 8-3.3.8.8-3.3z', 'M9.6 3.9l2.5 2.5'] },
  ...(props.highlights
    ? [{ mode: 'highlighter' as const, label: S.ink.highlighter, title: S.ink.highlighterTitle, paths: ['M10 2.2l3.8 3.8-5.3 5.3-3.8-3.8z', 'M4.7 7.5l-1.6 3.9 1.5 1.5 3.9-1.6', 'M2 14.3h12'] }]
    : []),
  { mode: 'eraser' as const, label: S.ink.eraser, title: S.ink.eraser, paths: ['M9.6 2.6l3.8 3.8-6.8 6.8H3.8l-1.8-1.8z', 'M6 6.2l3.8 3.8', 'M7.5 13.2h6.5'] },
  ...(props.typing ? [{ mode: 'text' as const, label: S.ink.text, title: S.ink.textTitle, paths: ['M3 3.5h10', 'M8 3.5v9.5', 'M6.2 13h3.6'] }] : []),
]);
/** A notebook's paragraph styles, as the tablet names them. */
const STYLES: { id: Style; label: string }[] = [
  { id: 'plain', label: S.ink.styles.plain }, { id: 'heading', label: S.ink.styles.heading }, { id: 'bold', label: S.ink.styles.bold },
  { id: 'bullet', label: S.ink.styles.bullet }, { id: 'bullet2', label: S.ink.styles.bullet2 }, { id: 'numbered', label: S.ink.styles.numbered },
  { id: 'check', label: S.ink.styles.check }, { id: 'checked', label: S.ink.styles.checked },
];
/** The pens offered: the tablet's most used. */
const PENS = [{ id: 'ballpoint', label: S.ink.ballpoint }, { id: 'fineliner', label: S.ink.fineliner }, { id: 'marker', label: S.ink.marker }];
/** Its colours, as it draws them. */
const COLOURS = [
  { css: '#000000', label: S.ink.black }, { css: '#7f7f7f', label: S.ink.grey },
  { css: '#2f6fd6', label: S.ink.blue }, { css: '#d63a2f', label: S.ink.red },
];
/** A highlighter's colours, as the tablet draws them. */
const MARKERS = [{ css: '#f2d300', label: S.ink.yellow }, { css: '#3faa4f', label: S.ink.green }, { css: '#e0408a', label: S.ink.pink }];
/** How wide, in the page's units (the tablet's ballpoint at its thinnest: 2). */
const WIDTHS = [{ w: 2, label: S.ink.thin }, { w: 4, label: S.ink.medium }, { w: 8, label: S.ink.thick }];
/** A colour's name, by its CSS. */
const nameOf = (list: { css: string; label: string }[], css: string) => list.find((c) => c.css === css)?.label ?? css;
/** A width's line, as drawn in the bar. */
const lineOf = (w: number) => ({ height: `${Math.max(1, w / 2)}px` });
</script>

<template>
  <div class="ink-bar" data-testid="ink-bar">
    <!-- What is in hand, as icons (their names on hovering, and to assistive technology). -->
    <span class="ink-modes" role="group" :aria-label="S.ink.tools">
      <button
        v-for="m in MODES"
        :key="m.mode"
        type="button"
        class="ink-mode"
        :aria-pressed="tool.mode === m.mode"
        :aria-label="m.label"
        :title="m.title"
        :data-testid="`ink-${m.mode}`"
        @click="emit('set', { mode: m.mode })"
      >
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path v-for="(d, i) in m.paths" :key="i" :d="d" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round" /></svg>
      </button>
    </span>
    <!-- The highlighter's colour, or the pen's kind, colour and width: each a dropdown. -->
    <BarMenu v-if="tool.mode === 'highlighter'" :label="`${S.ink.colour}: ${nameOf(MARKERS, tool.marker)}`" data-testid="ink-marker-menu">
      <template #button><span class="ink-colour" :style="{ '--ink': tool.marker }" data-testid="ink-marker-now" /></template>
      <template #default="{ close }">
        <button
          v-for="c in MARKERS"
          :key="c.css"
          type="button"
          role="menuitemradio"
          :aria-checked="tool.marker === c.css"
          :data-testid="`ink-marker:${c.css}`"
          @click="emit('set', { marker: c.css }); close()"
        ><span class="ink-colour" :style="{ '--ink': c.css }" />{{ c.label }}</button>
      </template>
    </BarMenu>
    <select
      v-if="tool.mode === 'text'"
      :value="paragraph ?? 'plain'"
      :disabled="!paragraph"
      :aria-label="S.ink.paragraph"
      :title="paragraph ? S.ink.paragraph : S.ink.paragraphFirst"
      data-testid="ink-paragraph"
      @change="emit('restyle', ($event.target as HTMLSelectElement).value as Style)"
    >
      <option v-for="st in STYLES" :key="st.id" :value="st.id">{{ st.label }}</option>
    </select>
    <template v-if="tool.mode === 'pen'">
      <select :value="tool.pen" :aria-label="S.ink.penKind" :title="S.ink.penKind" data-testid="ink-pen-kind" @change="emit('set', { pen: ($event.target as HTMLSelectElement).value })">
        <option v-for="p in PENS" :key="p.id" :value="p.id">{{ p.label }}</option>
      </select>
      <BarMenu :label="`${S.ink.colour}: ${nameOf(COLOURS, tool.colour)}`" data-testid="ink-colour-menu">
        <template #button><span class="ink-colour" :style="{ '--ink': tool.colour }" data-testid="ink-colour-now" /></template>
        <template #default="{ close }">
          <button
            v-for="c in COLOURS"
            :key="c.css"
            type="button"
            role="menuitemradio"
            :aria-checked="tool.colour === c.css"
            :data-testid="`ink-colour:${c.css}`"
            @click="emit('set', { colour: c.css }); close()"
          ><span class="ink-colour" :style="{ '--ink': c.css }" />{{ c.label }}</button>
        </template>
      </BarMenu>
      <BarMenu :label="`${S.ink.width}: ${WIDTHS.find((w) => w.w === tool.width)?.label ?? tool.width}`" data-testid="ink-width-menu">
        <template #button><span class="ink-width" :style="lineOf(tool.width)" /></template>
        <template #default="{ close }">
          <button
            v-for="w in WIDTHS"
            :key="w.w"
            type="button"
            role="menuitemradio"
            :aria-checked="tool.width === w.w"
            :data-testid="`ink-width:${w.w}`"
            @click="emit('set', { width: w.w }); close()"
          ><span class="ink-width" :style="lineOf(w.w)" />{{ w.label }}</button>
        </template>
      </BarMenu>
    </template>
    <button v-if="tool.mode !== 'text'" type="button" class="ink-mode" :disabled="!undoable" :aria-label="S.ink.undo" :title="S.ink.undoTitle" data-testid="ink-undo" @click="emit('undo')">
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M5.5 3.5L2.5 6.5l3 3M2.8 6.5h6.7a3.8 3.8 0 0 1 0 7.5H7" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round" /></svg>
    </button>
    <span class="ink-said muted" data-testid="ink-state" aria-live="polite">{{ failed ? '' : writing ? S.ink.writing(label) : '' }}</span>
    <span v-if="failed" class="ink-failed" role="alert" data-testid="ink-failed">{{ S.ink.failed(failed) }}</span>
    <!-- The caller's, at the bar's end (a PDF's link to a library, 0251). -->
    <slot />
  </div>
</template>

<style>
.ink-bar { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-8); padding: var(--sp-6) var(--sp-12); border-bottom: 1px solid var(--border); background: var(--bg); font-size: var(--fs-12); }
.ink-bar button, .ink-bar select { font-size: var(--fs-12); }
.ink-modes { display: inline-flex; gap: var(--sp-2); }
.ink-mode { display: inline-flex; align-items: center; justify-content: center; padding: var(--sp-4) var(--sp-6); }
.ink-bar button[aria-pressed='true'] { background: var(--accent-soft, var(--hover)); border-color: var(--accent); }
.ink-colour { display: inline-block; flex: none; width: 14px; height: 14px; border-radius: 50%; background: var(--ink); box-shadow: 0 0 0 1px var(--border); }
.ink-width { display: block; flex: none; width: 16px; background: currentColor; border-radius: var(--r-2); }
.ink-said { min-width: 0; }
.ink-failed { color: var(--warn, #b45309); }
</style>
