<script setup lang="ts">
// The theme editor's window (1008): a component's editor (ThemeEditorMount), opened by Edit… in Settings › You › Theme,
// over Settings and apart from it, so that You holds nothing a component draws. The editor saves as the theme changes
// (0405), so Done, Escape, the × and a click outside only close it; while it has changes it could not keep (0557), the
// first of them says why, beside Discard changes. A mouse's back button and a phone's swipe close it too (`data-back`).
//
// Put in the page's body: in Settings it would be hidden with the section it was opened from, were another section
// shown meanwhile (a link followed), and a modal window that is hidden leaves the page answering nothing.
import { computed, ref } from 'vue';
import type { ThemeEditorPanel } from '@kuraa-writer/page-kit';
import ModalDialog from './ModalDialog.vue';
import ThemeEditorMount from './ThemeEditorMount.vue';
import { S } from './strings.js';
import type { EditStart } from './theme.js';

defineProps<{ editor: { id: string; panel: ThemeEditorPanel }; start: EditStart }>();
const emit = defineEmits<{ done: [] }>();

/** Changes the editor could not keep, and why; null while it has none. */
const unsaved = ref<string | null>(null);
/** Closing was refused for them: why is said, as long as it is so. */
const refused = ref(false);
const why = computed(() => (refused.value ? unsaved.value : null));

function close() {
  if (unsaved.value) refused.value = true;
  else emit('done');
}
</script>

<template>
  <Teleport to="body">
    <ModalDialog labelledby="theme-window-title" @escape="close" @backdrop="close">
      <div class="modal preferences theme-window" data-testid="theme-window">
        <h2 id="theme-window-title">{{ editor.panel.label }}</h2>
        <div class="settings-content">
          <ThemeEditorMount :editor="editor" :start="start" @done="emit('done')" @unsaved="(w) => (unsaved = w)" />
        </div>
        <button type="button" class="settings-x" data-back :title="S.common.close" :aria-label="S.common.close" data-testid="theme-window-x" @click="close">×</button>
        <div :class="['modal-actions', { waiting: why }]">
          <p v-if="why" class="pref-note theme-unsaved" role="alert" data-testid="theme-unsaved">{{ S.preferences.themeUnsaved(why) }}</p>
          <button v-if="why" type="button" data-testid="theme-discard" @click="emit('done')">{{ S.preferences.discard }}</button>
          <button type="button" class="primary" data-back data-testid="theme-window-done" @click="close">{{ S.common.done }}</button>
        </div>
      </div>
    </ModalDialog>
  </Teleport>
</template>
