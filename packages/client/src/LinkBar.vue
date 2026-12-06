<script setup lang="ts">
// Above a document linked to something outside the workspace (0191), kept short (0236): what it is linked to, a link
// to where it is (the note's item in the Library), whether it is read only here, who linked it where that is someone
// else, and how it stands; the rest said on hovering. It is kept in step without being asked (on the source's change,
// on the document's commit, and every minute), so the ways left are to keep it in step on this computer and to unlink
// it (the document then the workspace's own).
import { computed, ref, watch } from 'vue';
import { openIn } from '@kuraa-writer/feature-kit/client';
import type { OutsideLinkView } from './api.js';
import type { OpenIn } from './layout.js';
import { S } from './strings.js';

const props = defineProps<{
  link: OutsideLinkView;
  act: (what: 'take-over' | 'unlink' | 'update') => Promise<void>;
  show: (at: NonNullable<OutsideLinkView['shownAt']>, how: OpenIn) => boolean;
}>();

const busy = ref<'take-over' | 'unlink' | 'update' | null>(null);
const failed = ref<string | null>(null);
const asking = ref(false);
const L = computed(() => props.link);
watch(() => props.link.path, () => {
  asking.value = false;
  failed.value = null;
});
const warn = computed(() => !!failed.value || ['conflict', 'not-sent', 'gone', 'problem'].includes(L.value.state));
/** A note's link this person keeps on another computer (or one naming no one): it can be kept in step here instead. */
const canTakeOver = computed(() => L.value.both && L.value.state === 'elsewhere' && !L.value.keptHere && (L.value.by ? L.value.by.you : true));
/** A copy as its source was at a time (0415: imported from another workspace): nothing kept in step, nothing to unlink. */
const pinned = computed(() => L.value.state === 'pinned');
const stateLine = computed(() => {
  const l = L.value;
  if (l.state === 'pinned') return l.at ? S.outsideLink.asOf(l.at) : null;
  if (l.state === 'in-step') return l.at ? S.outsideLink.inStep(l.at) : null;
  if (l.why?.length) return l.why.join(' ');
  return l.state === 'waiting' ? S.outsideLink.waiting : null;
});

/** An import changed in its workspace since (0415, step 2): said, with Update where this person may change it. */
const newer = computed(() => (pinned.value && L.value.standing?.newer ? L.value.standing : null));

async function run(what: 'take-over' | 'unlink' | 'update') {
  busy.value = what;
  failed.value = null;
  try {
    await props.act(what);
  } catch (e) {
    failed.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = null;
  }
}
</script>

<template>
  <div class="banner link-bar" :class="warn ? 'warn' : 'info'" role="status" data-testid="outside-link" :data-state="link.state">
    <span class="link-bar-mark" aria-hidden="true">⛓</span>
    <strong data-testid="outside-link-to" :title="S.outsideLink.about(link.about, link.source, link.both, pinned, link.standing?.workspace.name ?? null)">{{ S.outsideLink.to(link.label, link.source) }}</strong>
    <button
      v-if="link.shownAt"
      type="button"
      class="link-bar-item"
      :title="S.outsideLink.show"
      data-testid="outside-link-shown-at"
      @click="show(link.shownAt, openIn($event))"
    >{{ link.shownAt.label }}</button>
    <span v-else-if="link.name" class="link-bar-name">{{ link.name }}</span>
    <span v-if="!link.both" class="link-bar-quiet" data-testid="outside-link-read-only">{{ S.outsideLink.readOnly }}</span>
    <span v-if="link.by && !link.by.you" class="link-bar-quiet" data-testid="outside-link-by">{{ pinned ? S.outsideLink.importedBy(link.by.name) : S.outsideLink.by(link.by.name) }}</span>
    <span v-if="stateLine" :class="{ 'link-bar-quiet': !warn }" :title="link.state === 'in-step' && link.at ? S.outsideLink.inStepTitle(link.at) : pinned && link.at ? S.outsideLink.asOfTitle(link.at) : undefined" data-testid="outside-link-state">{{ stateLine }}</span>
    <span v-if="newer" class="link-bar-newer" :title="S.outsideLink.newerTitle(newer.workspace.name, newer.path, newer.mayUpdate)" data-testid="outside-link-newer">{{ S.outsideLink.newer(newer.workspace.name, newer.changedAt) }}</span>
    <span v-if="failed" role="alert" data-testid="outside-link-failed">{{ failed }}</span>
    <span v-if="newer?.mayUpdate" class="link-bar-actions">
      <button type="button" :disabled="!!busy" data-testid="outside-link-update" @click="run('update')">{{ busy === 'update' ? S.outsideLink.updating : S.outsideLink.update }}</button>
    </span>
    <span v-if="!pinned" class="link-bar-actions">
      <template v-if="!asking">
        <button v-if="canTakeOver" type="button" :disabled="!!busy" data-testid="outside-link-take-over" @click="run('take-over')">{{ S.outsideLink.takeOver }}</button>
        <button type="button" :disabled="!!busy" data-testid="outside-link-unlink" @click="asking = true">{{ S.outsideLink.unlink }}</button>
      </template>
      <template v-else>
        <span>{{ S.outsideLink.unlinkSure(link.source) }}</span>
        <button type="button" data-testid="outside-link-unlink-yes" @click="asking = false; run('unlink')">{{ S.outsideLink.unlinkYes }}</button>
        <button type="button" data-testid="outside-link-unlink-no" @click="asking = false">{{ S.outsideLink.cancel }}</button>
      </template>
    </span>
  </div>
</template>

<style>
.link-bar { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--sp-4) var(--sp-8); font-size: var(--fs-13); box-shadow: inset 3px 0 0 var(--accent); }
/* Below what floats over the top of a document (its ⋯ menu, the pane's Back and Forward), not around it: style.css. */
.link-bar.warn { box-shadow: inset 3px 0 0 var(--warn); }
.link-bar-mark { font-size: var(--fs-12); }
.link-bar-item, .link-bar-name { min-width: 0; max-width: 40ch; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.banner .link-bar-item { margin: 0; border: 0; background: none; padding: 0; color: var(--accent); font: inherit; cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }
.link-bar-quiet { color: var(--muted); }
.link-bar-actions { display: inline-flex; flex-wrap: wrap; align-items: baseline; gap: var(--sp-4) var(--sp-8); margin-left: auto; }
.link-bar-actions button { margin-left: 0; }
</style>
