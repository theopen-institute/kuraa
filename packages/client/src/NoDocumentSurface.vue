<script setup lang="ts">
// A document's tab with no surface in use that opens it (0423 §2, step 4: the editor a component, which may be off, or
// not offered by an older host): says so, with Open elsewhere (0301's button) and the way to Settings › Components.
import type { Platform } from '@kuraa-writer/feature-kit/platform';
import type { HostApi } from './api.js';
import { S } from './strings.js';
import OpenElsewhere from './OpenElsewhere.vue';

defineProps<{
  /** What is said: no editor opens documents of this type, or none shows its past versions. */
  text: string;
  api: HostApi;
  path: string;
  opensFiles: boolean;
  platform: Platform;
}>();
const emit = defineEmits<{ settings: [] }>();
</script>

<template>
  <div class="no-document-surface" data-testid="no-editor">
    <p class="muted">{{ text }}</p>
    <OpenElsewhere :api="api" :path="path" :opens-files="opensFiles" :platform="platform" />
    <button type="button" :title="S.app.noEditorSettingsTip" data-testid="no-editor-settings" @click="emit('settings')">{{ S.app.noEditorSettings }}</button>
  </div>
</template>

<style scoped>
.no-document-surface { margin: auto; display: grid; justify-items: center; gap: var(--sp-8); text-align: center; }
.no-document-surface > p { margin: 0; max-width: 40ch; }
.no-document-surface :deep(.open-elsewhere) { margin: 0; }
</style>
