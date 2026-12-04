<script setup lang="ts">
// The formatting bar (0315): on a touch screen, at the editor's foot (on the keyboard's top, 0314) while the text is
// edited, what the keys do on a computer a tap away: the format's buttons (`FormatEditor.bar`), undo and redo before
// them, and the keyboard put away after. A tap keeps the text's focus (the keyboard stays up): the bar takes none.
// What features offer with the selection (Comment, Code) first, by name, while there is one (0343): in the bar, not
// over the text, where the system's own bar for a selection (Copy, Look Up) is drawn too.
import { computed } from 'vue';
import type { Command } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import type { FormatBarItem } from '@kuraa/editor-kit';
import { S } from './strings.js';

const props = defineProps<{
  view: EditorView;
  items: FormatBarItem[];
  undo: Command;
  redo: Command;
  /** Goes up with every transaction: what is on, and what can be done, asked again. */
  tick: number;
  /** What features offer with the selection (0082), by name. */
  actions?: { label: string; run: () => void; testid?: string }[];
}>();

const UNDO = { paths: ['M5.5 3.5 2.5 6.5l3 3', 'M2.5 6.5h7a4 4 0 0 1 0 8h-2'] };
const REDO = { paths: ['M10.5 3.5l3 3-3 3', 'M13.5 6.5h-7a4 4 0 0 0 0 8h2'] };
const DONE = { paths: ['M2.5 3.5h11v6h-11z', 'M4.5 5.5h.01M6.5 5.5h.01M8.5 5.5h.01M10.5 5.5h.01M11.5 7.5h-7', 'M6 12l2 2 2-2'] };

interface Button { id: string; label: string; glyph: FormatBarItem['glyph']; style?: FormatBarItem['style']; divided?: boolean; on: boolean; can: boolean; run(): void }

const buttons = computed<Button[]>(() => {
  void props.tick;
  const v = props.view;
  const state = v.state;
  const press = (c: Command) => () => {
    if (v.isDestroyed) return;
    c(v.state, v.dispatch, v);
    if (!v.hasFocus()) v.focus();
  };
  const ask = (c: Command) => {
    try {
      return c(state, undefined, v);
    } catch {
      return false;
    }
  };
  const own = (id: string, label: string, glyph: FormatBarItem['glyph'], c: Command): Button => ({ id, label, glyph, on: false, can: ask(c), run: press(c) });
  return [
    own('undo', S.editor.bar.undo, UNDO, props.undo),
    own('redo', S.editor.bar.redo, REDO, props.redo),
    ...props.items.map((i, n) => ({
      id: i.id, label: i.label, glyph: i.glyph, style: i.style, divided: n === 0 || i.divided,
      on: (() => {
        try {
          return !!i.active?.(state);
        } catch {
          return false;
        }
      })(),
      can: ask(i.run),
      run: press(i.run),
    })),
  ];
});

/** The keyboard put away: the text no longer edited (its cursor stays where it was). */
function done() {
  (props.view.dom as HTMLElement).blur();
}
</script>

<template>
  <div class="format-bar" role="toolbar" :aria-label="S.editor.bar.name" data-testid="format-bar" @mousedown.prevent @pointerdown.prevent>
    <div class="format-bar-items">
      <template v-if="actions?.length">
        <button
          v-for="a in actions"
          :key="a.label"
          type="button"
          tabindex="-1"
          class="format-bar-button format-bar-action"
          :data-testid="a.testid"
          @click="a.run()"
        >{{ a.label }}</button>
        <span class="format-bar-divider" aria-hidden="true" />
      </template>
      <template v-for="b in buttons" :key="b.id">
        <span v-if="b.divided" class="format-bar-divider" aria-hidden="true" />
        <button
          type="button"
          tabindex="-1"
          :class="['format-bar-button', b.style && `format-bar-${b.style}`, { on: b.on }]"
          :disabled="!b.can"
          :aria-pressed="b.on"
          :aria-label="b.label"
          :title="b.label"
          :data-testid="`format-bar:${b.id}`"
          @click="b.run()"
        ><svg v-if="typeof b.glyph !== 'string'" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path v-for="(d, i) in b.glyph.paths" :key="i" :d="d" /></svg><template v-else>{{ b.glyph }}</template></button>
      </template>
    </div>
    <button type="button" tabindex="-1" class="format-bar-button format-bar-done" :aria-label="S.editor.bar.done" :title="S.editor.bar.done" data-testid="format-bar:done" @click="done"><svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path v-for="(d, i) in DONE.paths" :key="i" :d="d" /></svg></button>
  </div>
</template>
