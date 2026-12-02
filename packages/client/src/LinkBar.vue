<script setup lang="ts">
// Above a document linked to something outside the workspace (0191): what it is
// linked to, which way it is kept in step and by whom, how it stands, and the
// ways to keep it in step now, to keep it in step on this computer, and to
// unlink it (the document then the workspace's own).
import { computed, ref, watch } from 'vue';
import type { OutsideLinkView } from './api.js';
import { S } from './strings.js';

const props = defineProps<{ link: OutsideLinkView; act: (what: 'sync' | 'take-over' | 'unlink') => Promise<void> }>();

const busy = ref<'sync' | 'take-over' | 'unlink' | null>(null);
const failed = ref<string | null>(null);
const asking = ref(false);
const L = computed(() => props.link);
watch(() => props.link.path, () => {
  asking.value = false;
  failed.value = null;
});
const warn = computed(() => !!failed.value || ['conflict', 'not-sent', 'gone', 'problem'].includes(L.value.state));
/** Kept in step on this computer (or, from a device, by this person on any of theirs): it can be kept in step now. */
const canSync = computed(() => L.value.keptHere || (!L.value.both && !!L.value.by?.you));
/** A note's link this person keeps on another computer (or one naming no one): it can be kept in step here instead. */
const canTakeOver = computed(() => L.value.both && L.value.state === 'elsewhere' && !L.value.keptHere && (L.value.by ? L.value.by.you : true));
const stateLine = computed(() => {
  const l = L.value;
  if (l.state === 'in-step') return l.at ? S.outsideLink.inStep(S.versions.date(l.at)) : null;
  if (l.why?.length) return l.why.join(' ');
  return l.state === 'waiting' ? S.outsideLink.waiting : null;
});

async function run(what: 'sync' | 'take-over' | 'unlink') {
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
    <strong data-testid="outside-link-to">{{ S.outsideLink.to(link.what, link.source, link.name) }}</strong>
    <span data-testid="outside-link-way">{{ link.both ? S.outsideLink.both(link.source) : S.outsideLink.from(link.source) }}</span>
    <span v-if="link.by" data-testid="outside-link-by">{{ link.by.you ? S.outsideLink.byYou : S.outsideLink.by(link.by.name) }}</span>
    <span v-if="stateLine" data-testid="outside-link-state">{{ stateLine }}</span>
    <span v-if="failed" role="alert" data-testid="outside-link-failed">{{ failed }}</span>
    <span class="link-bar-actions">
      <template v-if="!asking">
        <button v-if="canSync" type="button" :disabled="!!busy" data-testid="outside-link-sync" @click="run('sync')">{{ busy === 'sync' ? S.outsideLink.syncing : S.outsideLink.sync }}</button>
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
.link-bar.warn { box-shadow: inset 3px 0 0 var(--warn); }
.link-bar-mark { font-size: var(--fs-12); }
.link-bar-actions { display: inline-flex; flex-wrap: wrap; align-items: baseline; gap: var(--sp-4) var(--sp-8); margin-left: auto; }
.link-bar-actions button { margin-left: 0; }
</style>
