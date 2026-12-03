<script setup lang="ts">
// A file of a kind Kuraa does not open (0301): its pane empty but for one button that opens it in this computer's
// own app for its kind, where the host is on this computer (`opensFiles`), else downloads it. One that would run as
// a program when opened is shown in its folder instead (the host says which: open-files.ts).
import { ref, watch } from 'vue';
import type { HostApi } from './api.js';
import { isMac, isWindows } from './keys.js';
import { S } from './strings.js';

const props = defineProps<{ api: HostApi; path: string; opensFiles: boolean }>();

/** How the button opens it: in its app, its folder shown, or a download; null until the host has said. */
const how = ref<'app' | 'folder' | 'download' | null>(null);
const error = ref<string | null>(null);
const busy = ref(false);
const name = () => props.path.slice(props.path.lastIndexOf('/') + 1);

watch(() => [props.api, props.path, props.opensFiles] as const, ([api, path, opens]) => {
  error.value = null;
  if (!opens) {
    how.value = 'download';
    return;
  }
  how.value = null;
  api.openFileHow(path).then(
    (r) => path === props.path && (how.value = r.how),
    // Asked of a host that does not open files after all: downloaded.
    () => path === props.path && (how.value = 'download'),
  );
}, { immediate: true });

const label = () => (how.value === 'app' ? S.openElsewhere.open : how.value === 'folder' ? S.openElsewhere.showIn(isMac() ? 'Finder' : isWindows() ? 'File Explorer' : null) : S.openElsewhere.download);
const tip = () => (how.value === 'app' ? S.openElsewhere.openTip(name()) : how.value === 'folder' ? S.openElsewhere.runsTip(name()) : S.openElsewhere.downloadTip(name()));

async function go() {
  if (busy.value || !how.value) return;
  busy.value = true;
  error.value = null;
  try {
    if (how.value === 'download') {
      const url = URL.createObjectURL(await props.api.rawFile(props.path));
      const a = document.createElement('a');
      a.href = url;
      a.download = name();
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } else await props.api.openFile(props.path);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="open-elsewhere" data-testid="open-elsewhere">
    <button type="button" :disabled="!how || busy" :title="how ? tip() : undefined" data-testid="open-elsewhere-button" :data-how="how ?? undefined" @click="go">{{ how ? label() : S.openElsewhere.open }}</button>
    <p v-if="error" class="open-elsewhere-error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.open-elsewhere { margin: auto; display: grid; justify-items: center; gap: var(--sp-8); }
.open-elsewhere-error { margin: 0; max-width: 40ch; color: var(--warn); text-align: center; }
</style>
