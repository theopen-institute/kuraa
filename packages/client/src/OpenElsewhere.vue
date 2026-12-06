<script setup lang="ts">
// A file of a kind Kuraa does not open (0301): its pane empty but for one button that opens it in this computer's
// own app for its kind, where the host is on this computer (`opensFiles`); else offers it to the device's other apps
// where the device can (0369: an iPhone's Open In…); else saves it. One that would run as a program when opened is
// shown in its folder instead (the host says which: open-files.ts).
import { ref, watch } from 'vue';
import type { Platform } from '@kuraa-writer/feature-kit/platform';
import type { HostApi } from './api.js';
import { isMac, isWindows } from './keys.js';
import { S } from './strings.js';

const props = defineProps<{ api: HostApi; path: string; opensFiles: boolean; platform: Platform }>();

/**
 * How the button opens it: in its app (the host's), its folder shown, offered to the device's other apps
 * (`elsewhere`), or saved (`download`); null until the host has said.
 */
const how = ref<'app' | 'folder' | 'elsewhere' | 'download' | null>(null);
const error = ref<string | null>(null);
const busy = ref(false);
const name = () => props.path.slice(props.path.lastIndexOf('/') + 1);

/** Where the host does not open files: the device's other apps, where it can offer them one; else saved. */
const notByHost = () => (props.platform.get('open')?.file ? 'elsewhere' : 'download');

watch(() => [props.api, props.path, props.opensFiles, props.platform] as const, ([api, path, opens]) => {
  error.value = null;
  if (!opens) {
    how.value = notByHost();
    return;
  }
  how.value = null;
  api.openFileHow(path).then(
    (r) => path === props.path && (how.value = r.how),
    // Asked of a host that does not open files after all: as where it opens none.
    () => path === props.path && (how.value = notByHost()),
  );
}, { immediate: true });

const label = () => (how.value === 'app' ? S.openElsewhere.open : how.value === 'folder' ? S.openElsewhere.showIn(isMac() ? 'Finder' : isWindows() ? 'File Explorer' : null) : how.value === 'elsewhere' ? S.openElsewhere.openIn : S.openElsewhere.download);
const tip = () => (how.value === 'app' ? S.openElsewhere.openTip(name()) : how.value === 'folder' ? S.openElsewhere.runsTip(name()) : how.value === 'elsewhere' ? S.openElsewhere.openInTip(name()) : S.openElsewhere.downloadTip(name()));

async function go() {
  if (busy.value || !how.value) return;
  busy.value = true;
  error.value = null;
  try {
    const offer = props.platform.get('open')?.file;
    if (how.value === 'elsewhere' && offer) await offer({ name: name(), data: await props.api.rawFile(props.path) });
    else if (how.value === 'download' || how.value === 'elsewhere') await props.platform.get('save')?.save({ name: name(), data: await props.api.rawFile(props.path) });
    else await props.api.openFile(props.path);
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
