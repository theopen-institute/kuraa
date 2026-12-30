<script setup lang="ts">
// The open workspace's folders linked to a tablet's (0465), a card in Settings › Workspace as its linked sites are
// (1086): each one's place, the tablet's folder it follows, how it stands, and Unlink, its documents kept. Linked in the
// Tablets view, where the tablet's folders are. Left out while there is none.
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import type { PageContext } from '@kuraa-writer/page-kit';
import type { FolderLinkView } from './contract.js';
import { FOLDER_LINKS, FOLDER_UNLINK } from './routes.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; show?: (on: boolean) => void }>();

const links = shallowRef<FolderLinkView[]>([]);
const failed = ref<string | null>(null);
const busy = ref(false);
const said = (e: unknown) => (e instanceof Error ? e.message : String(e));

async function load() {
  try {
    links.value = (await props.ctx.route(FOLDER_LINKS)).links;
    failed.value = null;
  } catch (e) {
    failed.value = said(e);
  }
  props.show?.(links.value.length > 0);
}
let stop: (() => void) | null = null;
onMounted(() => {
  void load();
  // How they stand changed, or one was linked on another device.
  stop = props.ctx.onMessage(() => void load());
});
onBeforeUnmount(() => stop?.());

function standing(l: FolderLinkView): string {
  if (l.state === 'in-step') return S.linkStates['in-step'](l.documents);
  if (l.state === 'filling') return S.linkStates.filling(l.documents, l.waiting);
  if (l.state === 'elsewhere') return S.linkStates.elsewhere(l.by?.name ?? null);
  return S.linkStates[l.state];
}

async function unlink(l: FolderLinkView) {
  if (busy.value || !(await props.ctx.window.confirm(S.unlinkFolderAsk(l.path), S.unlinkFolder, true))) return;
  busy.value = true;
  try {
    await props.ctx.route(FOLDER_UNLINK, { body: { path: l.path } });
    await load();
  } catch (e) {
    failed.value = said(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="devices-settings" data-testid="devices-folder-links">
    <p v-if="failed" class="devices-settings-problem" role="alert">{{ failed }}</p>
    <div v-for="l in links" :key="l.path" class="devices-folder-link" :data-testid="`devices-folder-link:${l.path}`">
      <div><strong>{{ l.path }}/</strong> · {{ S.linkedFrom(l.name || null, l.device.label) }}</div>
      <div class="devices-settings-note">{{ standing(l) }}<template v-for="w in l.why" :key="w">{{ ' ' }}{{ w }}</template></div>
      <div class="menu-actions">
        <button type="button" class="danger" :disabled="busy" :title="S.unlinkFolderTitle(l.path)" data-testid="devices-folder-unlink" @click="unlink(l)">{{ S.unlinkFolder }}</button>
      </div>
    </div>
  </div>
</template>
