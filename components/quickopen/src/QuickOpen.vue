<script setup lang="ts">
// Go to a file (⌘P, 0157): a field, and the files its letters match (match.ts), the best first, each by its title or
// name, with where it is; the letters matched marked. ↑ and ↓ choose one, Enter or a click opens it. After `>` (or
// opened by ⇧⌘P), the commands there are now, by name, with their keys (0192): Enter or a click does one. After `#`, the
// open document's headings: Enter or a click goes to one. The dialog is the shell's frame (a surface in the dialog layer, 0417 §2): Escape or a click outside closes it.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { openIn, type Json, type NavigationFile, type OpenIn, type PageContext, type PaletteCommand, type SurfaceFrame } from '@kuraa-writer/page-kit';
import DocIcon from '@kuraa-writer/feature-ui/DocIcon.vue';
import { goTo, headingsOf } from './headings.js';
import { find, findCommands, findHeadings, parts, type Heading } from './match.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; surface: SurfaceFrame }>();

const query = ref('');
const files = shallowRef<NavigationFile[]>(props.ctx.files.list());
const chosen = ref(0);
const field = ref<HTMLInputElement | null>(null);
const list = ref<HTMLElement | null>(null);

/** The files opened lately (0955), asked as it is shown (it stays mounted between): listed first until something is typed. */
const recent = shallowRef<string[]>(props.ctx.files.recent());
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
  recent.value = props.ctx.files.recent();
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
/** After `#`: the open document's headings, read as it is typed. */
const heading = computed(() => query.value.startsWith('#'));
const headings = shallowRef<Heading[]>([]);
const viewOf = () => props.surface.document?.view() ?? null;
watch(heading, (on) => {
  if (!on) return;
  const view = viewOf();
  const path = props.surface.document?.path();
  headings.value = view && path ? headingsOf(view, props.ctx.files.typeOf(path)) : [];
}, { immediate: true });
const listedHeadings = computed(() => (heading.value ? findHeadings(headings.value, query.value.slice(1)) : []));
const topLevel = computed(() => Math.min(...headings.value.map((h) => h.level)));
const listed = computed(() => (commanding.value || heading.value ? [] : find(files.value, query.value, recent.value)));
const listedCommands = computed(() => (commanding.value ? findCommands(commands.value, query.value.slice(1)) : []));
const count = computed(() => listed.value.length + listedCommands.value.length + listedHeadings.value.length);
watch([listed, listedCommands, listedHeadings], () => (chosen.value = 0));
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

/** A heading gone to: the dialog closed first, as it gives the focus back. */
function toHeading(h: Heading) {
  const view = viewOf();
  props.surface.close();
  if (view) void nextTick(() => goTo(view, h));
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
    } else if (heading.value) {
      const h = listedHeadings.value[chosen.value];
      if (h) toHeading(h.heading);
    } else {
      const f = listed.value[chosen.value];
      if (f) open(f.path, openIn(e));
    }
  } else return;
  e.preventDefault();
}
</script>

<template>
  <div class="quickopen-dialog" data-testid="quick-open">
    <input
      ref="field"
      v-model="query"
      type="text"
      role="combobox"
      aria-expanded="true"
      aria-controls="quick-open-list"
      :aria-activedescendant="count ? `quick-open-${chosen}` : undefined"
      :aria-label="commanding ? S.commandsField : heading ? S.headingsField : S.field"
      :placeholder="S.placeholder"
      spellcheck="false"
      autocomplete="off"
      data-testid="quick-open-input"
      @keydown="onKey"
    >
    <ol v-if="listed.length" id="quick-open-list" ref="list" class="quickopen-list" role="listbox" :aria-label="S.title">
      <li
        v-for="(f, i) in listed"
        :id="`quick-open-${i}`"
        :key="f.path"
        role="option"
        :aria-selected="i === chosen"
        :class="{ 'quickopen-chosen': i === chosen, 'quickopen-after-recent': !f.recent && !!listed[i - 1]?.recent }"
        :data-recent="f.recent ? '' : undefined"
        :data-testid="`quick-open-item:${f.path}`"
        @mousemove="chosen = i"
        @click="open(f.path, openIn($event))"
      >
        <DocIcon :icon="f.icon" :fallback="iconOf(f.path)" />
        <span class="quickopen-shown"><template v-for="(p, k) in parts(f.shown, f.shownAt)" :key="k"><mark v-if="p.matched">{{ p.text }}</mark><template v-else>{{ p.text }}</template></template></span>
        <span class="quickopen-where muted"><template v-for="(p, k) in parts(f.where, f.whereAt)" :key="k"><mark v-if="p.matched">{{ p.text }}</mark><template v-else>{{ p.text }}</template></template></span>
      </li>
    </ol>
    <ol v-else-if="listedCommands.length" id="quick-open-list" ref="list" class="quickopen-list quickopen-commands" role="listbox" :aria-label="S.commands">
      <li
        v-for="(c, i) in listedCommands"
        :id="`quick-open-${i}`"
        :key="c.command.id"
        role="option"
        :aria-selected="i === chosen"
        :class="{ 'quickopen-chosen': i === chosen }"
        :data-testid="`quick-open-command:${c.command.id}`"
        @mousemove="chosen = i"
        @click="run(c.command)"
      >
        <span class="quickopen-shown"><template v-for="(p, k) in parts(c.command.label, c.shownAt)" :key="k"><mark v-if="p.matched">{{ p.text }}</mark><template v-else>{{ p.text }}</template></template></span>
        <span class="quickopen-where muted">{{ c.command.group }}</span>
        <kbd v-if="c.command.keys" class="quickopen-keys muted">{{ ctx.keyLabel(c.command.keys) }}</kbd>
      </li>
    </ol>
    <ol v-else-if="listedHeadings.length" id="quick-open-list" ref="list" class="quickopen-list quickopen-headings" role="listbox" :aria-label="S.headings">
      <li
        v-for="(h, i) in listedHeadings"
        :id="`quick-open-${i}`"
        :key="h.heading.pos"
        role="option"
        :aria-selected="i === chosen"
        :class="{ 'quickopen-chosen': i === chosen }"
        :style="{ paddingLeft: `${8 + (h.heading.level - topLevel) * 14}px` }"
        :data-testid="`quick-open-heading:${h.heading.text}`"
        @mousemove="chosen = i"
        @click="toHeading(h.heading)"
      >
        <span class="quickopen-shown"><template v-for="(p, k) in parts(h.heading.text, h.shownAt)" :key="k"><mark v-if="p.matched">{{ p.text }}</mark><template v-else>{{ p.text }}</template></template></span>
      </li>
    </ol>
    <p v-else class="quickopen-empty muted" data-testid="quick-open-empty">{{ commanding ? S.noCommand(query.slice(1).trim()) : heading ? S.noHeading(query.slice(1).trim()) : query.trim() ? S.nothing(query.trim()) : S.noFiles }}</p>
  </div>
</template>
