<script setup lang="ts">
// Your changes that were not kept lately (1084), from the bar over the page: each file, with a way to them. One that is
// here is opened, where its own bar shows them (AccessBar.vue); one that is not (never taken in, or deleted since) is
// saved as a copy, from the history.
import { ref, shallowRef } from 'vue';
import type { HostApi, NotKeptFile } from './api.js';
import type { Platform } from '@kuraa-writer/platform-kit';
import { S } from './strings.js';
import { vFocus } from './vue.js';
import ErrorBanner from './ErrorBanner.vue';
import ModalDialog from './ModalDialog.vue';
import { webSave } from './webPlatform.js';

const props = defineProps<{ api: HostApi; files: NotKeptFile[]; platform?: Platform }>();
/** `open`: a file here, to be opened; `saved`: a copy of one that is not has been saved. */
const emit = defineEmits<{ close: []; open: [path: string]; saved: [file: NotKeptFile] }>();

const busy = ref(false);
const error = shallowRef<unknown>(null);
async function save(f: NotKeptFile) {
  busy.value = true;
  error.value = null;
  try {
    const data = await props.api.bytesAt(f.commits[0]!, f.file);
    await (props.platform?.get('save') ?? webSave).save({ name: f.file.slice(f.file.lastIndexOf('/') + 1), data });
    emit('saved', f);
  } catch (e) {
    error.value = e;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <ModalDialog labelledby="not-kept-title" @escape="emit('close')" @backdrop="emit('close')">
    <div class="modal" data-testid="not-kept">
      <h2 id="not-kept-title">{{ S.notKept.heading }}</h2>
      <ul class="not-kept-list">
        <li v-for="f in files" :key="f.path" class="not-kept-file" data-testid="not-kept-file">
          <span class="not-kept-what">
            <span class="not-kept-name">{{ f.path }}</span>
            <span class="not-kept-date">{{ S.versions.date(f.date) }}</span>
          </span>
          <button v-if="f.here" type="button" data-testid="not-kept-open" @click="emit('open', f.path)">{{ S.common.open }}</button>
          <button v-else type="button" :disabled="busy" data-testid="not-kept-save" @click="save(f)">{{ S.notKept.save }}</button>
        </li>
      </ul>
      <ErrorBanner v-if="error" :error="error" inline />
      <div class="modal-actions">
        <button v-focus type="button" class="primary" data-testid="not-kept-close" @click="emit('close')">{{ S.common.close }}</button>
      </div>
    </div>
  </ModalDialog>
</template>

<style scoped>
.not-kept-list { list-style: none; margin: 0 0 var(--sp-12); padding: 0; max-height: 40vh; overflow: auto; }
.not-kept-file { display: flex; gap: var(--sp-12); align-items: center; padding: var(--sp-4) 0; border-bottom: 1px solid var(--border); }
/* The name whole, on as many lines as it needs, and its date under it. */
.not-kept-what { display: flex; flex: 1; flex-direction: column; min-width: 0; }
.not-kept-name { overflow-wrap: anywhere; }
.not-kept-date { color: var(--muted); font-size: var(--fs-12); }
.not-kept-file button { flex: none; }
</style>
