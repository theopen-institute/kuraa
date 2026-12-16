<script setup lang="ts">
// Adding large files, or many, to a folder (0301): before files dropped or chosen are added as they are, what they
// add to the workspace beside how large its history is now, the largest of them named, and that what is added
// stays in the history for good. Asked only where they come to a good deal (newFiles.ts says when).
import { computed, onMounted, ref, useTemplateRef } from 'vue';
import { S } from './strings.js';
import ModalDialog from './ModalDialog.vue';

const props = defineProps<{
  /** The files, by their path under the folder, and their size in bytes. */
  files: { path: string; size: number }[];
  /** How large the workspace's history is now, in bytes; null if not known. */
  storage?: () => Promise<number | null>;
}>();
const emit = defineEmits<{ done: [add: boolean] }>();

/** The most of them named: the largest first. */
const NAMED = 8;
const bytes = S.images.bytes;
const history = ref<number | null>(null);
onMounted(() => void props.storage?.().then((n) => (history.value = n), () => undefined));

const total = computed(() => props.files.reduce((n, f) => n + f.size, 0));
const largest = computed(() => [...props.files].sort((a, b) => b.size - a.size).slice(0, NAMED));
const more = computed(() => props.files.length - largest.value.length);
/** The least part of the bar, in percent, what is added must be for the bar to be shown. */
const BAR_LEAST = 5;
/** The bar: the history now, and what is added, as parts of what it will be;
 *  none where what is added is a sliver of it (the sentence says the sizes). */
const bar = computed(() => {
  if (history.value === null) return null;
  const all = history.value + total.value;
  const added = all > 0 ? (total.value / all) * 100 : 0;
  return added >= BAR_LEAST ? { now: 100 - added, added } : null;
});

const ok = useTemplateRef<HTMLButtonElement>('ok');
onMounted(() => ok.value?.focus());
</script>

<template>
  <ModalDialog labelledby="add-files-title" @escape="emit('done', false)" @backdrop="emit('done', false)">
    <form class="modal add-images add-files" data-testid="add-files" @submit.prevent="emit('done', true)">
      <h2 id="add-files-title">{{ S.addFiles.title(files.length) }}</h2>
      <ul class="add-files-list">
        <li v-for="f in largest" :key="f.path" class="add-file" data-testid="add-file">
          <span class="add-file-name" :title="f.path">{{ f.path }}</span>
          <span class="add-file-size">{{ bytes(f.size) }}</span>
        </li>
        <li v-if="more > 0" class="add-file add-file-more">{{ S.addFiles.more(more) }}</li>
      </ul>
      <div class="add-images-total large" data-testid="add-files-total">
        <p class="add-images-adds">
          <strong>{{ S.images.adds(bytes(total)) }}</strong>
          <span v-if="history !== null">{{ S.images.history(bytes(history)) }}</span>
        </p>
        <div v-if="bar" class="add-images-bar" aria-hidden="true">
          <span class="add-images-bar-now" :style="{ width: `${bar.now}%` }" />
          <span class="add-images-bar-added" :style="{ width: `${bar.added}%` }" />
        </div>
        <p class="add-image-note">{{ S.images.forGoodFiles }}</p>
      </div>
      <div class="modal-actions">
        <button type="button" @click="emit('done', false)">{{ S.common.cancel }}</button>
        <button ref="ok" type="submit" class="primary" data-testid="add-files-ok">{{ S.addFiles.add(files.length) }}</button>
      </div>
    </form>
  </ModalDialog>
</template>

<style scoped>
.add-files-list { list-style: none; margin: 0 0 12px; padding: 0; max-height: 40vh; overflow: auto; }
.add-file { display: flex; gap: var(--sp-12); justify-content: space-between; padding: var(--sp-3) 0; border-bottom: 1px solid var(--border); }
.add-file-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.add-file-size { flex: none; color: var(--muted); font-variant-numeric: tabular-nums; }
.add-file-more { color: var(--muted); border-bottom: 0; }
</style>
