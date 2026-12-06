<script setup lang="ts">
// A document's live editor drawn inside a component's view (0148: a folder's
// documents edited as one text), through the contract's
// `mountEditor`: the core's own editor, as the open document has it (its context
// as a page part's would be, 0423 step 2: its room, its format's editor, the
// features' parts), in its embedded form: no scrolling
// of its own, the page's padding left to the view. It asks who may change its
// document itself, as the app does for the open one: until the host says, it is
// shown, not typed in, unless nothing could say otherwise (a workspace not
// shared has no rules), as the open document is typed in then too.
import { useBudget } from './budget.js';
import { onBeforeUnmount, ref, shallowRef } from 'vue';
import type { PageContext } from '@kuraa-writer/feature-kit/client';
import type { DocumentType } from '@kuraa-writer/kernel';
import type { EditorView } from 'prosemirror-view';
import type { HostApi } from './api.js';
import Editor from './Editor.vue';

const props = defineProps<{
  /** Asked who may change its document (0066). */
  api: HostApi;
  /** Its context (embedEditor.ts): its rooms as the service is given an editor inside a component's view. */
  ctx: PageContext;
  path: string;
  type: DocumentType;
  /** Typed in before the host has said who may change it: the workspace is known not to be shared, so no rule could say no (as for the open document, 0136). */
  writableUntilKnown?: boolean;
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
    :ctx="ctx"
    :path="path"
    :type="type"
    :show-source="false"
    :read-only="canWrite === null ? !writableUntilKnown : !canWrite"
  />
</template>
