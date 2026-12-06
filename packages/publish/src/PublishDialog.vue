<script setup lang="ts">
// The open document's pages published (0268), from its ⋯ menu (Publish's since 0328): Publish makes a page of it, as
// it is now, for anyone with its link, served by the workspace's servers with a web address. A page stays as it was
// published (a snapshot): it says how far the document has moved on since, and Update page shows it as
// it is now, at the same link. Unpublish takes the page away for good. Whoever may say who reads the file may do each;
// anyone else is told why not (the core's word: CoreHost.publications), and sees the links.
import { computed, onMounted, ref, shallowRef } from 'vue';
import type { PageContext, Publications, PublishedPage, SurfaceFrame } from '@kuraa-writer/feature-kit/client';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; surface: SurfaceFrame }>();
const ctx = props.ctx;
const publications = ctx.service('kuraa.publications');

/** The document it was opened on: the open one then. */
const path = props.surface.document?.path() ?? '';
const file = ctx.files.list().find((f) => f.path === path);
const name = file?.title || path.slice(path.lastIndexOf('/') + 1);

const info = shallowRef<Publications | null>(null);
const busy = ref(false);
const error = ref<string | null>(null);
const copied = ref<string | null>(null);
/** The page whose Unpublish was pressed: asked again before it is done. */
const unpublishing = ref<string | null>(null);

onMounted(async () => {
  try {
    info.value = await publications.list(path);
  } catch (e) {
    error.value = ctx.explain(e).text;
  }
});

const pages = computed(() => info.value?.pages ?? []);
/** The one page, when there is one: its Update and Unpublish at the foot, beside Done. */
const only = computed(() => (pages.value.length === 1 ? pages.value[0] : null));
const behind = (page: PublishedPage) => !!(page.changed || page.changes);
const when = (ms: number | null) => (ms ? new Date(ms).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '');

async function act(fn: () => Promise<Publications>, said: string) {
  busy.value = true;
  props.surface.hold(true);
  error.value = null;
  try {
    info.value = await fn();
    unpublishing.value = null;
    ctx.notify(said);
  } catch (e) {
    error.value = ctx.explain(e).text;
  } finally {
    busy.value = false;
    props.surface.hold(false);
  }
}

const publish = () => act(() => publications.publish(path), S.publishedNotice);
const update = (id: string) => act(() => publications.publish(path, id), S.updatedNotice);
const unpublish = (id: string) => act(() => publications.unpublish(path, id), S.unpublishedNotice);

/** In the system's browser (0369): a browser's tab, the desktop app's and the iOS app's browser. */
const opener = ctx.platform('open');
const open = (link: string) => opener?.link(link);

/** The system's sharing, where the device has it (0369): an iPhone's share sheet, a browser's. */
const sharing = ctx.platform('share');
const canShare = (link: string) => !!sharing?.can({ url: link, title: name });
async function share(link: string) {
  try {
    await sharing?.share({ url: link, title: name });
  } catch (e) {
    error.value = ctx.explain(e).text;
  }
}

async function copy(link: string) {
  try {
    await navigator.clipboard.writeText(link);
    copied.value = link;
  } catch {
    // No clipboard here: the link selected, to copy by hand.
    (document.querySelector(`[data-link="${CSS.escape(link)}"]`) as HTMLInputElement | null)?.select();
  }
}
</script>

<template>
  <div class="publish" data-testid="publish-dialog">
    <header class="publish-head">
      <h2 id="publish-title">{{ S.label }}</h2>
      <p class="publish-name" :title="name">{{ name }}</p>
    </header>
    <p v-if="!pages.length" class="naming-hint">{{ S.about }}</p>
    <template v-if="info">
      <p v-if="!info.may && info.why" class="naming-hint" data-testid="publish-why">{{ info.why }}</p>
      <p v-else-if="info.inSpace" class="naming-hint warn" data-testid="publish-space">{{ S.fromSpace }}</p>
      <section v-for="page in pages" :key="page.id" class="publish-page" :data-testid="`page:${page.id}`">
        <div v-for="link in page.links" :key="link" class="publish-link">
          <input :value="link" :data-link="link" readonly spellcheck="false" data-testid="publish-link" @focus="($event.target as HTMLInputElement).select()">
          <button type="button" data-testid="publish-copy" @click="copy(link)">{{ copied === link ? S.copied : S.copy }}</button>
          <button v-if="canShare(link)" type="button" data-testid="publish-share" @click="share(link)">{{ S.share }}</button>
          <button v-if="opener" type="button" data-testid="publish-open" @click="open(link)">{{ S.open }}</button>
        </div>
        <p class="naming-hint" data-testid="publish-as-of">
          {{ S.asOf(when(page.at), page.by) }}
          <span :class="{ 'publish-behind': behind(page) }">{{ behind(page) ? S.behind(page.changes) : S.upToDate }}</span>
        </p>
        <!-- Several pages (rare): each its own buttons; one page has them at the foot. -->
        <div v-if="info.may && pages.length > 1 && unpublishing !== page.id" class="publish-actions">
          <button v-if="behind(page)" type="button" class="primary" :disabled="busy" data-testid="publish-update" @click="update(page.id)">{{ S.update }}</button>
          <button type="button" class="publish-unpublish" :disabled="busy" data-testid="publish-unpublish" @click="unpublishing = page.id">{{ S.unpublish }}</button>
        </div>
      </section>
    </template>
    <p v-if="error" class="naming-error" role="alert" data-testid="publish-error">{{ error }}</p>
    <div v-if="unpublishing" class="publish-sure">
      <p class="naming-hint">{{ S.unpublishSure }}</p>
      <div class="modal-actions">
        <button type="button" @click="unpublishing = null">{{ S.cancel }}</button>
        <button type="button" class="primary danger" :disabled="busy" data-testid="publish-unpublish-sure" @click="unpublish(unpublishing)">{{ S.unpublish }}</button>
      </div>
    </div>
    <div v-else class="modal-actions">
      <button v-if="info?.may && only" type="button" class="publish-unpublish" :disabled="busy" data-testid="publish-unpublish" @click="unpublishing = only.id">{{ S.unpublish }}</button>
      <button type="button" @click="surface.close()">{{ pages.length ? S.done : S.cancel }}</button>
      <button v-if="info?.may && only && behind(only)" type="button" class="primary" :disabled="busy" data-testid="publish-update" @click="update(only.id)">{{ S.update }}</button>
      <button v-if="info?.may && !pages.length" type="button" class="primary" :disabled="busy" data-testid="publish-publish" @click="publish">{{ S.publish }}</button>
    </div>
  </div>
</template>

<style scoped>
.publish { display: grid; gap: var(--sp-12); padding: var(--sp-20) var(--sp-22); width: min(460px, 92vw); box-sizing: border-box; }
.publish-head { display: grid; gap: var(--sp-2); min-width: 0; }
.publish-head h2 { margin: 0; }
.publish-name { margin: 0; color: var(--muted); font-size: var(--fs-13); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.publish-page { display: grid; gap: var(--sp-6); }
.publish-link { display: flex; gap: var(--sp-6); align-items: center; }
.publish-link input { flex: 1; min-width: 0; align-self: stretch; font: 12.5px var(--mono); color: var(--text); background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-6); padding: var(--sp-5) var(--sp-8); text-overflow: ellipsis; }
.publish-behind { color: var(--text); }
.publish-actions { display: flex; gap: var(--sp-6); flex-wrap: wrap; align-items: center; }
.publish-sure { display: grid; gap: var(--sp-8); }
.publish-sure .modal-actions { margin-top: 0; }
.modal-actions .publish-unpublish { margin-right: auto; }
.publish-unpublish { color: var(--warn); }
</style>
