<script setup lang="ts">
// The open document's pages published (0268), from its ⋯ menu (Publish's since 0328), or a folder's, as a book, from
// its menu in the file list (1159: the surface's `arg`). Publish makes a page of it, as
// it is now, for anyone with its link, served by the workspace's servers with a web address. A page stays as it was
// published (a snapshot): it says how far the document has moved on since, and Update page shows it as
// it is now, at the same link. Unpublish takes the page away for good. Whoever may say who reads the file may do each;
// anyone else is told why not (the core's word: CoreHost.publications), and sees the links.
import { computed, onMounted, ref, shallowRef } from 'vue';
import { KURAA_PUBLICATIONS, type PageContext, type Publications, type PublishedPage, type SurfaceFrame } from '@kuraa-writer/page-kit';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; surface: SurfaceFrame }>();
const ctx = props.ctx;
const publications = ctx.service(KURAA_PUBLICATIONS);

/** What it was opened on: a folder, or the document open then. */
const arg = props.surface.arg();
const path = typeof arg === 'string' ? arg : props.surface.document?.path() ?? '';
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
  <div class="publish-dialog" data-testid="publish-dialog">
    <header class="publish-head">
      <h2 id="publish-title">{{ S.label }}</h2>
      <p class="publish-name" :title="name">{{ name }}</p>
    </header>
    <p v-if="!pages.length" class="publish-hint">{{ S.about }}</p>
    <template v-if="info">
      <p v-if="!info.may && info.why" class="publish-hint" data-testid="publish-why">{{ info.why }}</p>
      <p v-else-if="info.inSpace" class="publish-hint warn" data-testid="publish-space">{{ S.fromSpace }}</p>
      <section v-for="page in pages" :key="page.id" class="publish-page" :data-testid="`page:${page.id}`">
        <div v-for="link in page.links" :key="link" class="publish-link">
          <input :value="link" :data-link="link" readonly spellcheck="false" data-testid="publish-link" @focus="($event.target as HTMLInputElement).select()">
          <button type="button" data-testid="publish-copy" @click="copy(link)">{{ copied === link ? S.copied : S.copy }}</button>
          <button v-if="canShare(link)" type="button" data-testid="publish-share" @click="share(link)">{{ S.share }}</button>
          <button v-if="opener" type="button" data-testid="publish-open" @click="open(link)">{{ S.open }}</button>
        </div>
        <p class="publish-hint" data-testid="publish-as-of">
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
    <p v-if="error" class="publish-error" role="alert" data-testid="publish-error">{{ error }}</p>
    <div v-if="unpublishing" class="publish-sure">
      <p class="publish-hint">{{ S.unpublishSure }}</p>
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
