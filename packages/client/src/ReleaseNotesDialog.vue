<script setup lang="ts">
// An update's release notes, in the app (0262): from the notice that says an update is ready, its notes as the release
// has them (releaseNotes.ts makes them safe to show). Their links, and the release's page, open in the browser.
import { computed } from 'vue';
import { linkClicked, releaseNotesHtml } from './releaseNotes.js';
import { S } from './strings.js';
import { vFocus } from './vue.js';
import ModalDialog from './ModalDialog.vue';

const props = defineProps<{
  version: string;
  /** The notes, Markdown. */
  text: string;
  /** The release's page, if it has one. */
  url: string | null;
  /** Restart now, where the app can. */
  restart?: () => void;
}>();
const emit = defineEmits<{ close: [] }>();

const html = computed(() => releaseNotesHtml(props.text));
const open = (url: string) => void window.open(url, '_blank', 'noopener');
function onClick(e: MouseEvent) {
  const url = linkClicked(e);
  if (url) open(url);
}
</script>

<template>
  <ModalDialog labelledby="release-notes-title" @escape="emit('close')" @backdrop="emit('close')">
    <div class="modal release-notes" data-testid="release-notes">
      <h2 id="release-notes-title">{{ S.app.releaseNotesTitle(version) }}</h2>
      <!-- eslint-disable-next-line vue/no-v-html -- releaseNotesHtml: no HTML of the notes' own, no images, https links alone -->
      <div class="release-notes-body" tabindex="0" @click="onClick" v-html="html" />
      <div class="modal-actions">
        <button v-if="url" type="button" class="release-notes-page" data-testid="release-notes-page" @click="open(url)">{{ S.app.releaseNotesPage }}</button>
        <button v-if="restart" type="button" data-testid="release-notes-restart" @click="restart">{{ S.app.restartToUpdate }}</button>
        <button v-focus type="button" class="primary" @click="emit('close')">{{ S.common.close }}</button>
      </div>
    </div>
  </ModalDialog>
</template>
