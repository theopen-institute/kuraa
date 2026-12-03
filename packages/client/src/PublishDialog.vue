<script setup lang="ts">
// A document's pages published (0268), from its ⋯ menu: Publish makes a page of it, as it is now, for anyone with
// its link, served by the workspace's servers with a web address. A page stays as it was published (a snapshot):
// it says how far the document has moved on since, and Update the published page shows it as it is now, at the same
// link. Unpublish takes the page away for good. Whoever may say who reads the file may do each; anyone else is told
// why not, and sees the links.
import { computed, onMounted, ref, shallowRef } from 'vue';
import type { HostApi, PublicationsInfo } from './api.js';
import { S } from './strings.js';
import ErrorBanner from './ErrorBanner.vue';
import ModalDialog from './ModalDialog.vue';

const props = defineProps<{ api: HostApi; path: string; name: string }>();
const emit = defineEmits<{ close: []; done: [what: string] }>();

const info = shallowRef<PublicationsInfo | null>(null);
const busy = ref(false);
const error = shallowRef<unknown>(null);
const copied = ref<string | null>(null);
/** The page whose Unpublish was pressed: asked again before it is done. */
const unpublishing = ref<string | null>(null);

onMounted(async () => {
  try {
    info.value = await props.api.publications(props.path);
  } catch (e) {
    error.value = e;
  }
});

const pages = computed(() => info.value?.pages ?? []);
const when = (ms: number | null) => (ms ? new Date(ms).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '');

async function act(fn: () => Promise<PublicationsInfo>, said: string) {
  busy.value = true;
  error.value = null;
  try {
    info.value = await fn();
    unpublishing.value = null;
    emit('done', said);
  } catch (e) {
    error.value = e;
  } finally {
    busy.value = false;
  }
}

const publish = () => act(() => props.api.publish(props.path), S.publish.publishedNotice);
const update = (id: string) => act(() => props.api.publish(props.path, id), S.publish.updatedNotice);
const unpublish = (id: string) => act(() => props.api.unpublish(props.path, id), S.publish.unpublishedNotice);

/** In the browser (the desktop app's own opens it there too). */
const open = (link: string) => window.open(link, '_blank', 'noopener');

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
  <ModalDialog labelledby="publish-title" @escape="emit('close')" @backdrop="emit('close')">
    <div class="modal naming publish" data-testid="publish-dialog">
      <h2 id="publish-title">{{ S.publish.title(name) }}</h2>
      <p class="naming-hint">{{ S.publish.about }}</p>
      <template v-if="info">
        <p v-if="!info.may && info.why" class="naming-hint" data-testid="publish-why">{{ info.why }}</p>
        <p v-else-if="info.inSpace" class="naming-hint warn" data-testid="publish-space">{{ S.publish.fromSpace }}</p>
        <section v-for="page in pages" :key="page.id" class="publish-page" :data-testid="`page:${page.id}`">
          <h3>{{ S.publish.published }}</h3>
          <div v-for="link in page.links" :key="link" class="publish-link">
            <input :value="link" :data-link="link" readonly spellcheck="false" data-testid="publish-link" @focus="($event.target as HTMLInputElement).select()">
            <button type="button" data-testid="publish-copy" @click="copy(link)">{{ copied === link ? S.publish.copied : S.publish.copy }}</button>
            <button type="button" data-testid="publish-open" @click="open(link)">{{ S.publish.open }}</button>
          </div>
          <p class="naming-hint" data-testid="publish-as-of">
            {{ S.publish.asOf(when(page.at), page.by) }}
            {{ page.changed || page.changes ? S.publish.behind(page.changes) : S.publish.upToDate }}
          </p>
          <div v-if="info.may" class="publish-actions">
            <button v-if="page.changed || page.changes" type="button" class="primary" :disabled="busy" data-testid="publish-update" @click="update(page.id)">{{ S.publish.update }}</button>
            <button v-if="unpublishing !== page.id" type="button" class="danger" :disabled="busy" data-testid="publish-unpublish" @click="unpublishing = page.id">{{ S.publish.unpublish }}</button>
          </div>
          <div v-if="unpublishing === page.id" class="publish-sure">
            <p class="naming-hint">{{ S.publish.unpublishSure }}</p>
            <button type="button" @click="unpublishing = null">{{ S.common.cancel }}</button>
            <button type="button" class="danger" :disabled="busy" data-testid="publish-unpublish-sure" @click="unpublish(page.id)">{{ S.publish.unpublish }}</button>
          </div>
        </section>
      </template>
      <ErrorBanner v-if="error" :error="error" inline class="naming-error" />
      <div class="modal-actions">
        <button type="button" @click="emit('close')">{{ pages.length ? S.publish.done : S.common.cancel }}</button>
        <button v-if="info?.may && !pages.length" type="button" class="primary" :disabled="busy" data-testid="publish-publish" @click="publish">{{ S.publish.publish }}</button>
      </div>
    </div>
  </ModalDialog>
</template>

<style scoped>
.publish-page { margin: 12px 0; }
.publish-page h3 { font-size: 0.95em; margin: 0 0 6px; }
.publish-link { display: flex; gap: var(--sp-6); align-items: center; margin-bottom: 6px; }
.publish-link input { flex: 1; min-width: 0; font-family: var(--mono, ui-monospace, monospace); font-size: 0.9em; }
.publish-actions, .publish-sure { display: flex; gap: var(--sp-6); flex-wrap: wrap; align-items: center; margin-top: 6px; }
.publish-sure p { flex-basis: 100%; margin: 0; }
</style>
