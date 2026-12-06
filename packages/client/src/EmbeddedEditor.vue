<script setup lang="ts">
// A document's live editor drawn inside a component's view (0148: a folder's
// documents edited as one text), through the contract's
// `mountEditor`: the core's own editor, as the open document has it (its room,
// its format's editor, the features' parts), in its embedded form: no scrolling
// of its own, the page's padding left to the view. It asks who may change its
// document itself, as the app does for the open one: until the host says, it is
// shown, not typed in, unless nothing could say otherwise (a workspace not
// shared has no rules), as the open document is typed in then too.
import { useBudget } from './budget.js';
import { onBeforeUnmount, ref, shallowRef } from 'vue';
import type { FormatEditor, Spelling } from '@kuraa-writer/editor-kit';
import type { FeatureMenuEntry, FeatureMenuItem, Room, RoomsService, ShellProviders } from '@kuraa-writer/feature-kit/client';
import type { DocumentType } from '@kuraa-writer/kernel';
import type { EditorView } from 'prosemirror-view';
import type { HostApi } from './api.js';
import type { BoundCommand } from './commands.js';
import type { ActiveFeature } from './features.js';
import type { ChunkRunner } from './runs.js';
import type { Settings } from './settings.js';
import Editor from './Editor.vue';

const props = defineProps<{
  api: HostApi;
  settings: Settings;
  /** Documents' rooms (`kuraa.rooms`), the core's, as the service is given an editor inside a component's view. */
  rooms: RoomsService;
  runnerOf: (room: Room) => ChunkRunner | null;
  path: string;
  type: DocumentType;
  formatEditor?: FormatEditor;
  features?: ActiveFeature[];
  /** Citing, as the workspace's slot gives it (0417 §7). */
  citing?: ShellProviders['citing'] | null;
  featureCommands?: BoundCommand[];
  featureItems?: (feature: string, entries: FeatureMenuEntry[]) => FeatureMenuItem[];
  spelling?: Spelling;
  /** Typed in before the host has said who may change it: the workspace is known not to be shared, so no rule could say no (as for the open document, 0136). */
  writableUntilKnown?: boolean;
  /** A link ⌘-clicked in it: the app's to follow. */
  onOpenLink?: (href: string) => void;
  /** Smaller, with no page margins and no title line (0210: notes in the inspector). */
  compact?: boolean;
}>();

const editor = ref<InstanceType<typeof Editor> | null>(null);
/** Whether this person may change it, as the host says (0066); null until it has. */
const canWrite = shallowRef<boolean | null>(null);
let stopped = false;
async function loadAccess() {
  try {
    const a = await props.api.access(props.path);
    if (!stopped) canWrite.value = a.canWrite !== false;
  } catch {
    // Not answered (offline, say): typed in, as the app lets the open document be; the host keeps only what may be changed.
    if (!stopped && canWrite.value === null) canWrite.value = true;
  }
}
void loadAccess();
// Rules come from other devices too: asked again now and then, as for the open document (a minute apart while the
// device saves its battery: 0389).
const budget = useBudget();
let timer: ReturnType<typeof setTimeout> | undefined;
const askAgain = () => {
  timer = setTimeout(() => {
    void loadAccess();
    askAgain();
  }, budget.budget().battery === 'save' ? 60_000 : 10_000);
};
askAgain();
onBeforeUnmount(() => {
  stopped = true;
  clearTimeout(timer);
});

defineExpose({
  /** The document's view, once it is open. */
  view: (): EditorView | null => (editor.value?.view as EditorView | null | undefined) ?? null,
});
</script>

<template>
  <Editor
    ref="editor"
    embedded
    :class="{ 'editor-compact': compact }"
    :api="api"
    :settings="settings"
    :rooms="rooms"
    :runner-of="runnerOf"
    :path="path"
    :type="type"
    :show-source="false"
    :format-editor="formatEditor"
    :read-only="canWrite === null ? !writableUntilKnown : !canWrite"
    :features="features"
    :citing="citing"
    :feature-commands="featureCommands"
    :feature-items="featureItems"
    :spelling="spelling"
    @open-link="(href) => onOpenLink?.(href)"
  />
</template>
