<script setup lang="ts">
// Go to a file (⌘P, 0157): a field, and the files its letters match (match.ts), the best first, each by its title or
// name, with where it is; the letters matched marked. ↑ and ↓ choose one, Enter or a click opens it. After `>` (or
// opened by ⇧⌘P), the commands there are now, by name, with their keys (0192): Enter or a click does one. The dialog
// is the shell's frame (a surface in the dialog layer, 0417 §2): Escape or a click outside closes it.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { openIn, type Json, type NavigationFile, type OpenIn, type PageContext, type PaletteCommand, type SurfaceFrame } from '@kuraa-writer/feature-kit/client';
import DocIcon from '@kuraa-writer/feature-ui/DocIcon.vue';
import { find, findCommands, parts } from './match.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; surface: SurfaceFrame }>();

const query = ref('');
const files = shallowRef<NavigationFile[]>(props.ctx.files.list());
const chosen = ref(0);
const field = ref<HTMLInputElement | null>(null);
const list = ref<HTMLElement | null>(null);

const stopFiles = props.ctx.files.onChange(() => (files.value = props.ctx.files.list()));
/**
 * The cursor at the end of what is typed: a frame later, after the core's dialog has focused the field as it opens
 * (choosing all of what is in it).
 */
const toEnd = () => requestAnimationFrame(() => field.value?.setSelectionRange(query.value.length, query.value.length));
/** Opened for its commands (⇧⌘P: `{ commands: true }`): `>` typed, ready for a name. */
function takeAsked(arg: Json | undefined) {
  if (!arg || typeof arg !== 'object' || Array.isArray(arg) || arg.commands !== true) return false;
  query.value = '> ';
  commands.value = props.ctx.window.commandList();
  return true;
}
// Opened again while open: the field ready; what is in it chosen to type over, but for the commands (`>` kept, the
// cursor after it, so what is typed is a command's name).
const stopAsk = props.surface.onShown((arg) => {
  takeAsked(arg);
  field.value?.focus();
  if (query.value.startsWith('>')) toEnd();
  else field.value?.select();
});
onMounted(() => {
  takeAsked(props.surface.arg());
  field.value?.focus();
  if (query.value.startsWith('>')) toEnd();
});
onBeforeUnmount(() => {
  stopFiles();
  stopAsk();
});

/** After `>`: the commands there are (asked for as it is typed, so they are those of now). */
const commanding = computed(() => query.value.startsWith('>'));
const commands = shallowRef<PaletteCommand[]>([]);
watch(commanding, (on) => {
  if (on) commands.value = props.ctx.window.commandList();
}, { immediate: true });
const listed = computed(() => (commanding.value ? [] : find(files.value, query.value)));
const listedCommands = computed(() => (commanding.value ? findCommands(commands.value, query.value.slice(1)) : []));
const count = computed(() => (commanding.value ? listedCommands.value.length : listed.value.length));
watch([listed, listedCommands], () => (chosen.value = 0));
const iconOf = (path: string) => props.ctx.files.typeOf(path)?.icon?.(path);

/** A file opened (0192): in place of what is shown; with ⌘ (a click or Enter) in a tab of its own, with ⌥ beside. */
function open(path: string, how: OpenIn = 'here') {
  props.surface.close();
  props.ctx.files.open(path, undefined, { in: how });
}

/** A command done: the dialog closed first, so what it opens or asks for is not under it. */
function run(c: PaletteCommand) {
  props.surface.close();
  c.run();
}

function move(by: 1 | -1) {
  const n = count.value;
  if (!n) return;
  chosen.value = (chosen.value + by + n) % n;
  void nextTick(() => list.value?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }));
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') move(1);
  else if (e.key === 'ArrowUp') move(-1);
  else if (e.key === 'Enter') {
    if (commanding.value) {
      const c = listedCommands.value[chosen.value];
      if (c) run(c.command);
    } else {
      const f = listed.value[chosen.value];
      if (f) open(f.path, openIn(e));
    }
  } else return;
  e.preventDefault();
}
</script>

<template>
  <div class="quick-open" data-testid="quick-open">
    <input
      ref="field"
      v-model="query"
      type="text"
      role="combobox"
      aria-expanded="true"
      aria-controls="quick-open-list"
      :aria-activedescendant="count ? `quick-open-${chosen}` : undefined"
      :aria-label="commanding ? S.commandsField : S.field"
      :placeholder="S.placeholder"
      spellcheck="false"
      autocomplete="off"
      data-testid="quick-open-input"
      @keydown="onKey"
    >
    <ol v-if="listed.length" id="quick-open-list" ref="list" class="quick-open-list" role="listbox" :aria-label="S.title">
      <li
        v-for="(f, i) in listed"
        :id="`quick-open-${i}`"
        :key="f.path"
        role="option"
        :aria-selected="i === chosen"
        :class="{ chosen: i === chosen }"
        :data-testid="`quick-open-item:${f.path}`"
        @mousemove="chosen = i"
        @click="open(f.path, openIn($event))"
      >
        <DocIcon :icon="f.icon" :fallback="iconOf(f.path)" />
        <span class="quick-open-shown"><template v-for="(p, k) in parts(f.shown, f.shownAt)" :key="k"><mark v-if="p.matched">{{ p.text }}</mark><template v-else>{{ p.text }}</template></template></span>
        <span class="quick-open-where muted"><template v-for="(p, k) in parts(f.where, f.whereAt)" :key="k"><mark v-if="p.matched">{{ p.text }}</mark><template v-else>{{ p.text }}</template></template></span>
      </li>
    </ol>
    <ol v-else-if="listedCommands.length" id="quick-open-list" ref="list" class="quick-open-list quick-open-commands" role="listbox" :aria-label="S.commands">
      <li
        v-for="(c, i) in listedCommands"
        :id="`quick-open-${i}`"
        :key="c.command.id"
        role="option"
        :aria-selected="i === chosen"
        :class="{ chosen: i === chosen }"
        :data-testid="`quick-open-command:${c.command.id}`"
        @mousemove="chosen = i"
        @click="run(c.command)"
      >
        <span class="quick-open-shown"><template v-for="(p, k) in parts(c.command.label, c.shownAt)" :key="k"><mark v-if="p.matched">{{ p.text }}</mark><template v-else>{{ p.text }}</template></template></span>
        <span class="quick-open-where muted">{{ c.command.group }}</span>
        <kbd v-if="c.command.keys" class="quick-open-keys muted">{{ ctx.keyLabel(c.command.keys) }}</kbd>
      </li>
    </ol>
    <p v-else class="quick-open-empty muted" data-testid="quick-open-empty">{{ commanding ? S.noCommand(query.slice(1).trim()) : query.trim() ? S.nothing(query.trim()) : S.noFiles }}</p>
  </div>
</template>

<style>
/* Always as tall: the core centres its dialogs, so a box that grew and shrank with the list would move the field as letters are typed. */
.quick-open { width: min(600px, 92vw); display: grid; grid-template-rows: auto minmax(0, 1fr); height: min(440px, 70vh); }
/* On a phone, the shell draws it the whole window (its narrow form, 0417 §2): all of it the list's. */
.surface-narrow-full .quick-open { width: auto; height: 100%; }
.quick-open input { margin: 12px; font-size: var(--fs-15); padding: var(--sp-8) var(--sp-10); }
.quick-open-list { list-style: none; margin: 0; padding: 0 var(--sp-6) var(--sp-8); overflow: auto; }
.quick-open-list li { display: grid; grid-template-columns: 16px minmax(0, auto) minmax(0, 1fr); align-items: baseline; gap: var(--sp-8); padding: var(--sp-6) var(--sp-8); border-radius: var(--r-6); cursor: pointer; }
.quick-open-list li.chosen { background: var(--selected); }
.quick-open-list :is(.file-icon, .doc-icon) { align-self: center; }
.quick-open-list .doc-icon-text { width: 14px; flex: 0 0 auto; font-size: var(--fs-12); line-height: 1; text-align: center; font-family: 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif; }
.quick-open-shown { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.quick-open-where { font-size: var(--fs-12); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.quick-open-list mark { background: none; color: inherit; font-weight: 700; }
.quick-open-empty { margin: 0; padding: var(--sp-4) var(--sp-16) var(--sp-16); font-size: var(--fs-13); }
/* The commands (0192): the name, whose it is, its keys at the right. */
.quick-open-commands li { grid-template-columns: minmax(0, auto) minmax(0, 1fr) auto; }
.quick-open-keys { font: inherit; font-size: var(--fs-12); white-space: nowrap; }
</style>
