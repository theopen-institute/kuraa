<script setup lang="ts">
// The formatting bar (0315): on a touch screen, at the editor's foot (on the keyboard's top, 0314) while the text is
// edited, what the keys do on a computer a tap away: the format's buttons (`FormatEditor.bar`), undo and redo before
// them, and the keyboard put away after. A tap keeps the text's focus (the keyboard stays up): the bar takes none.
// What features offer with the selection (Comment, Code) first, by name, while there is one (0343): in the bar, not
// over the text, where the system's own bar for a selection (Copy, Look Up) is drawn too; where the text may not be
// changed, alone in it (0791).
// On a computer (0396), the same bar over the text, while the person has it shown: no keyboard to put away, the
// selection's actions in the text's right-click menu (0791), a list of the text's styles where the format gives one
// (`choices`: Normal text, Heading 1, …), and each button's keys in its tooltip, so the bar teaches them. While you
// type, faded where you keep it so (0525: `fades`), back once the pointer moves, text is selected or the text is left.
import { computed, nextTick, ref, watch } from 'vue';
import type { Command } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import type { FormatBarChoice, FormatBarItem } from '@kuraa-writer/prosemirror-kit';
import { ChevronDown, KeyboardOff, Redo2, Undo2 } from 'lucide';
import { S } from './strings.js';

const props = withDefaults(defineProps<{
  view: EditorView;
  items: FormatBarItem[];
  undo: Command;
  redo: Command;
  /** Goes up with every transaction: what is on, and what can be done, asked again. */
  tick: number;
  /** What features offer with the selection (0082), by name. */
  actions?: { label: string; run: () => void; testid?: string }[];
  /** At the editor's foot, a touch screen's (0315); or over the text, a computer's (0396). */
  place?: 'foot' | 'top';
  /** Keys as this system shows them (the editor's context's `keyLabel`). */
  keyLabel: (keys: string) => string;
  /** Over the text: faded while you type (0525), as you keep it in the editor's settings. */
  fades?: boolean;
  /** At the foot with only `actions` (0791: a document read only, on a touch screen): no buttons, no keyboard to put away. */
  actionsOnly?: boolean;
}>(), { place: 'foot', actions: () => [], fades: false, actionsOnly: false });

// The bar's own icons are Lucide's, as the format's are.
const UNDO = { icon: Undo2 };
const REDO = { icon: Redo2 };
const DONE = { icon: KeyboardOff };
const CHEVRON = { icon: ChevronDown };

interface Choice { id: string; label: string; can: boolean; on: boolean; run(): void }
interface Button {
  id: string;
  label: string;
  /** Its tooltip: its name, and its keys where it has some (on a computer). */
  title: string;
  glyph: FormatBarItem['glyph'];
  style?: FormatBarItem['style'];
  divided?: boolean;
  on: boolean;
  can: boolean;
  run(): void;
  /** Where the bar is over the text and the format gives them: a list to choose from, in its place. */
  choices?: Choice[];
}

const top = computed(() => props.place === 'top');
/** A name with its keys, on a computer: `Bold (⌘B)`. */
/** A button's tooltip: what it does, and its keys as they are now (none where you gave them away, 0526). */
const titled = (label: string, keys?: string) => {
  const shown = top.value && keys ? props.keyLabel(keys) : '';
  return shown ? `${label} (${shown})` : label;
};

const buttons = computed<Button[]>(() => {
  void props.tick;
  if (props.actionsOnly) return [];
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
  const isOn = (active: ((s: typeof state) => boolean) | undefined) => {
    try {
      return !!active?.(state);
    } catch {
      return false;
    }
  };
  const choice = (c: FormatBarChoice): Choice => ({ id: c.id, label: c.label, can: ask(c.run), on: isOn(c.active), run: press(c.run) });
  const own = (id: string, label: string, keys: string, glyph: FormatBarItem['glyph'], c: Command): Button => ({ id, label, title: titled(label, keys), glyph, on: false, can: ask(c), run: press(c) });
  return [
    own('undo', S.editor.bar.undo, 'Mod-z', UNDO, props.undo),
    own('redo', S.editor.bar.redo, 'Mod-Shift-z', REDO, props.redo),
    ...props.items.map((i, n) => ({
      id: i.id, label: i.label, title: titled(i.label, i.keys), glyph: i.glyph, style: i.style, divided: n === 0 || i.divided,
      on: isOn(i.active),
      can: ask(i.run),
      run: press(i.run),
      ...(top.value && i.choices?.length ? { choices: i.choices.map(choice) } : {}),
    })),
  ];
});

/**
 * A style chosen from a list: done, and the text has the focus again (the list took it). The list then shows what is
 * there, whether or not it changed (one that could not be made leaves the list as it was).
 */
function choose(b: Button, el: HTMLSelectElement) {
  b.choices?.find((c) => c.id === el.value)?.run();
  void nextTick(() => {
    el.value = buttons.value.find((x) => x.id === b.id)?.choices?.find((c) => c.on)?.id ?? '';
  });
}

/**
 * A list opened with the pointer and closed with nothing chosen kept the focus, and what was typed next chose a style by
 * its first letter (H a heading, N normal text): the text changing size at each key (0891). A list come to with the
 * pointer gives what is typed to the text, the cursor where it was; one come to with Tab is the keyboard's, as ever.
 */
let byPointer = false;
const listPointed = (yes: boolean) => (byPointer = yes);
function keyInList(e: KeyboardEvent) {
  if (!byPointer || e.metaKey || e.ctrlKey || e.altKey || e.isComposing || e.key.length !== 1) return;
  const v = props.view;
  if (v.isDestroyed) return;
  e.preventDefault();
  v.focus();
  const { from, to } = v.state.selection;
  if (!v.someProp('handleTextInput', (f) => f(v, from, to, e.key, () => v.state.tr.insertText(e.key, from, to)))) v.dispatch(v.state.tr.insertText(e.key, from, to).scrollIntoView());
}

/**
 * Faded while you type (0525): a key that writes or rubs out in the text fades the bar; the pointer moved (by some
 * distance: a page scrolled under a still pointer moves it by none), a selection made, or the text left, it is back.
 * Hovered or holding the focus it is shown whatever this says (styles.css). Keys with ⌘ or Ctrl are commands, not
 * typing, and leave it as it is.
 */
const typing = ref(false);
const faded = computed(() => top.value && props.fades && typing.value);
/**
 * Where the pointer was when typing began (its first move after): the bar back once it is moved from there. In the
 * window's coordinates, which a page scrolling under it leaves as they are; not the screen's, which not every browser
 * moves with the pointer (CI's WebKit on Linux kept the bar faded).
 */
let at: { x: number; y: number } | null = null;
function onKey(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.isComposing) return;
  if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Delete' || e.key === 'Enter' || e.key === 'Tab') {
    typing.value = true;
    at = null;
  }
}
function onMove(e: PointerEvent) {
  if (!typing.value) return;
  if (!at) {
    at = { x: e.clientX, y: e.clientY };
    return;
  }
  if (Math.abs(e.clientX - at.x) + Math.abs(e.clientY - at.y) > 3) typing.value = false;
}
const onLeave = () => (typing.value = false);
watch(
  () => [top.value && props.fades, props.view] as const,
  ([on, v], _, cleanup) => {
    typing.value = false;
    if (!on) return;
    const dom = v.dom as HTMLElement;
    dom.addEventListener('keydown', onKey);
    dom.addEventListener('focusout', onLeave);
    window.addEventListener('pointermove', onMove, { passive: true });
    cleanup(() => {
      dom.removeEventListener('keydown', onKey);
      dom.removeEventListener('focusout', onLeave);
      window.removeEventListener('pointermove', onMove);
    });
  },
  { immediate: true },
);
// A selection made (by keys too: ⇧→) shows it, for what is to be done with it.
watch(() => props.tick, () => {
  if (typing.value && !props.view.isDestroyed && !props.view.state.selection.empty) typing.value = false;
});

/** The keyboard put away: the text no longer edited (its cursor stays where it was). */
function done() {
  (props.view.dom as HTMLElement).blur();
}
</script>

<template>
  <div :class="['editor-format-bar', `editor-format-bar-${place}`, { 'editor-format-bar-faded': faded }]" role="toolbar" :aria-label="S.editor.bar.name" :data-testid="top ? 'format-bar-top' : 'format-bar'" @mousedown.prevent @pointerdown.prevent>
    <div class="editor-format-bar-items">
      <template v-if="!top && actions.length">
        <button
          v-for="a in actions"
          :key="a.label"
          type="button"
          tabindex="-1"
          class="editor-format-bar-button editor-format-bar-action"
          :data-testid="a.testid"
          @click="a.run()"
        >{{ a.label }}</button>
        <span v-if="buttons.length" class="editor-format-bar-divider" aria-hidden="true" />
      </template>
      <template v-for="b in buttons" :key="b.id">
        <span v-if="b.divided" class="editor-format-bar-divider" aria-hidden="true" />
        <!-- A list to choose from (0396): the text's style. It takes the focus to open, so the bar's own press is not prevented for it. -->
        <span v-if="b.choices" class="editor-format-bar-choice"><select
          class="editor-format-bar-choices"
          :aria-label="S.editor.bar.style"
          :title="S.editor.bar.style"
          :value="b.choices.find((c) => c.on)?.id ?? ''"
          :data-testid="`format-bar:${b.id}`"
          @mousedown.stop
          @pointerdown.stop="listPointed(true)"
          @blur="listPointed(false)"
          @keydown="keyInList"
          @change="choose(b, $event.target as HTMLSelectElement)"
        >
          <option v-if="!b.choices.some((c) => c.on)" value="" disabled>{{ S.editor.bar.noStyle }}</option>
          <option v-for="c in b.choices" :key="c.id" :value="c.id" :disabled="!c.can && !c.on">{{ c.label }}</option>
        </select><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><component :is="tag" v-for="([tag, attrs], i) in CHEVRON.icon" :key="i" v-bind="attrs" /></svg></span>
        <button
          v-else
          type="button"
          tabindex="-1"
          :class="['editor-format-bar-button', b.style && `editor-format-bar-${b.style}`, { 'editor-format-bar-on': b.on }]"
          :disabled="!b.can"
          :aria-pressed="b.on"
          :aria-label="b.label"
          :title="b.title"
          :data-testid="`format-bar:${b.id}`"
          @click="b.run()"
        ><svg v-if="typeof b.glyph !== 'string' && 'icon' in b.glyph" class="editor-format-bar-lucide" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><component :is="tag" v-for="([tag, attrs], i) in b.glyph.icon" :key="i" v-bind="attrs" /></svg
        ><svg v-else-if="typeof b.glyph !== 'string'" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path v-for="(d, i) in b.glyph.paths" :key="i" :d="d" /></svg
        ><template v-else>{{ b.glyph }}</template></button>
      </template>
    </div>
    <button v-if="!top && !actionsOnly" type="button" tabindex="-1" class="editor-format-bar-button editor-format-bar-done" :aria-label="S.editor.bar.done" :title="S.editor.bar.done" data-testid="format-bar:done" @click="done"><svg class="editor-format-bar-lucide" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><component :is="tag" v-for="([tag, attrs], i) in DONE.icon" :key="i" v-bind="attrs" /></svg></button>
  </div>
</template>
