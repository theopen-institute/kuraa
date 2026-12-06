<script setup lang="ts">
// A tool or a download in Settings › Components (0045, 0135; 0427 §6): in the row of the feature or format it comes
// with, how it stands, and its Download or Remove where people here may, kept once on this computer for every
// workspace.
import type { ToolInfo } from './api.js';
import { megabytes } from './labels.js';
import { S } from './strings.js';
import HelpTip from './HelpTip.vue';

const props = defineProps<{ tool: ToolInfo; allowInstalls: boolean }>();
const emit = defineEmits<{ action: [action: 'download' | 'remove'] }>();
const busy = (t: ToolInfo) => t.state === 'downloading' || t.state === 'adding' || t.state === 'removing';
const status = (t: ToolInfo) => {
  if (busy(t)) return t.progress ?? S.components.toolBusy[t.state]!;
  if (t.state === 'ready') return S.components.toolReady(megabytes(t.size ?? 0)) + (t.parts ? S.components.toolParts(t.parts.added, t.parts.label) : '');
  return S.components.toolSize(megabytes(t.downloadBytes));
};
</script>

<template>
  <span class="component-tool" :data-testid="`tool:${props.tool.id}`">
    <span class="component-tool-text">
      <span class="component-tool-name">{{ S.components.gives.tool(props.tool.label) }}<HelpTip v-if="props.tool.description" :text="props.tool.description" :about="props.tool.label" /></span>
      <span class="component-about" role="status" :data-testid="`tool-status:${props.tool.id}`">{{ status(props.tool) }}</span>
      <span v-if="props.tool.unavailable" class="component-about component-unavailable">{{ props.tool.unavailable }}</span>
      <span v-else-if="props.tool.note" class="component-about">{{ props.tool.note }}</span>
      <span v-if="props.tool.error && !busy(props.tool)" class="component-about component-unavailable">{{ S.components.failed(props.tool.error) }}</span>
    </span>
    <template v-if="props.allowInstalls || props.tool.always">
      <button
        v-if="props.tool.state === 'absent' || props.tool.state === 'downloading'"
        type="button"
        class="component-action"
        :disabled="busy(props.tool) || !!props.tool.unavailable"
        :title="S.components.downloadTitle(props.tool.label, megabytes(props.tool.downloadBytes))"
        :data-testid="`tool-download:${props.tool.id}`"
        @click="emit('action', 'download')"
      >{{ S.components.download }}</button>
      <button
        v-else
        type="button"
        class="component-action"
        :disabled="busy(props.tool)"
        :title="S.components.removeTitle(props.tool.label)"
        :data-testid="`tool-remove:${props.tool.id}`"
        @click="emit('action', 'remove')"
      >{{ S.components.remove }}</button>
    </template>
  </span>
</template>
