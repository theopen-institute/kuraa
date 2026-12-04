<script setup lang="ts">
// The open document's pages published (0268), from its ⋯ menu (Publish's since 0328): Publish makes a page of it, as
// it is now, for anyone with its link, served by the workspace's servers with a web address. A page stays as it was
// published (a snapshot): it says how far the document has moved on since, and Update the published page shows it as
// it is now, at the same link. Unpublish takes the page away for good. Whoever may say who reads the file may do each;
// anyone else is told why not (the core's word: CoreHost.publications), and sees the links.
import { computed, onMounted, ref, shallowRef } from 'vue';
import type { FeaturePanelContext, Publications } from '@kuraa/feature-kit/client';
import { S } from './strings.js';

const props = defineProps<{ ctx: FeaturePanelContext }>();
const ctx = props.ctx;

/** The document it was opened on: the open one then. */
const path = ctx.path() ?? '';
const file = ctx.files().find((f) => f.path === path);
const name = file?.title || path.slice(path.lastIndexOf('/') + 1);

const info = shallowRef<Publications | null>(null);
const busy = ref(false);
const error = ref<string | null>(null);
const copied = ref<string | null>(null);
/** The page whose Unpublish was pressed: asked again before it is done. */
const unpublishing = ref<string | null>(null);

onMounted(async () => {
  try {
    info.value = await ctx.host.publications.list(path);
  } catch (e) {
    error.value = ctx.explain(e).text;
  }
});

const pages = computed(() => info.value?.pages ?? []);
const when = (ms: number | null) => (ms ? new Date(ms).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '');

async function act(fn: () => Promise<Publications>, said: string) {
  busy.value = true;
  ctx.holdOpen(true);
  error.value = null;
  try {
    info.value = await fn();
    unpublishing.value = null;
    ctx.notify(said);
  } catch (e) {
    error.value = ctx.explain(e).text;
  } finally {
    busy.value = false;
    ctx.holdOpen(false);
  }
}

const publish = () => act(() => ctx.host.publications.publish(path), S.publishedNotice);
const update = (id: string) => act(() => ctx.host.publications.publish(path, id), S.updatedNotice);
const unpublish = (id: string) => act(() => ctx.host.publications.unpublish(path, id), S.unpublishedNotice);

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
  <div class="naming publish" data-testid="publish-dialog">
    <h2 id="publish-title">{{ S.title(name) }}</h2>
    <p class="naming-hint">{{ S.about }}</p>
    <template v-if="info">
      <p v-if="!info.may && info.why" class="naming-hint" data-testid="publish-why">{{ info.why }}</p>
      <p v-else-if="info.inSpace" class="naming-hint warn" data-testid="publish-space">{{ S.fromSpace }}</p>
      <section v-for="page in pages" :key="page.id" class="publish-page" :data-testid="`page:${page.id}`">
        <h3>{{ S.published }}</h3>
        <div v-for="link in page.links" :key="link" class="publish-link">
          <input :value="link" :data-link="link" readonly spellcheck="false" data-testid="publish-link" @focus="($event.target as HTMLInputElement).select()">
          <button type="button" data-testid="publish-copy" @click="copy(link)">{{ copied === link ? S.copied : S.copy }}</button>
          <button v-if="canShare(link)" type="button" data-testid="publish-share" @click="share(link)">{{ S.share }}</button>
          <button v-if="opener" type="button" data-testid="publish-open" @click="open(link)">{{ S.open }}</button>
        </div>
        <p class="naming-hint" data-testid="publish-as-of">
          {{ S.asOf(when(page.at), page.by) }}
          {{ page.changed || page.changes ? S.behind(page.changes) : S.upToDate }}
        </p>
        <div v-if="info.may" class="publish-actions">
          <button v-if="page.changed || page.changes" type="button" class="primary" :disabled="busy" data-testid="publish-update" @click="update(page.id)">{{ S.update }}</button>
          <button v-if="unpublishing !== page.id" type="button" class="danger" :disabled="busy" data-testid="publish-unpublish" @click="unpublishing = page.id">{{ S.unpublish }}</button>
        </div>
        <div v-if="unpublishing === page.id" class="publish-sure">
          <p class="naming-hint">{{ S.unpublishSure }}</p>
          <button type="button" @click="unpublishing = null">{{ S.cancel }}</button>
          <button type="button" class="danger" :disabled="busy" data-testid="publish-unpublish-sure" @click="unpublish(page.id)">{{ S.unpublish }}</button>
        </div>
      </section>
    </template>
    <p v-if="error" class="naming-error" role="alert" data-testid="publish-error">{{ error }}</p>
    <div class="modal-actions">
      <button type="button" @click="ctx.close()">{{ pages.length ? S.done : S.cancel }}</button>
      <button v-if="info?.may && !pages.length" type="button" class="primary" :disabled="busy" data-testid="publish-publish" @click="publish">{{ S.publish }}</button>
    </div>
  </div>
</template>

<style scoped>
.publish-page { margin: 12px 0; }
.publish-page h3 { font-size: 0.95em; margin: 0 0 6px; }
.publish-link { display: flex; gap: var(--sp-6); align-items: center; margin-bottom: 6px; }
.publish-link input { flex: 1; min-width: 0; font-family: var(--mono, ui-monospace, monospace); font-size: 0.9em; }
.publish-actions, .publish-sure { display: flex; gap: var(--sp-6); flex-wrap: wrap; align-items: center; margin-top: 6px; }
.publish-sure p { flex-basis: 100%; margin: 0; }
</style>
