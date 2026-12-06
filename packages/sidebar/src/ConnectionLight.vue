<script setup lang="ts">
// Beside the workspace's name, in the sidebar's header: a light for the open
// document's connection (green when connected), saying in its tooltip how it is
// connected and who else is here. With no document open it is the host's: green
// while the host answers (it goes on syncing with the other devices and the
// online copy then too), red when it does not. Either way the tooltip says how
// the workspace syncs. Where something keeps the workspace from syncing as it
// should (0377: a backup that fails, a device on another Kuraa, a server behind),
// a warning takes its place, unless the light is red, which says more: pointed
// at, it says what; pressed, the core syncs again and opens Settings where it is
// seen to (`trouble`). The words are the core's (ConnectionInfo); this draws them.
import { computed } from 'vue';
import type { ConnectionInfo } from '@kuraa-writer/feature-kit/client';

const props = defineProps<{ info: ConnectionInfo }>();
const emit = defineEmits<{ trouble: [] }>();
const trouble = computed(() => props.info.trouble.length > 0 && props.info.state !== 'disconnected' && props.info.state !== 'unauthorized');
</script>

<template>
  <button v-if="trouble" type="button" class="sidebar-connection-light sidebar-trouble" :title="info.title" :aria-label="info.title" data-testid="connection-light" @click="emit('trouble')">
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 2 14.5 13.5h-13Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" /><path d="M8 6.5v3.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" /><circle cx="8" cy="11.6" r="0.9" fill="currentColor" /></svg>
    <span class="sr-only" data-testid="status">{{ info.label }}</span>
    <span class="sr-only" data-testid="workspace-link">{{ info.syncing.join('. ') }}</span>
    <span class="sr-only" data-testid="sync-trouble">{{ info.trouble.join(' ') }}</span>
    <span class="sr-only" data-testid="peers">{{ info.peers.join(', ') }}</span>
  </button>
  <span v-else class="sidebar-connection-light" :title="info.title" role="status" data-testid="connection-light">
    <span :class="`sidebar-connection-dot sidebar-conn-${info.state}`" aria-hidden="true" />
    <!-- For screen readers and tests: the connection, and who is here, by name. -->
    <span class="sr-only" data-testid="status">{{ info.label }}</span>
    <span class="sr-only" data-testid="workspace-link">{{ info.syncing.join('. ') }}</span>
    <span class="sr-only" data-testid="peers">{{ info.peers.join(', ') }}</span>
  </span>
</template>
