<script setup lang="ts">
// Over a past version of a file shown as it is (1167: a PDF, a picture, a Word file), in its place: when it is from and
// whose, back to the file as it is now, and restoring it. A document's is its editor's (text-editor's PastVersion.vue).
// Browser spec: shown-versions.spec.ts
import { computed } from 'vue';
import type { CommitInfo } from './api.js';
import { S } from './strings.js';

const props = defineProps<{ commit: CommitInfo; mayRestore: boolean }>();
const emit = defineEmits<{ back: []; restore: [] }>();
/** Who made it, and those it names as co-authors, each once. */
const people = computed(() => [...new Set([props.commit.author, ...props.commit.coAuthors.map((a) => a.name)])].join(', '));
</script>

<template>
  <div class="shown-version" data-testid="shown-version">
    <span class="shown-version-label"><strong data-testid="past-date">{{ S.versions.date(commit.date) }}</strong> · {{ people }} <span class="muted">{{ S.versions.readOnly }}</span></span>
    <button v-if="mayRestore" type="button" data-testid="restore-version" @click="emit('restore')">{{ S.versions.restoreThis }}</button>
    <button type="button" class="primary" data-testid="version-back" @click="emit('back')">{{ S.versions.back }}</button>
  </div>
</template>
