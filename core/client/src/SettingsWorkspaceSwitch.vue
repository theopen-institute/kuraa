<script setup lang="ts">
// Another workspace opened from Settings, the window staying open on it (decision 0552): in the bar at the window's
// foot, as it is for every section; on a phone, which has no bar, at the foot of the list of sections (SettingsWindow).
import { S } from './strings.js';

const props = defineProps<{
  /** The workspaces, as arranged, each with its key said. */
  choices: readonly { id: string; label: string }[];
  /** The one open. */
  current: string;
  /** The first one's key, said in the tooltip; null where they have none. */
  firstKey: string | null;
}>();
const emit = defineEmits<{ choose: [id: string] }>();

function choose(e: Event) {
  const select = e.target as HTMLSelectElement;
  const id = select.value;
  // Shown as open until it is: the window follows the workspace as it opens.
  select.value = props.current;
  if (id !== props.current) emit('choose', id);
}
</script>

<template>
  <label class="settings-switch" :title="S.sections.switchWorkspaceTitle(firstKey)">
    <span class="settings-switch-label">{{ S.sections.switchWorkspace }}</span>
    <select :value="current" data-testid="settings-switch-workspace" @change="choose">
      <option v-for="w in choices" :key="w.id" :value="w.id">{{ w.label }}</option>
    </select>
  </label>
</template>
