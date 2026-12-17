<script setup lang="ts">
// Your token for an online copy's site (decision 0285), under the copy in its subpanel: the credential its component
// keeps by site (0298), in the row every credential has. Shown only where the host keeps its person's credentials.
import { onBeforeUnmount, onMounted, shallowRef } from 'vue';
import type { CredentialView, HostApi } from './api.js';
import CredentialRow from './CredentialRow.vue';
import { CREDENTIALS_CHANGED } from './workspaceFiles.js';

const props = defineProps<{ api: HostApi; /** The online copy's address (https). */ url: string }>();

const view = shallowRef<CredentialView | null>(null);
const canConnect = shallowRef(false);
const onServer = shallowRef(false);

async function load() {
  const r = await props.api.credentials(props.url).catch(() => null);
  canConnect.value = !!r?.canConnect;
  onServer.value = !!r?.onServer;
  // Not here (the host keeps no person's credentials): nothing shown.
  // By its name for this address's site (`online/<site>`): one token serves every backup there, whichever kind. Not by
  // component: the host names a backup's credential by its feature (`sync-git`), the backup by its kind
  // (`sync-git.git`), and matching the two hid the row everywhere, leaving no place to give a token.
  view.value = r?.credentials.find((c) => c.kind === 'backups' && !!r.forUrl?.includes(c.name)) ?? null;
}
onMounted(() => {
  void load();
  window.addEventListener(CREDENTIALS_CHANGED, load);
});
onBeforeUnmount(() => window.removeEventListener(CREDENTIALS_CHANGED, load));
</script>

<template>
  <CredentialRow v-if="view && canConnect" :api="api" :view="view" :can-connect="canConnect" :kept-on-server="onServer" />
</template>
