<script setup lang="ts">
// A document's header art (0414), across the top of its page: its picture, cropped to the band where its header says
// (`cover-position`); over it, while the pointer is on it, Change, Reposition (dragged up or down, then saved) and
// Remove; a photo from Unsplash credited at its foot. While it has none, Add cover is offered above the title: it sets
// a cover by chance (0419), or opens the picker where there is nothing to take one from.
// Where the document may not be changed, it is shown and nothing is offered.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import type { PageContext } from '@kuraa-writer/feature-kit/client';
import type { OverTitleDocument } from '@kuraa-writer/editor/contract';
import { COVER, COVER_BY, COVER_BY_LINK, COVER_POSITION, coverOf, NO_COVER, positionOf, UNSPLASH_PAGE, type CoverSource } from './cover.js';
import { randomCover } from './random.js';
import { PICTURE } from './routes.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; doc: OverTitleDocument; openPicker: () => void }>();

/** The header's fields, read again at each edit. */
const fields = shallowRef<{ source: CoverSource | null; position: number; by: string | null; byLink: string | null }>({ source: null, position: 50, by: null, byLink: null });
const readOnly = ref(props.doc.readOnly());
function read() {
  const h = props.doc.header();
  const by = h?.get(COVER_BY);
  const byLink = h?.get(COVER_BY_LINK);
  const next = {
    source: coverOf(h?.get(COVER), props.doc.path()),
    position: positionOf(h?.get(COVER_POSITION)),
    by: typeof by === 'string' && by ? by : null,
    byLink: typeof byLink === 'string' && /^https:\/\//.test(byLink) ? byLink : null,
  };
  const was = fields.value;
  if (JSON.stringify(was) !== JSON.stringify(next)) fields.value = next;
  readOnly.value = props.doc.readOnly();
  offer();
}

/** Add cover while there is none: a cover by chance, then Change for one chosen. */
const adding = ref(false);
function offer() {
  props.doc.offer(fields.value.source || readOnly.value ? null : { label: adding.value ? S.adding : S.add, run: () => void addByChance() });
}
async function addByChance() {
  if (adding.value) return;
  adding.value = true;
  offer();
  try {
    const cover = await randomCover({ route: props.ctx.route, files: () => props.ctx.files.list(), path: () => props.doc.path() });
    if (!cover) props.openPicker();
    else if (!props.doc.readOnly()) props.doc.header()?.set(cover);
  } finally {
    adding.value = false;
    offer();
  }
}
let stop = () => {};
onMounted(() => {
  read();
  stop = props.doc.onDocument(read);
});

/** What is shown: the picture's address, or why there is none. */
const src = ref<string | null>(null);
const problem = ref<string | null>(null);
let objectUrl: string | null = null;
const letGo = () => {
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = null;
};
const sourceKey = computed(() => JSON.stringify(fields.value.source));
let asked = 0;
watch(sourceKey, async () => {
  const source = fields.value.source;
  const mine = ++asked;
  problem.value = null;
  if (!source) {
    letGo();
    src.value = null;
    return;
  }
  try {
    if (source.kind === 'web') throw new Error(S.notShown(source.url));
    let url: string | null;
    let made: string | null = null;
    if (source.kind === 'workspace') {
      url = (await props.doc.documentFiles()?.imageUrl(source.path)) ?? null;
      if (!url) throw new Error(S.missing);
    } else {
      const res = await props.ctx.route(PICTURE, { query: { url: source.url } });
      made = URL.createObjectURL(await res.blob());
      url = made;
    }
    if (mine !== asked) {
      if (made) URL.revokeObjectURL(made);
      return;
    }
    letGo();
    objectUrl = made;
    src.value = url;
  } catch (e) {
    if (mine !== asked) return;
    letGo();
    src.value = null;
    const message = (e as Error).message;
    problem.value = source.kind === 'web' || message === S.missing ? message : S.couldNotLoad(message);
  }
}, { immediate: true });
onBeforeUnmount(() => {
  stop();
  props.doc.offer(null);
  letGo();
});

// Reposition: the picture dragged up or down, where it overflows the band; saved, or Escape to leave it.
const repositioning = ref(false);
const dragged = ref<number | null>(null);
const shownPosition = computed(() => dragged.value ?? fields.value.position);
const img = ref<HTMLImageElement | null>(null);
let dragFrom: { y: number; position: number; overflow: number } | null = null;
function startReposition() {
  repositioning.value = true;
  dragged.value = fields.value.position;
}
function endReposition(save: boolean) {
  if (save && dragged.value !== null && dragged.value !== fields.value.position) props.doc.header()?.set({ [COVER_POSITION]: Math.round(dragged.value) });
  repositioning.value = false;
  dragged.value = null;
  dragFrom = null;
}
function pointerDown(e: PointerEvent) {
  const el = img.value;
  if (!repositioning.value || !el || !el.naturalWidth) return;
  e.preventDefault();
  // How far the picture, as wide as the band, reaches beyond its height: what dragging moves through.
  const height = (el.clientWidth * el.naturalHeight) / el.naturalWidth;
  dragFrom = { y: e.clientY, position: shownPosition.value, overflow: Math.max(0, height - el.clientHeight) };
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
}
function pointerMove(e: PointerEvent) {
  if (!dragFrom || !dragFrom.overflow) return;
  const moved = ((e.clientY - dragFrom.y) / dragFrom.overflow) * 100;
  dragged.value = Math.min(100, Math.max(0, dragFrom.position - moved));
}
function pointerUp() {
  dragFrom = null;
}
function key(e: KeyboardEvent) {
  if (!repositioning.value) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    endReposition(false);
  } else if (e.key === 'Enter') {
    e.preventDefault();
    endReposition(true);
  } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    e.preventDefault();
    dragged.value = Math.min(100, Math.max(0, shownPosition.value + (e.key === 'ArrowUp' ? -5 : 5)));
  }
}
function remove() {
  props.doc.header()?.set({ ...NO_COVER });
}
</script>

<template>
  <div
    v-if="fields.source"
    :class="['cover-band', { repositioning }]"
    data-testid="cover-band"
    :tabindex="repositioning ? 0 : undefined"
    @keydown="key"
  >
    <img
      v-if="src"
      ref="img"
      :src="src"
      alt=""
      class="cover-image"
      draggable="false"
      :style="{ objectPosition: `50% ${shownPosition}%` }"
      data-testid="cover-image"
      @pointerdown="pointerDown"
      @pointermove="pointerMove"
      @pointerup="pointerUp"
      @pointercancel="pointerUp"
    >
    <p v-else-if="problem" class="cover-problem" role="status">{{ problem }}</p>
    <p v-else class="cover-problem" role="status">{{ S.loading }}</p>
    <p v-if="repositioning" class="cover-hint">{{ S.dragToReposition }}</p>
    <div v-if="!readOnly" class="cover-actions">
      <template v-if="repositioning">
        <button type="button" data-testid="cover-save-position" @click="endReposition(true)">{{ S.savePosition }}</button>
        <button type="button" @click="endReposition(false)">{{ S.cancel }}</button>
      </template>
      <template v-else>
        <button type="button" data-testid="cover-change" @click="openPicker">{{ S.change }}</button>
        <button v-if="src" type="button" data-testid="cover-reposition" @click="startReposition">{{ S.reposition }}</button>
        <button type="button" data-testid="cover-remove" @click="remove">{{ S.remove }}</button>
      </template>
    </div>
    <p v-if="fields.source.kind === 'unsplash' && fields.by" class="cover-credit" data-testid="cover-credit">
      {{ S.credit.before }}<a v-if="fields.byLink" :href="fields.byLink" target="_blank" rel="noopener noreferrer">{{ fields.by }}</a><span v-else>{{ fields.by }}</span>{{ S.credit.middle }}<a :href="UNSPLASH_PAGE" target="_blank" rel="noopener noreferrer">{{ S.credit.unsplash }}</a>
    </p>
  </div>
</template>

<style>
.cover-band { position: relative; height: clamp(140px, 30vh, 280px); background: var(--panel, var(--surface)); overflow: hidden; outline: none; }
.cover-image { display: block; width: 100%; height: 100%; object-fit: cover; user-select: none; }
.repositioning .cover-image { cursor: grab; touch-action: none; }
.repositioning .cover-image:active { cursor: grabbing; }
.cover-problem { margin: 0; height: 100%; display: grid; place-items: center; padding: 0 var(--sp-24, 24px); text-align: center; color: var(--muted); font: var(--fs-13, 13px)/1.4 var(--font); }
.cover-hint { position: absolute; inset: 50% 0 auto; transform: translateY(-50%); margin: 0 auto; width: max-content; padding: var(--sp-4, 4px) var(--sp-10, 10px); border-radius: var(--r-6, 6px); background: rgb(0 0 0 / 0.55); color: #fff; font: var(--fs-13, 13px)/1.4 var(--font); pointer-events: none; }
.cover-actions { position: absolute; right: var(--sp-12, 12px); top: var(--sp-12, 12px); display: flex; gap: var(--sp-1); border-radius: var(--r-6, 6px); overflow: hidden; opacity: 0; transition: opacity 0.12s; box-shadow: 0 1px 3px rgb(0 0 0 / 0.2); }
.cover-band:hover .cover-actions, .cover-band:focus-within .cover-actions, .repositioning .cover-actions { opacity: 1; }
@media (hover: none) { .cover-actions { opacity: 0.85; } }
.cover-actions button { border: 0; border-radius: 0; background: var(--surface); color: var(--text); padding: var(--sp-4, 4px) var(--sp-10, 10px); font: var(--fs-12, 12px)/1.4 var(--font); }
.cover-actions button:hover, .cover-actions button:focus-visible { background: var(--selected); }
.cover-credit { position: absolute; right: var(--sp-12, 12px); bottom: var(--sp-8, 8px); margin: 0; padding: 1px var(--sp-6, 6px); border-radius: var(--r-4, 4px); background: rgb(0 0 0 / 0.45); color: #fff; font: var(--fs-11, 11px)/1.4 var(--font); }
.cover-credit a { color: inherit; }
</style>
