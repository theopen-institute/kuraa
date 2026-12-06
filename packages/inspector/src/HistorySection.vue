<script setup lang="ts">
// A document's history at a glance (0210): when it was made and last changed, by
// whom, and how many versions it has, from the workspace's history; asked again
// as the document is saved.
import { computed, onBeforeUnmount, ref } from 'vue';
import type { DocumentVersion, PageContext, SurfaceDocument } from '@kuraa-writer/feature-kit/client';
import type { InspectorHere } from './contract.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; doc: SurfaceDocument; here: InspectorHere; path: string }>();
const ctx = props.ctx;

const versions = ref<DocumentVersion[] | null>(null);
const failed = ref(false);
let asked = 0;
async function load() {
  const n = ++asked;
  try {
    const v = await ctx.service('kuraa.documents').history(props.path);
    if (n !== asked) return;
    versions.value = v.filter((x) => x.kind !== 'not-kept');
    failed.value = false;
  } catch {
    if (n === asked) failed.value = true;
  }
}
void load();
// Saved again: asked again, a moment after (once for many saves).
let timer: ReturnType<typeof setTimeout> | undefined;
let written: string | null | undefined;
const stop = props.here.onDocument(() => {
  const w = props.doc.sync()?.writtenAt;
  if (w === written) return;
  written = w;
  clearTimeout(timer);
  timer = setTimeout(() => void load(), 1500);
});
onBeforeUnmount(() => {
  stop();
  clearTimeout(timer);
});

const when = (iso: string) => {
  const d = new Date(iso);
  const today = new Date().toDateString() === d.toDateString();
  return today ? d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};
const first = computed(() => versions.value?.[versions.value.length - 1] ?? null);
const last = computed(() => versions.value?.[0] ?? null);
</script>

<template>
  <div class="inspector-history" data-testid="inspector-history">
    <p v-if="failed" class="inspector-quiet">{{ S.historyCannot }}</p>
    <p v-else-if="versions && !versions.length" class="inspector-quiet">{{ S.notYetKept }}</p>
    <dl v-else-if="first && last">
      <dt>{{ S.made }}</dt>
      <dd data-testid="inspector-made"><time :datetime="first.date" :title="new Date(first.date).toLocaleString()">{{ when(first.date) }}</time> {{ S.by(first.author.name) }}</dd>
      <dt>{{ S.changed }}</dt>
      <dd data-testid="inspector-changed"><time :datetime="last.date" :title="new Date(last.date).toLocaleString()">{{ when(last.date) }}</time> {{ S.by(last.author.name) }}</dd>
    </dl>
    <p v-if="versions && versions.length" class="inspector-quiet">{{ S.versions(versions.length) }}</p>
  </div>
</template>

<style>
.inspector-history dl { margin: 0; display: grid; grid-template-columns: auto 1fr; gap: var(--sp-3) var(--sp-10); }
.inspector-history dt { color: var(--muted); font-size: var(--fs-12); }
.inspector-history dd { margin: 0; }
</style>
