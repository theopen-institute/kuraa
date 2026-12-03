<script setup lang="ts">
// The tools for drawing on a device's pages in the Devices view (0252, step 3): reading
// (nothing in hand), a pen, the eraser; the pen's kind, colour and width (the
// tablet's own, a few of them); Undo; and whether what was done is being written.
import type { InkTool } from './PageInk.vue';
import { S } from './strings.js';

defineProps<{
  tool: InkTool;
  /** A PDF's text may be highlighted (step 4). */
  highlights?: boolean;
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
}>();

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
</script>

<template>
  <div class="ink-bar" data-testid="ink-bar">
    <span class="ink-modes" role="group" :aria-label="S.ink.tools">
      <button type="button" :aria-pressed="tool.mode === 'look'" data-testid="ink-look" @click="emit('set', { mode: 'look' })">{{ S.ink.look }}</button>
      <button type="button" :aria-pressed="tool.mode === 'pen'" data-testid="ink-pen" @click="emit('set', { mode: 'pen' })">{{ S.ink.pen }}</button>
      <button v-if="highlights" type="button" :aria-pressed="tool.mode === 'highlighter'" :title="S.ink.highlighterTitle" data-testid="ink-highlighter" @click="emit('set', { mode: 'highlighter' })">{{ S.ink.highlighter }}</button>
      <button type="button" :aria-pressed="tool.mode === 'eraser'" data-testid="ink-eraser" @click="emit('set', { mode: 'eraser' })">{{ S.ink.eraser }}</button>
    </span>
    <span v-if="tool.mode === 'highlighter'" class="ink-colours" role="group" :aria-label="S.ink.colour">
      <button
        v-for="c in MARKERS"
        :key="c.css"
        type="button"
        class="ink-colour"
        :style="{ '--ink': c.css }"
        :aria-pressed="tool.marker === c.css"
        :aria-label="c.label"
        :title="c.label"
        :data-testid="`ink-marker:${c.css}`"
        @click="emit('set', { marker: c.css })"
      />
    </span>
    <template v-if="tool.mode === 'pen'">
      <select :value="tool.pen" :aria-label="S.ink.penKind" data-testid="ink-pen-kind" @change="emit('set', { pen: ($event.target as HTMLSelectElement).value })">
        <option v-for="p in PENS" :key="p.id" :value="p.id">{{ p.label }}</option>
      </select>
      <span class="ink-colours" role="group" :aria-label="S.ink.colour">
        <button
          v-for="c in COLOURS"
          :key="c.css"
          type="button"
          class="ink-colour"
          :style="{ '--ink': c.css }"
          :aria-pressed="tool.colour === c.css"
          :aria-label="c.label"
          :title="c.label"
          :data-testid="`ink-colour:${c.css}`"
          @click="emit('set', { colour: c.css })"
        />
      </span>
      <span class="ink-widths" role="group" :aria-label="S.ink.width">
        <button v-for="w in WIDTHS" :key="w.w" type="button" :aria-pressed="tool.width === w.w" :title="w.label" :aria-label="w.label" @click="emit('set', { width: w.w })">
          <span class="ink-width" :style="{ height: `${Math.max(1, w.w / 2)}px` }" />
        </button>
      </span>
    </template>
    <button type="button" :disabled="!undoable" :title="S.ink.undoTitle" data-testid="ink-undo" @click="emit('undo')">{{ S.ink.undo }}</button>
    <span class="ink-said muted" data-testid="ink-state" aria-live="polite">{{ failed ? '' : writing ? S.ink.writing(label) : '' }}</span>
    <span v-if="failed" class="ink-failed" role="alert" data-testid="ink-failed">{{ S.ink.failed(failed) }}</span>
    <!-- The caller's, at the bar's end (a PDF's link to a library, 0251). -->
    <slot />
  </div>
</template>

<style>
.ink-bar { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-8); padding: var(--sp-6) var(--sp-12); border-bottom: 1px solid var(--border); background: var(--bg); font-size: var(--fs-12); }
.ink-bar button, .ink-bar select { font-size: var(--fs-12); }
.ink-modes, .ink-colours, .ink-widths { display: inline-flex; gap: var(--sp-2); }
.ink-bar button[aria-pressed='true'] { background: var(--accent-soft, var(--hover)); border-color: var(--accent); }
.ink-colour { width: 20px; height: 20px; padding: 0; border-radius: 50%; background: var(--ink); border: 2px solid var(--bg); box-shadow: 0 0 0 1px var(--border); }
/* Pressed, it keeps its own colour (the bar's pressed background is for its words' buttons), ringed. */
.ink-bar .ink-colour[aria-pressed='true'] { background: var(--ink); box-shadow: 0 0 0 2px var(--accent); }
.ink-widths button { width: 28px; display: inline-flex; align-items: center; justify-content: center; }
.ink-width { display: block; width: 14px; background: currentColor; border-radius: var(--r-2); }
.ink-said { min-width: 0; }
.ink-failed { color: var(--warn, #b45309); }
</style>
