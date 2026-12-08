<script setup lang="ts">
// Over a document's title: the band across the top of the page (0414), each feature's part of it (its header art: its
// contributions to `editor.overTitle`, 0417 §1), one above another in the order components are listed, hidden while
// every part is empty; and the row just above the title (0413), in the element the format's editor puts there (EditorContext.overTitle): the document's icon, and
// while the pointer is over the title's area, Add icon and what features offer there (Add cover; Comment and Code, 0530,
// offered where the document may not be changed too, as they do not change it). Add icon sets an icon
// by chance (0419), and the icon, clicked, opens the picker for one chosen, in a dialog of the window's
// (`ctx.window.dialog`, 0423 step 4). Where the document may not be changed, the icon is shown and only what changes nothing is offered.
import { computed, createApp, onBeforeUnmount, reactive, watch } from 'vue';
import { type OverTitleDocument, type OverTitleOffer, type OverTitlePart } from '@kuraa-writer/editor/contract';
import type { EditorView } from 'prosemirror-view';
import type { OpenDocumentHeader, WorkspaceFiles } from '@kuraa-writer/format-kit';
import { documentIcon, iconValue, ICON_FIELD } from '@kuraa-writer/format-kit';
import DocIcon from '@kuraa-writer/feature-ui/DocIcon.vue';
import type { Contributed, PageContext, WindowTransient } from '@kuraa-writer/page-kit';
import FeatureMount from '@kuraa-writer/feature-ui/FeatureMount.vue';
import IconPicker from './IconPicker.vue';
import { randomIcon } from './randomIcon.js';
import { S } from './strings.js';

const props = defineProps<{
  /** What the components in use contribute here, as the editor reads its point (`ctx.contributions`), each guarded. */
  parts: Contributed<OverTitlePart>[];
  path: string;
  view: () => EditorView | null;
  /** The open document's header (docHeader.ts), asked each time: none where its type's header is no block. */
  header: () => OpenDocumentHeader | null;
  readOnly: boolean;
  /** Goes up whenever the document is edited, or its editor drawn anew. */
  tick: number;
  files: WorkspaceFiles | null;
  /** The row above the title, which the format's editor puts there. */
  row: HTMLElement;
  /** The window's dialog (`ctx.window.dialog`), for the icon picker. */
  dialog: PageContext['window']['dialog'];
}>();

const header = () => {
  return props.header();
};

const listeners = new Set<() => void>();
watch(() => [props.tick, props.readOnly], () => {
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch (e) {
      console.error('[kuraa] a part of the band over the title failed on a change', e);
    }
  }
});
onBeforeUnmount(() => listeners.clear());

/** The document's icon (0413), read again as it is edited. */
const icon = computed(() => {
  void props.tick;
  const i = documentIcon(header()?.get(ICON_FIELD));
  return i ? iconValue(i) : null;
});
/** The icon picker open, in the window's dialog. */
let picker: WindowTransient | null = null;
function choose(value: string | null) {
  picker?.close();
  if (props.readOnly) return;
  header()?.set({ [ICON_FIELD]: value });
}
/**
 * Before what changes the document from the row (Add icon, Add cover): the focus back in the text, where it was, so ⌘Z
 * takes it back (0537). Left on the button, which goes once it has done its work, the focus would be nowhere (Chromium,
 * Firefox: Safari leaves it in the text), and ⌘Z there undoes the files' last change (0397), not the document's.
 */
function textFocused() {
  const v = props.view();
  if (v && !v.isDestroyed && !v.hasFocus()) v.focus();
}
function addIcon() {
  textFocused();
  choose(randomIcon());
}
function runOffer(o: { run: (el: HTMLElement) => void; changes: boolean }, el: HTMLElement) {
  if (o.changes) textFocused();
  o.run(el);
}
function pick() {
  picker?.close();
  const t = props.dialog((element, transient) => {
    const app = createApp(IconPicker, { has: !!icon.value, onChosen: (value: string | null) => choose(value), onClose: () => transient.close() });
    app.mount(element);
    return () => app.unmount();
  }, { label: S.overTitle.pickerTitle, testid: 'icon-picker', className: 'modal editor-icon-picker', away: true });
  picker = t;
  void t.closed.then(() => {
    if (picker === t) picker = null;
  });
}
onBeforeUnmount(() => picker?.close());

/** What each part offers in the row (Add cover; Comment and Code, 0530), by its key. */
const offers = reactive(new Map<string, readonly OverTitleOffer[]>());
/**
 * The row's buttons: each part's, in the order components are listed, what changes the document first (Add cover),
 * then what is the person's own about it (Comment, 0530), which alone is offered where the document may not be changed.
 */
const offered = computed(() => {
  const order = props.parts.map(({ from, value }) => `${from}:${value.id}`);
  const all = [...offers.entries()].sort(([a], [b]) => order.indexOf(a) - order.indexOf(b)).flatMap(([key, list]) => list.map((o) => ({ ...o, key: o.id ? `${key}:${o.id}` : key, changes: o.changes !== false })));
  const kept = props.readOnly ? all.filter((o) => !o.changes) : all;
  return [...kept.filter((o) => o.changes), ...kept.filter((o) => !o.changes)];
});

/** Whether a part is drawn for this document: a part whose `shows` fails is not. */
function shows(from: string, part: OverTitlePart): boolean {
  try {
    // (Guarded: one that throws says nothing, and is not drawn.)
    return !part.shows || part.shows(props.path) === true;
  } catch (e) {
    console.error(`[kuraa] the feature ${from} could not say whether it draws over the title`, e);
    return false;
  }
}

/** Each part drawn in the band, with how to draw it: drawn again only for another document, or as features change. */
const parts = computed(() => props.parts.filter(({ from, value }) => shows(from, value)).map(({ from, value: part }) => {
  const key = `${from}:${part.id}`;
  const ctx: OverTitleDocument = {
    path: () => props.path,
    view: () => props.view(),
    header,
    readOnly: () => props.readOnly,
    onDocument: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    documentFiles: () => props.files,
    offer: (button) => {
      if (button) offers.set(key, [button]);
      else offers.delete(key);
    },
    offers: (buttons) => {
      if (buttons.length) offers.set(key, [...buttons]);
      else offers.delete(key);
    },
  };
  return {
    key,
    mount: (el: HTMLElement) => {
      const stop = part.mount(el, ctx);
      return () => {
        offers.delete(key);
        stop?.();
      };
    },
  };
}));
</script>

<template>
  <div class="editor-over-title-band" data-testid="over-title-band">
    <FeatureMount v-for="p in parts" :key="`${path}|${p.key}`" class="editor-over-title-part" :testid="`over-title:${p.key}`" :mount="p.mount" />
  </div>
  <Teleport :to="row">
    <div v-if="icon" class="editor-over-title-icon">
      <button v-if="!readOnly" type="button" :title="S.overTitle.changeIcon" :aria-label="S.overTitle.changeIcon" data-testid="doc-icon" @click="pick"><DocIcon :icon="icon" /></button>
      <span v-else data-testid="doc-icon"><DocIcon :icon="icon" /></span>
    </div>
    <div v-if="!readOnly || offered.length" class="editor-over-title-actions">
      <button v-if="!icon && !readOnly" type="button" data-testid="add-icon" @click="addIcon">{{ S.overTitle.addIcon }}</button>
      <button v-for="o in offered" :key="o.key" type="button" :data-testid="`offer:${o.key}`" :title="o.title" :aria-label="o.title" @click="runOffer(o, $event.currentTarget as HTMLElement)">{{ o.label }}</button>
    </div>
  </Teleport>
</template>
