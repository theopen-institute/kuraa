<script setup lang="ts">
// A past version of the open file, from its history: read only, rendered by its
// type or (for a document) shown as its source; compared with the document as
// it is now; or restored, as an edit to the live document (everyone with it open
// sees it, it can be undone, and it is saved like any edit). The copy of an
// outside edit the host kept beside the file (decision 0037) is shown the same
// way, to read, compare with now, or take. Drawn by the editor's document tab in the document's place (`version`,
// 0423 §5, step 4), given what the shell fetched and does with it.
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref } from 'vue';
import { KURAA_BLOCKS, KURAA_FORMATS, type DocumentVersionFrame, type PageContext } from '@kuraa-writer/page-kit';
import type { EditorContext } from '@kuraa-writer/prosemirror-kit';
import { blocksFrom, compareTexts, type Comparison } from './compare.js';
import { questionsOf } from './editing.js';
import { pastFeatures } from './pastFeatures.js';
import { S } from './strings.js';
import ReadOnlyDoc from './ReadOnlyDoc.vue';

/** Its source, in CodeMirror: loaded as it is first shown (0996). */
const ReadOnlyCode = defineAsyncComponent(() => import('./ReadOnlyCode.vue'));

const props = defineProps<{
  /** Its part's context (0423 step 4): its format's editor module and page half, the blocks, what components show on it. */
  ctx: PageContext;
  /** What the shell fetched and does with it (`shell.document-surface`'s DocumentVersionFrame): going back, restoring it. */
  version: DocumentVersionFrame;
}>();
const { ctx, version } = props;
const { type, text } = version;
const commit = version.commit;
const outside = version.outside ?? undefined;
/** The file's path in that commit. */
const path = commit?.path || version.path;
const formats = ctx.service(KURAA_FORMATS);
const formatEditor = formats.editor(type.id) ?? undefined;
/** The contributions to its format's own points (0906: the callout kinds components add), as the page gathers them. */
const formatContributions: EditorContext['contributions'] = (point) => formats.contributions?.(point) ?? [];
const sourceLook = formats.source(type.id);
const blocks = ctx.service(KURAA_BLOCKS);
const questions = questionsOf(ctx.window);
/** Goes up as what components contribute changes: what they show on it is made again. */
const contributed = ref(0);
const stopContributions = ctx.onContributions(() => contributed.value++);
onBeforeUnmount(stopContributions);
/**
 * What features show on it (0082), the active pane's alone. The shell's reads (`active`, `mayRestore`) are followed as
 * the page's state is, Vue being the page's one copy.
 */
const extend = computed(() => (void contributed.value, version.active() ? pastFeatures(ctx, version) : undefined));
const canRestore = computed(() => version.mayRestore());

const mode = ref<'read' | 'source' | 'compare'>('read');
const comparison = ref<Comparison | null>(null);
const compareError = ref<string | null>(null);

function compare() {
  if (mode.value === 'compare') {
    mode.value = 'read';
    return;
  }
  const now = version.now();
  if (now === null) {
    compareError.value = S.past.notOpen;
    return;
  }
  comparison.value = compareTexts(text, now, blocksFrom((t) => type.parse(t)));
  compareError.value = null;
  mode.value = 'compare';
}

const date = computed(() => (commit ? S.past.date(commit.date) : null));
/** Who made it, and those it names as co-authors, each once. */
const people = computed(() => (commit ? [...new Set([commit.author, ...commit.coAuthors.map((a) => a.name)])].join(', ') : ''));
const outsideName = computed(() => outside?.slice(outside.lastIndexOf('/') + 1) ?? '');
onMounted(() => {
  if (version.compare) compare();
});
</script>

<template>
  <div class="editor-pane editor-past-version" data-testid="past-version">
    <div class="editor-toolbar">
      <span class="editor-past-label">
        <template v-if="commit"><strong data-testid="past-date">{{ date }}</strong> · {{ people }}</template>
        <strong v-else data-testid="past-outside">{{ S.past.outside(outsideName) }}</strong>
        <span class="muted"> {{ mode === 'compare' ? S.past.comparedWithNow : S.past.readOnly }}</span>
      </span>
      <details v-if="commit" class="editor-past-details">
        <summary>{{ S.common.details }}</summary>
        <div class="editor-past-details-body">
          <div>{{ commit.subject }}</div>
          <div class="muted">{{ S.past.version('') }}<code data-testid="past-hash">{{ commit.hash }}</code><template v-if="commit.path !== path">{{ S.past.then(commit.path) }}</template></div>
        </div>
      </details>
      <div class="editor-toolbar-spacer" />
      <button v-if="!type.lines && mode !== 'compare'" type="button" :class="{ 'editor-active': mode === 'source' }" @click="mode = mode === 'source' ? 'read' : 'source'">{{ mode === 'source' ? S.past.rendered : S.past.source }}</button>
      <button type="button" :class="{ 'editor-active': mode === 'compare' }" :aria-pressed="mode === 'compare'" data-testid="compare-now" @click="compare">{{ mode === 'compare' ? S.past.showVersion : S.past.compare }}</button>
      <button v-if="canRestore" type="button" data-testid="restore-version" :title="S.past.restoreTitle" @click="version.restore()">{{ commit ? S.past.restore : `${S.past.useOutside}…` }}</button>
      <button type="button" class="primary" @click="version.back()">{{ S.past.back }}</button>
    </div>
    <p v-if="compareError" class="banner warn">{{ compareError }}</p>
    <p v-if="commit?.kind === 'not-kept'" class="banner info" data-testid="not-kept">{{ S.past.notKept }}</p>
    <div class="editor-scroll">
      <div v-if="mode === 'compare' && comparison" class="editor-compare" data-testid="compare">
        <p class="editor-compare-summary muted">
          <template v-if="!comparison.changes">{{ S.past.same }}</template>
          <template v-else>
            {{ S.past.differ(comparison.changes) }}
            <span class="editor-compare-key"><del>{{ S.past.onlyThen }}</del> <ins>{{ S.past.onlyNow }}</ins></span>
          </template>
        </p>
        <template v-for="(b, i) in comparison.blocks" :key="i">
          <p v-if="b.kind === 'folded'" class="editor-compare-folded">{{ S.past.folded(b.count) }}</p>
          <div v-else-if="b.kind === 'changed'" class="editor-compare-block editor-compare-changed" data-testid="compare-changed"><template v-for="(w, j) in b.words" :key="j"><del v-if="w.kind === 'removed'">{{ w.text }}</del><ins v-else-if="w.kind === 'added'">{{ w.text }}</ins><span v-else>{{ w.text }}</span></template></div>
          <div v-else :class="['editor-compare-block', `editor-compare-${b.kind}`]" :data-testid="`compare-${b.kind}`">{{ b.text }}</div>
        </template>
      </div>
      <ReadOnlyCode v-else-if="mode === 'source' && !type.lines" :text="text" :look="sourceLook" />
      <ReadOnlyDoc v-else :text="text" :type="type" :path="path" :format-editor="formatEditor" :blocks="blocks" :contributions="formatContributions" :extend="extend" :questions="questions" />
    </div>
  </div>
</template>
