<script setup lang="ts">
// Header art chosen (0414), in a dialog: a picture uploaded (through the core's dialog for images, 0108: its details
// removed, kept in images/ beside the document), one already in the workspace, or a photo found on Unsplash with the
// person's own key (asked for here the first time; kept on this computer, never in a workspace). A photo chosen is
// told to Unsplash, as its guidelines require, and kept as a link, its photographer credited.
import { computed, onMounted, ref } from 'vue';
import type { RouteError } from '@kuraa/feature-kit';
import type { PageContext, SurfaceFrame } from '@kuraa/feature-kit/client';
import type { OverTitleDocument } from '@kuraa/editor/contract';
import type { ImageToAdd } from '@kuraa/editor-kit';
import { relativeTarget } from '@kuraa/kernel';
import { COVER, COVER_BY, COVER_BY_LINK, COVER_POSITION, IMAGE, UNSPLASH_PAGE } from './cover.js';
import { FORGET_KEY, KEEP_KEY, KEY, SEARCH, USED } from './routes.js';
import type { Photo } from './unsplash.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; surface: SurfaceFrame; band: () => OverTitleDocument | null }>();

const tab = ref<'upload' | 'workspace' | 'unsplash'>('upload');
const busy = ref<string | null>(null);
const problem = ref<string | null>(null);

/** Set the cover, for the document the dialog is about, and close. */
function setCover(fields: Record<string, unknown>) {
  const header = props.surface.document?.header() ?? null;
  if (!header) return;
  header.set({ [COVER_POSITION]: null, [COVER_BY]: null, [COVER_BY_LINK]: null, ...fields });
  props.surface.close();
}

// Upload: through the dialog for images, then kept beside the document.
const fileInput = ref<HTMLInputElement | null>(null);
async function uploaded(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  const band = props.band();
  const files = band?.documentFiles();
  if (!file || !band || !files) return;
  problem.value = null;
  let chosen: ImageToAdd[] = [{ file, name: file.name, alt: '' }];
  props.surface.hold(true);
  chosen = (await props.ctx.window.chooseImages(chosen).catch((err: Error) => {
    problem.value = err.message;
    return null;
  })) ?? [];
  props.surface.hold(false);
  const one = chosen[0];
  if (!one) return;
  busy.value = S.picker.uploading;
  props.surface.hold(true);
  try {
    const src = await files.uploadImage(one.file, one.name);
    setCover({ [COVER]: src });
  } catch (err) {
    problem.value = (err as Error).message;
  } finally {
    busy.value = null;
    props.surface.hold(false);
  }
}

// In the workspace: its pictures, by name.
const findImage = ref('');
const images = computed(() => {
  const words = findImage.value.toLowerCase().trim();
  return props.ctx.files.list().map((f) => f.path).filter((p) => IMAGE.test(p) && (!words || p.toLowerCase().includes(words))).slice(0, 60);
});
const thumbs = ref(new Map<string, string>());
async function thumb(path: string) {
  if (thumbs.value.has(path)) return;
  const url = await props.band()?.documentFiles()?.imageUrl(path).catch(() => null);
  if (url) thumbs.value = new Map(thumbs.value).set(path, url);
}
function showWorkspace() {
  tab.value = 'workspace';
  for (const p of images.value) void thumb(p);
}
function chooseImage(path: string) {
  const doc = props.surface.document?.path() ?? null;
  if (doc) setCover({ [COVER]: relativeTarget(doc, path) });
}

// Unsplash: the person's key, then photos for words.
const hasKey = ref<boolean | null>(null);
const notHere = ref(false);
const keyText = ref('');
const query = ref('');
const photos = ref<Photo[]>([]);
const page = ref(1);
const pages = ref(0);
const searched = ref(false);
async function showUnsplash() {
  tab.value = 'unsplash';
  if (hasKey.value !== null || notHere.value) return;
  try {
    hasKey.value = (await props.ctx.route(KEY)).has;
  } catch (e) {
    // No person part here (a server's browser seat): no such route.
    if ((e as RouteError).code === 'not-found') notHere.value = true;
    else problem.value = (e as Error).message;
  }
}
async function saveKey() {
  problem.value = null;
  busy.value = S.picker.keyChecking;
  try {
    hasKey.value = (await props.ctx.route(KEEP_KEY, { body: { key: keyText.value } })).has;
    keyText.value = '';
  } catch (e) {
    problem.value = (e as Error).message;
  } finally {
    busy.value = null;
  }
}
async function forgetKey() {
  await props.ctx.route(FORGET_KEY).catch(() => null);
  hasKey.value = false;
  photos.value = [];
  searched.value = false;
}
async function search(more = false) {
  const q = query.value.trim();
  if (!q) return;
  problem.value = null;
  busy.value = S.picker.searching;
  const next = more ? page.value + 1 : 1;
  try {
    const found = await props.ctx.route(SEARCH, { query: { q, page: next } });
    photos.value = more ? [...photos.value, ...found.photos] : found.photos;
    page.value = next;
    pages.value = found.pages;
    searched.value = true;
  } catch (e) {
    problem.value = (e as Error).message;
    // The key is the trouble (none kept, or Unsplash refuses it): asked for again.
    if ((e as RouteError).code === 'conflict') hasKey.value = false;
  } finally {
    busy.value = null;
  }
}
async function choosePhoto(p: Photo) {
  // Told to Unsplash as it is chosen (its guidelines); a failure to tell it does not keep the cover from being set.
  void props.ctx.route(USED, { body: { downloadLocation: p.downloadLocation } }).catch(() => null);
  setCover({ [COVER]: p.image, [COVER_BY]: p.by, [COVER_BY_LINK]: p.byLink });
}

onMounted(() => fileInput.value?.focus());
</script>

<template>
  <div class="cover-picker" data-testid="cover-picker">
    <div class="cover-picker-head">
      <h2>{{ S.picker.title }}</h2>
      <div class="cover-picker-tabs" role="tablist">
        <button type="button" role="tab" :aria-selected="tab === 'upload'" data-testid="cover-tab-upload" @click="tab = 'upload'">{{ S.picker.upload }}</button>
        <button type="button" role="tab" :aria-selected="tab === 'workspace'" data-testid="cover-tab-workspace" @click="showWorkspace">{{ S.picker.workspace }}</button>
        <button type="button" role="tab" :aria-selected="tab === 'unsplash'" data-testid="cover-tab-unsplash" @click="showUnsplash">{{ S.picker.unsplash }}</button>
      </div>
    </div>

    <div v-if="tab === 'upload'" class="cover-picker-body">
      <p class="muted">{{ S.picker.uploadSays }}</p>
      <label class="cover-picker-file">
        <span>{{ S.picker.chooseFile }}</span>
        <input ref="fileInput" type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/avif" data-testid="cover-file" @change="uploaded">
      </label>
    </div>

    <div v-else-if="tab === 'workspace'" class="cover-picker-body">
      <input v-model="findImage" type="search" class="cover-picker-search" :placeholder="S.picker.findImage" :aria-label="S.picker.findImage" @input="showWorkspace">
      <p v-if="!images.length" class="muted">{{ S.picker.noImages }}</p>
      <ul v-else class="cover-picker-grid">
        <li v-for="p in images" :key="p">
          <button type="button" :title="p" :data-testid="`cover-image:${p}`" @click="chooseImage(p)">
            <img v-if="thumbs.get(p)" :src="thumbs.get(p)" alt="">
            <span class="cover-picker-name">{{ p.slice(p.lastIndexOf('/') + 1) }}</span>
          </button>
        </li>
      </ul>
    </div>

    <div v-else class="cover-picker-body">
      <p v-if="notHere" class="muted">{{ S.picker.notHere }}</p>
      <form v-else-if="hasKey === false" class="cover-picker-key" @submit.prevent="saveKey">
        <p>{{ S.picker.keyNeeded }}</p>
        <p class="muted">{{ S.picker.keyHow }} <a href="https://unsplash.com/oauth/applications" target="_blank" rel="noopener noreferrer">{{ S.picker.keyLink }}</a></p>
        <label class="cover-picker-field">
          <span>{{ S.picker.keyLabel }}</span>
          <input v-model="keyText" autocomplete="off" spellcheck="false" data-testid="unsplash-key">
        </label>
        <div><button type="submit" class="primary" :disabled="!keyText.trim() || !!busy">{{ S.picker.keySave }}</button></div>
      </form>
      <template v-else-if="hasKey">
        <form class="cover-picker-row" @submit.prevent="search()">
          <input v-model="query" type="search" class="cover-picker-search" :placeholder="S.picker.searchUnsplash" :aria-label="S.picker.searchUnsplash" data-testid="unsplash-search">
          <button type="submit" :disabled="!query.trim() || !!busy">{{ S.picker.search }}</button>
        </form>
        <p v-if="searched && !photos.length" class="muted">{{ S.picker.noPhotos }}</p>
        <ul v-if="photos.length" class="cover-picker-grid cover-picker-photos">
          <li v-for="p in photos" :key="p.id">
            <button type="button" :title="p.alt || S.picker.by(p.by)" :style="{ background: p.color ?? undefined }" :data-testid="`unsplash-photo:${p.id}`" @click="choosePhoto(p)">
              <img :src="p.thumb" :alt="p.alt">
            </button>
            <a class="cover-picker-by" :href="p.byLink" target="_blank" rel="noopener noreferrer">{{ p.by }}</a>
          </li>
        </ul>
        <div class="cover-picker-row cover-picker-foot">
          <button v-if="photos.length && page < pages" type="button" :disabled="!!busy" @click="search(true)">{{ S.picker.more }}</button>
          <a class="muted" :href="UNSPLASH_PAGE" target="_blank" rel="noopener noreferrer">{{ S.credit.unsplash }}</a>
          <button type="button" class="cover-picker-forget" @click="forgetKey">{{ S.picker.keyForget }}</button>
        </div>
      </template>
    </div>

    <p v-if="busy" class="muted" role="status">{{ busy }}</p>
    <p v-if="problem" class="cover-picker-problem" role="alert">{{ problem }}</p>
    <div class="cover-picker-actions">
      <button type="button" @click="surface.close()">{{ S.picker.close }}</button>
    </div>
  </div>
</template>

<style>
.cover-picker { width: min(600px, 94vw); max-height: min(640px, 88vh); display: grid; grid-template-rows: auto minmax(0, 1fr) auto auto auto; gap: var(--sp-12, 12px); padding: var(--sp-20, 20px) var(--sp-22, 22px); box-sizing: border-box; font-size: var(--fs-14, 14px); }
.cover-picker-head { display: flex; align-items: center; gap: var(--sp-12, 12px); }
.cover-picker-head h2 { margin: 0; font-size: var(--fs-17, 17px); }
.cover-picker-tabs { display: flex; gap: var(--sp-2, 2px); }
.cover-picker-tabs button { border: 0; background: none; padding: var(--sp-3, 3px) var(--sp-8, 8px); border-radius: var(--r-5, 5px); color: var(--muted); }
.cover-picker-tabs button[aria-selected='true'] { color: var(--text); background: var(--selected); }
.cover-picker-body { display: grid; gap: var(--sp-10, 10px); align-content: start; min-height: 0; overflow: auto; }
.cover-picker-body p { margin: 0; }
.cover-picker-file input { display: block; margin-top: var(--sp-6, 6px); }
.cover-picker-search, .cover-picker-field input { font: 14px var(--font); color: var(--text); background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-6, 6px); padding: var(--sp-6, 6px) var(--sp-8, 8px); min-width: 0; }
.cover-picker-field { display: grid; gap: var(--sp-3, 3px); font-size: var(--fs-12, 12px); color: var(--muted); }
.cover-picker-key { display: grid; gap: var(--sp-10, 10px); }
.cover-picker-row { display: flex; gap: var(--sp-8, 8px); align-items: center; }
.cover-picker-row .cover-picker-search { flex: 1; }
.cover-picker-grid { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: var(--sp-8, 8px); }
.cover-picker-grid li { display: grid; gap: var(--sp-2, 2px); min-width: 0; }
.cover-picker-grid button { display: grid; padding: 0; border: 1px solid var(--border); border-radius: var(--r-6, 6px); overflow: hidden; background: var(--bg); aspect-ratio: 3 / 2; position: relative; }
.cover-picker-grid button:hover, .cover-picker-grid button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.cover-picker-grid img { width: 100%; height: 100%; object-fit: cover; grid-area: 1 / 1; }
.cover-picker-name { grid-area: 1 / 1; align-self: end; padding: 1px var(--sp-4, 4px); background: color-mix(in srgb, var(--surface) 85%, transparent); font-size: var(--fs-11, 11px); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cover-picker-by { font-size: var(--fs-11, 11px); color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cover-picker-foot { justify-content: space-between; font-size: var(--fs-12, 12px); }
.cover-picker-forget { margin-left: auto; }
.cover-picker-problem { margin: 0; color: var(--warn); }
.cover-picker-actions { display: flex; justify-content: flex-end; }
</style>
