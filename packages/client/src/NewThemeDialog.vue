<script setup lang="ts">
// New theme… in Settings › You › Theme (0212): a theme begun under a name, in a component's theme editor, or one
// opened from a file (a theme saved as one: its theme.json, or a .zip with its fonts). With no theme editor on, the
// file alone.
import { ref } from 'vue';
import type { ThemeEditorPanel } from '@kuraa-writer/page-kit';
import ModalDialog from './ModalDialog.vue';
import { S } from './strings.js';
import { vFocus } from './vue.js';

type Editor = { id: string; panel: ThemeEditorPanel };
const props = defineProps<{ editors: Editor[] }>();
const emit = defineEmits<{ create: [editor: Editor, name: string]; file: []; cancel: [] }>();

const name = ref(S.theme.newLabel);

function create(editor: Editor | undefined = props.editors[0]): void {
  if (editor) emit('create', editor, name.value.replace(/\s+/g, ' ').trim() || S.theme.newLabel);
}
/** Named by the editor where there are several. */
const createLabel = (editor: Editor) => (props.editors.length > 1 ? `${S.common.create} (${editor.panel.label})` : S.common.create);
</script>

<template>
  <ModalDialog labelledby="new-theme-title" @escape="emit('cancel')" @backdrop="emit('cancel')">
    <form class="modal naming" data-testid="new-theme" @submit.prevent="create()">
      <h2 id="new-theme-title">{{ S.theme.newTitle }}</h2>
      <label v-if="editors.length" class="field">
        <span>{{ S.theme.newName }}</span>
        <input v-model="name" v-focus name="name" autocomplete="off" data-testid="theme-new-name">
      </label>
      <p class="new-theme-file">
        <span v-if="editors.length">{{ S.theme.orFile }}</span>
        <button type="button" data-testid="theme-new-file" @click="emit('file')">{{ S.theme.fromFile }}</button>
      </p>
      <div class="modal-actions">
        <button type="button" @click="emit('cancel')">{{ S.common.cancel }}</button>
        <button v-for="(e, n) in editors" :key="e.id" :type="n === 0 ? 'submit' : 'button'" :class="{ primary: n === 0 }" :data-testid="n === 0 ? 'theme-new-create' : `theme-new-create-${e.id}`" @click.prevent="create(e)">{{ createLabel(e) }}</button>
      </div>
    </form>
  </ModalDialog>
</template>

<style scoped>
.new-theme-file { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-8); margin: 0; font-size: var(--fs-13); color: var(--muted); }
</style>
