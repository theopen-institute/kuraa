<script setup lang="ts">
// An update's release notes, in the app (0262): from the notice that says an update is ready, its notes as the release
// has them (releaseNotes.ts makes them safe to show), and with them those of each release since the version running,
// newest first, each under its version (0296). Their links, and the releases' pages, open in the browser.
import { computed } from 'vue';
import { linkClicked, releaseNotesHtml } from './releaseNotes.js';
import type { ReleaseNotes } from './shell.js';
import { S } from './strings.js';
import { vFocus } from './vue.js';
import ModalDialog from './ModalDialog.vue';

const props = defineProps<{
  /** The update's notes and those of the releases before it since the version running, newest first: at least one. */
  releases: ReleaseNotes[];
  /** Restart now, where the app can. */
  restart?: () => void;
}>();
const emit = defineEmits<{ close: [] }>();

const shown = computed(() => props.releases.map((r) => ({ ...r, html: releaseNotesHtml(r.text) })));
const newest = computed(() => props.releases[0]!);
const several = computed(() => props.releases.length > 1);
const title = computed(() => (several.value ? S.app.releaseNotesTitleSince(props.releases.at(-1)!.version, newest.value.version) : S.app.releaseNotesTitle(newest.value.version)));
const open = (url: string) => void window.open(url, '_blank', 'noopener');
function onClick(e: MouseEvent) {
  const url = linkClicked(e);
  if (url) open(url);
}
</script>

<template>
  <ModalDialog labelledby="release-notes-title" @escape="emit('close')" @backdrop="emit('close')">
    <div class="modal release-notes" data-testid="release-notes">
      <h2 id="release-notes-title">{{ title }}</h2>
      <div class="release-notes-body" tabindex="0" @click="onClick">
        <section v-for="r in shown" :key="r.version" class="release-notes-release" :data-version="r.version">
          <h2 v-if="several" class="release-notes-version">
            <a v-if="r.url" :href="r.url">{{ S.app.releaseNotesVersion(r.version) }}</a>
            <template v-else>{{ S.app.releaseNotesVersion(r.version) }}</template>
          </h2>
          <!-- eslint-disable-next-line vue/no-v-html -- releaseNotesHtml: no HTML of the notes' own, no images, https links alone -->
          <div v-html="r.html" />
        </section>
      </div>
      <div class="modal-actions">
        <button v-if="newest.url" type="button" class="release-notes-page" data-testid="release-notes-page" @click="open(newest.url)">{{ S.app.releaseNotesPage }}</button>
        <button v-if="restart" type="button" data-testid="release-notes-restart" @click="restart">{{ S.app.restartToUpdate }}</button>
        <button v-focus type="button" class="primary" @click="emit('close')">{{ S.common.close }}</button>
      </div>
    </div>
  </ModalDialog>
</template>
