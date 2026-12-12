<script setup lang="ts">
// Beside the workspace's name, in the sidebar's header: a light for how the workspace syncs with its other devices and
// online copies (0662), the core's word for it (`ConnectionInfo.sync`): green while all is well, grey while this
// computer is offline (the work syncs once it is back), yellow with a "!" while syncing is delayed or uneven, red with
// a "!" while it fails. Yellow and red say why when pointed at, and pressed, the core syncs again and opens Settings
// where it is seen to (`trouble`, 0377). No light where the workspace has nothing to sync with, nor while the host does
// not answer: the core says that in a banner over the page. The tooltip says how the open document is connected and
// who else is here too. The words are the core's (ConnectionInfo); this draws them.
import { computed } from 'vue';
import type { ConnectionInfo } from '@kuraa-writer/page-kit';

const props = defineProps<{ info: ConnectionInfo }>();
const emit = defineEmits<{ trouble: [] }>();
const warns = computed(() => props.info.sync === 'delayed' || props.info.sync === 'failing');
</script>

<template>
  <button v-if="warns" type="button" :class="`sidebar-connection-light sidebar-trouble sidebar-sync-${info.sync}`" :title="info.title" :aria-label="info.title" data-testid="connection-light" :data-sync="info.sync" @click="emit('trouble')">
    <svg class="sidebar-sync-mark" viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="7" fill="currentColor" /><path d="M7 3.4v4.4" stroke="var(--sidebar-sync-ink)" stroke-width="1.8" stroke-linecap="round" /><circle cx="7" cy="10.3" r="1" fill="var(--sidebar-sync-ink)" /></svg>
    <span class="sr-only" data-testid="status">{{ info.label }}</span>
    <span class="sr-only" data-testid="workspace-link">{{ info.syncing.join('. ') }}</span>
    <span class="sr-only" data-testid="sync-trouble">{{ info.trouble.join(' ') }}</span>
    <span class="sr-only" data-testid="peers">{{ info.peers.join(', ') }}</span>
  </button>
  <span v-else :class="['sidebar-connection-light', { 'sidebar-no-light': !info.sync }]" :title="info.title" role="status" data-testid="connection-light" :data-sync="info.sync ?? 'none'">
    <span v-if="info.sync" :class="`sidebar-connection-dot sidebar-sync-${info.sync}`" aria-hidden="true" />
    <!-- For screen readers and tests: the connection, and who is here, by name. -->
    <span class="sr-only" data-testid="status">{{ info.label }}</span>
    <span class="sr-only" data-testid="workspace-link">{{ info.syncing.join('. ') }}</span>
    <span class="sr-only" data-testid="peers">{{ info.peers.join(', ') }}</span>
  </span>
</template>
