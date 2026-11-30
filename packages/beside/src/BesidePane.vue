<script setup lang="ts">
// The pane beside the main area (0178): a document, written in as the open one is (the core's own editor, drawn by
// `mountEditor`, in its own room), under a head that says which and offers another (chosen by a few letters of its
// title, as Go to file matches them: quickopen's contract), a swap with the document open, and putting the pane away.
// A document dragged here from the file tree is shown here. Renamed, it is followed; deleted, the pane is empty.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { dropTargetForElements } from '@atlaskit/pragmatic-drag-and-drop/adapter/element-adapter';
import type { EmbeddedEditor, FeaturePanelContext, NavigationFile } from '@kuraa/feature-kit/client';
import FileIcon from '@kuraa/feature-ui/FileIcon.vue';
import { DRAGGED, shownName } from '@kuraa/files/contract';
import { find, parts } from '@kuraa/quickopen/contract';
import { asked } from './state.js';
import { KEYS, S } from './strings.js';

const props = defineProps<{ ctx: FeaturePanelContext }>();
const ctx = props.ctx;

const files = shallowRef<NavigationFile[]>(ctx.files?.() ?? []);
/** The document shown, if any. */
const shown = ref<string | null>(null);
/** The chooser open in the head (no document shown, or another asked for). */
const choosing = ref(false);
const query = ref('');
const chosen = ref(0);
const field = ref<HTMLInputElement | null>(null);
const list = ref<HTMLElement | null>(null);
const body = ref<HTMLElement | null>(null);
const root = ref<HTMLElement | null>(null);
/** Where the editor is drawn: an element of its own in the body, made again for each document. */
let editor: EmbeddedEditor | null = null;
let holder: HTMLElement | null = null;
const dropping = ref(false);

const canShow = (path: string) => !!ctx.mountEditor && !path.endsWith('/') && !!ctx.typeOf(path);
const exists = (path: string) => files.value.some((f) => f.path === path);
const documents = computed(() => files.value.filter((f) => canShow(f.path)));
const title = computed(() => {
  const f = shown.value ? files.value.find((x) => x.path === shown.value) : null;
  return f ? shownName(f) : shown.value ? shown.value.slice(shown.value.lastIndexOf('/') + 1) : '';
});
const listed = computed(() => find(documents.value, query.value));
watch(listed, () => (chosen.value = 0));
const iconOf = (path: string) => ctx.typeOf(path)?.icon?.(path);
/** The document open in the main area, where one is, and it is not the one shown here: to swap with. */
const openDoc = ref<string | null>(ctx.path());
const canSwap = computed(() => !!shown.value && !!openDoc.value && openDoc.value !== shown.value && canShow(openDoc.value));

function takeDown() {
  editor?.destroy();
  editor = null;
  holder?.remove();
  holder = null;
}

/** Show a document (null: none, the chooser open); the cursor put in it where asked. */
function show(path: string | null, focus = false) {
  if (path && !canShow(path)) path = null;
  if (path === shown.value && editor) {
    choosing.value = false;
    if (focus) editor.focus('start');
    return;
  }
  takeDown();
  shown.value = path;
  if (path) asked.last = path;
  choosing.value = !path;
  if (!path) {
    query.value = '';
    void nextTick(() => field.value?.focus());
    return;
  }
  void nextTick(() => {
    if (shown.value !== path || !body.value || !ctx.mountEditor) return;
    holder = document.createElement('div');
    holder.className = 'beside-editor';
    body.value.append(holder);
    try {
      editor = ctx.mountEditor(holder, path, {
        // Renamed or moved: followed, wherever it went; deleted: the pane empty, and said why.
        onGone: (to) => {
          if (shown.value !== path) return;
          if (to) show(to);
          else {
            ctx.notify(S.gone);
            show(null);
          }
        },
      });
      if (focus) editor.focus('start');
    } catch (e) {
      ctx.notify(ctx.explain(e).text, 'warn');
      takeDown();
      shown.value = null;
      choosing.value = true;
    }
  });
}

/** Asked for (its keys, Open beside on a menu): the document asked for, else the one shown last, else the chooser. */
function onAsked() {
  const wanted = asked.path;
  asked.path = null;
  if (wanted) return show(wanted, true);
  if (shown.value) return;
  const last = asked.last && exists(asked.last) ? asked.last : null;
  show(last, !!last);
}

function choose(path: string) {
  query.value = '';
  show(path, true);
}

function swap() {
  const here = shown.value;
  const there = openDoc.value;
  if (!here || !there) return;
  show(there);
  ctx.openFile(here);
}

function onKey(e: KeyboardEvent) {
  const n = listed.value.length;
  if (e.key === 'ArrowDown' && n) chosen.value = (chosen.value + 1) % n;
  else if (e.key === 'ArrowUp' && n) chosen.value = (chosen.value - 1 + n) % n;
  else if (e.key === 'Enter') {
    const f = listed.value[chosen.value];
    if (f) choose(f.path);
  } else if (e.key === 'Escape' && shown.value) {
    // Back to the document shown, without choosing another.
    choosing.value = false;
    editor?.focus('start');
  } else return;
  e.preventDefault();
  e.stopPropagation();
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') void nextTick(() => list.value?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }));
}

function startChoosing() {
  choosing.value = true;
  query.value = '';
  void nextTick(() => field.value?.focus());
}

const stopFiles = ctx.onFilesChange?.(() => (files.value = ctx.files?.() ?? []));
const stopAsk = ctx.onAsk(onAsked);
const stopDocument = ctx.onDocument(() => (openDoc.value = ctx.path()));
let stopDrop: (() => void) | null = null;
onMounted(() => {
  if (!root.value) return;
  // A row of the file tree dropped here (0161: the tree's drags carry `{ kind: DRAGGED, path }`): shown here.
  const dragged = (data: Record<string | symbol, unknown>) => (data.kind === DRAGGED && typeof data.path === 'string' && canShow(data.path) ? data.path : null);
  stopDrop = dropTargetForElements({
    element: root.value,
    canDrop: ({ source }) => !!dragged(source.data),
    onDragEnter: () => (dropping.value = true),
    onDragLeave: () => (dropping.value = false),
    onDrop: ({ source }) => {
      dropping.value = false;
      const p = dragged(source.data);
      if (p) show(p, true);
    },
  });
});
onBeforeUnmount(() => {
  stopFiles?.();
  stopAsk();
  stopDocument();
  stopDrop?.();
  takeDown();
});
</script>

<template>
  <div ref="root" :class="['beside-pane', { dropping }]" data-testid="beside-pane" :data-shown="shown ?? ''">
    <div class="beside-head">
      <template v-if="!choosing && shown">
        <FileIcon :icon="iconOf(shown)" />
        <button type="button" class="beside-title" :title="S.change(title)" :aria-label="S.change(title)" data-testid="beside-title" @click="startChoosing">{{ title }}</button>
      </template>
      <input
        v-else
        ref="field"
        v-model="query"
        class="beside-field"
        type="text"
        role="combobox"
        aria-expanded="true"
        aria-controls="beside-list"
        :aria-activedescendant="listed.length ? `beside-option-${chosen}` : undefined"
        :aria-label="S.field"
        :placeholder="S.placeholder"
        spellcheck="false"
        autocomplete="off"
        data-testid="beside-field"
        @keydown="onKey"
      >
      <span v-if="!choosing && shown" class="beside-spacer" />
      <button v-if="canSwap && !choosing" type="button" class="beside-button" :title="S.swap" :aria-label="S.swap" data-testid="beside-swap" @click="swap">
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M2.5 5.5h10m0 0L10 3m2.5 2.5L10 8M13.5 10.5h-10m0 0L6 8m-2.5 2.5L6 13" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" /></svg>
      </button>
      <button type="button" class="beside-button" :title="`${S.close} (${ctx.keyLabel(KEYS.pane)})`" :aria-label="S.close" data-testid="beside-close" @click="ctx.close()">×</button>
    </div>
    <ol v-if="choosing" id="beside-list" ref="list" class="beside-list" role="listbox" :aria-label="S.choose">
      <li
        v-for="(f, i) in listed"
        :id="`beside-option-${i}`"
        :key="f.path"
        role="option"
        :aria-selected="i === chosen"
        :class="{ chosen: i === chosen }"
        :data-testid="`beside-option:${f.path}`"
        @mousemove="chosen = i"
        @click="choose(f.path)"
      >
        <FileIcon :icon="iconOf(f.path)" />
        <span class="beside-option-shown"><template v-for="(p, k) in parts(f.shown, f.shownAt)" :key="k"><mark v-if="p.matched">{{ p.text }}</mark><template v-else>{{ p.text }}</template></template></span>
        <span class="beside-option-where muted">{{ f.where }}</span>
      </li>
      <li v-if="!listed.length" class="beside-none muted" role="presentation">{{ query.trim() ? S.nothing(query.trim()) : S.noFiles }}</li>
    </ol>
    <p v-if="choosing && !shown" class="beside-empty muted" data-testid="beside-empty">{{ ctx.mountEditor ? S.empty : S.cannot }}</p>
    <div v-show="!choosing" ref="body" class="beside-body" data-testid="beside-body" />
  </div>
</template>

<style>
.beside-pane { display: flex; flex-direction: column; flex: 1; min-height: 0; position: relative; }
.beside-pane.dropping::after { content: ''; position: absolute; inset: 4px; border: 2px dashed var(--accent); border-radius: 8px; pointer-events: none; }
.beside-head { display: flex; align-items: center; gap: 6px; padding: 6px 8px 6px 12px; border-bottom: 1px solid var(--border); min-height: 40px; box-sizing: border-box; }
.beside-head .file-icon { flex: 0 0 auto; }
.beside-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; border: 0; background: none; padding: 3px 6px; border-radius: 5px; font-weight: 600; color: var(--text); text-align: left; }
.beside-title:hover, .beside-title:focus-visible { background: var(--selected); }
.beside-field { flex: 1; min-width: 0; font-size: 14px; padding: 5px 8px; }
.beside-spacer { flex: 1; }
.beside-button { display: grid; place-items: center; width: 26px; height: 26px; padding: 0; border: 0; border-radius: 6px; background: none; color: var(--muted); font-size: 16px; }
.beside-button:hover, .beside-button:focus-visible { color: var(--text); background: var(--selected); }
.beside-list { list-style: none; margin: 0; padding: 6px; overflow: auto; max-height: 60%; }
.beside-list li { display: grid; grid-template-columns: 16px minmax(0, auto) minmax(0, 1fr); align-items: baseline; gap: 8px; padding: 5px 8px; border-radius: 6px; cursor: pointer; }
.beside-list li.chosen { background: var(--selected); }
.beside-list li.beside-none { display: block; cursor: default; font-size: 13px; }
.beside-list .file-icon { align-self: center; }
.beside-list mark { background: none; color: inherit; font-weight: 700; }
.beside-option-shown { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.beside-option-where { font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.beside-empty { margin: 0; padding: 12px 16px; font-size: 13px; }
/* The editor is as tall as its text (0148's embedded form): the body scrolls it, the page's padding here. */
.beside-body { flex: 1; min-height: 0; overflow: auto; padding: 14px 0 40vh; }
</style>
