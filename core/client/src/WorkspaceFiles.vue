<script setup lang="ts">
// Settings › Workspace's Files (0878, 1153): how the workspace treats its files, the same for everyone in it. Each is
// one of its parameters, kept in its own file, and changed as it is ticked: a commit, synced to every device, as a
// rename is. A kind of workspace (Kuraa Notes') begins with its own.
import type { HostApi, ParametersChange, WorkspaceInfo } from './api.js';
import { useAction } from './actions.js';
import { S } from './strings.js';
import ErrorBanner from './ErrorBanner.vue';
import HelpTip from './HelpTip.vue';

const props = defineProps<{
  api: HostApi;
  workspace: WorkspaceInfo;
  /** What a new document is made as here, for .txt files to be read as it. */
  documents: { id: string; label: string } | null;
  /** Who changes it, credited on its commit. */
  by: { name: string; email: string };
}>();
const emit = defineEmits<{ changed: [] }>();
const { busy, error, act } = useAction(async () => emit('changed'));

/** One ticked or not: what it sets, and shown as it is where it was refused. */
async function change(e: Event, set: (on: boolean) => ParametersChange) {
  const box = e.target as HTMLInputElement;
  const was = !box.checked;
  await act(() => props.api.setParameters(set(box.checked), props.by));
  if (error.value) box.checked = was;
}
</script>

<template>
  <section v-if="workspace.parameters" class="menu-section" data-testid="workspace-files">
    <h3>{{ S.workspaceFiles.title }}</h3>
    <label class="check">
      <input type="checkbox" :checked="workspace.parameters.naming === 'file'" :disabled="busy" data-testid="workspace-naming" @change="change($event, (on) => ({ naming: on ? 'file' : 'title' }))"> {{ S.workspaceFiles.naming }}<HelpTip :text="S.workspaceFiles.namingAbout" :about="S.workspaceFiles.naming" />
    </label>
    <label class="check">
      <input type="checkbox" :checked="workspace.parameters.order === 'newest'" :disabled="busy" data-testid="workspace-order" @change="change($event, (on) => ({ order: on ? 'newest' : 'title' }))"> {{ S.workspaceFiles.newest }}<HelpTip :text="S.workspaceFiles.newestAbout" :about="S.workspaceFiles.newest" />
    </label>
    <label class="check">
      <input type="checkbox" :checked="workspace.parameters.search === 'built-in'" :disabled="busy" data-testid="workspace-search" @change="change($event, (on) => ({ search: on ? 'built-in' : 'view' }))"> {{ S.workspaceFiles.search }}
    </label>
    <label v-if="documents" class="check">
      <input type="checkbox" :checked="workspace.parameters.reads['.txt'] === documents.id" :disabled="busy" data-testid="workspace-reads-txt" @change="change($event, (on) => ({ reads: { '.txt': on ? documents!.id : null } }))"> {{ S.workspaceFiles.reads(documents.label) }}
    </label>
    <ErrorBanner v-if="error" :error="error" inline />
  </section>
</template>
