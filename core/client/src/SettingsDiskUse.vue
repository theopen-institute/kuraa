<script setup lang="ts">
// Settings › Host, Disk use (0742): what each workspace here takes on this device's disk, its folder (your files),
// its history (every version saved) and Kuraa's records (who is in it, in order, and what this device keeps for it),
// each with a count, the whole, and what is free on the disk; and what is kept of workspaces deleted or taken off where
// there is no Trash (a phone: 0900). Read from the disk as Settings opens (it may take a
// moment for many files), the owner's alone, as the folders are (0047). Under it, the histories whose folder is gone and
// which no workspace listed has (1066), each put back as a folder where its owner says (1068), or removed, only as they ask.
// What is kept of workspaces deleted is listed so too, each put back while it is kept (1131).
import { computed, shallowRef, watch } from 'vue';
import { askConfirm } from './ask.js';
import type { DiskTaken, DiskUse, HubApi, KeptWorkspace, LeftHistory } from './hubApi.js';
import { S } from './strings.js';
import HelpTip from './HelpTip.vue';

const props = defineProps<{
  hub: HubApi;
  /**
   * Asks where the folder of a history, or of a workspace deleted, goes, from where it was if that is known: its path, null where none was chosen, undefined where
   * this device keeps every workspace in one place. Absent where workspaces cannot be added here.
   */
  choosePlace?: (name: string, was: string | null) => Promise<string | null | undefined>;
}>();
const emit = defineEmits<{
  /** A workspace is on the list that was not. */
  listed: [];
}>();

const use = shallowRef<DiskUse | null>(null);
const failed = shallowRef('');
const loading = shallowRef(true);
watch(() => props.hub, (hub) => {
  use.value = null;
  failed.value = '';
  loading.value = true;
  hub.thisDevice.diskUse().then((u) => {
    if (hub === props.hub) use.value = u;
  }, (e: Error) => {
    if (hub === props.hub) failed.value = e.message;
  }).finally(() => {
    if (hub === props.hub) loading.value = false;
  });
}, { immediate: true });

const bytes = (t: DiskTaken | null) => (t ? S.images.bytes(t.bytes) : S.diskUse.none);
const sum = (parts: (DiskTaken | null)[]) => parts.reduce((n, t) => n + (t?.bytes ?? 0), 0);

/** The whole, part by part, and in all. */
const totals = computed(() => {
  const ws = use.value?.workspaces ?? [];
  const folder = sum(ws.map((w) => w.folder));
  const history = sum(ws.map((w) => w.history));
  const records = sum(ws.map((w) => w.records));
  return { folder, history, records, all: folder + history + records };
});

/** The whole, and what is free on the disk, in a line above the table. */
const summary = computed(() => {
  const u = use.value;
  if (!u) return '';
  const all = S.diskUse.inAll(S.images.bytes(totals.value.all), u.workspaces.length);
  return u.disk ? `${all} ${S.diskUse.free(S.images.bytes(u.disk.free), S.images.bytes(u.disk.size))}` : all;
});

/** What a history whose folder is gone holds: its versions, and the day of the last. */
function heldBy(h: LeftHistory): string {
  if (h.versions == null) return '';
  const versions = S.diskUse.versions(h.versions);
  return h.last === null ? versions : S.diskUse.leftWhat(versions, new Date(h.last).toLocaleDateString());
}

const leftFailed = shallowRef('');
const leftSaid = shallowRef('');
/** One being put back or removed. */
const working = shallowRef(false);

/** One put back as a folder where its owner says, and opened (1068, 1131): the disk read again after, the workspace being on it. */
async function putBack(h: LeftHistory | KeptWorkspace): Promise<void> {
  const hub = props.hub;
  leftFailed.value = '';
  leftSaid.value = '';
  working.value = true;
  try {
    const into = await props.choosePlace?.(h.name, 'folder' in h ? h.folder : null);
    if (into === null) return;
    const { workspace: w, own } = await ('folder' in h ? hub.thisDevice.putBackHistory(h.id, into) : hub.thisDevice.putBackDeleted(h.id, into));
    if (hub !== props.hub) return;
    leftSaid.value = (own ? S.diskUse.leftIsOwn : S.diskUse.leftIsBack)(w.name, w.shownAt ?? w.path ?? '');
    emit('listed');
    const u = await hub.thisDevice.diskUse();
    if (hub === props.hub) use.value = u;
  } catch (e) {
    leftFailed.value = (e as Error).message;
  } finally {
    working.value = false;
  }
}

async function removeLeft(h: LeftHistory): Promise<void> {
  if (!(await askConfirm(S.diskUse.leftAsk(h.name, h.folder), S.diskUse.leftRemoveOk, true))) return;
  const hub = props.hub;
  leftFailed.value = '';
  leftSaid.value = '';
  working.value = true;
  try {
    const left = await hub.thisDevice.removeHistory(h.id);
    if (hub === props.hub && use.value) use.value = { ...use.value, left };
  } catch (e) {
    leftFailed.value = (e as Error).message;
  } finally {
    working.value = false;
  }
}

/** Past this many workspaces the table is folded, the whole still said above it (0722: a part kept under a window high). */
const FOLD_PAST = 8;
</script>

<template>
  <fieldset class="settings-part pref-group" data-testid="disk-use">
    <legend>{{ S.diskUse.legend }}</legend>
    <p v-if="loading" class="muted" data-testid="disk-use-loading">{{ S.diskUse.working }}</p>
    <span v-else-if="failed" class="pref-hint warn">{{ S.diskUse.failed(failed) }}</span>
    <template v-else-if="use">
      <span class="pref-hint" data-testid="disk-use-total">{{ summary }}</span>
      <details v-if="use.kept && use.deleted?.length && choosePlace" data-testid="disk-use-deleted">
        <summary data-testid="disk-use-kept">{{ S.diskUse.kept(S.images.bytes(use.kept.bytes)) }}</summary>
        <ul class="disk-use-left">
          <li v-for="k in use.deleted" :key="k.id" :data-testid="`disk-use-deleted-${k.id}`">
            <span class="disk-use-left-what">{{ k.name }}<span class="disk-use-count">{{ S.diskUse.keptSince(new Date(`${k.day}T12:00:00Z`).toLocaleDateString()) }}</span></span>
            <span>{{ bytes(k) }}</span>
            <button type="button" :disabled="working" :aria-label="S.diskUse.keptPutBackAbout(k.name)" data-testid="disk-use-put-back-deleted" @click="putBack(k)">{{ S.diskUse.leftPutBack }}</button>
          </li>
        </ul>
      </details>
      <span v-else-if="use.kept" class="pref-hint" data-testid="disk-use-kept">{{ S.diskUse.kept(S.images.bytes(use.kept.bytes)) }}</span>
      <span v-if="use.tools" class="pref-hint" data-testid="disk-use-tools">{{ S.diskUse.tools(S.images.bytes(use.tools.bytes)) }}</span>
      <component :is="use.workspaces.length > FOLD_PAST ? 'details' : 'div'" v-if="use.workspaces.length">
        <summary v-if="use.workspaces.length > FOLD_PAST">{{ S.diskUse.each(use.workspaces.length) }}</summary>
        <table class="disk-use-table">
          <thead>
            <tr>
              <th scope="col">{{ S.diskUse.workspace }}</th>
              <th scope="col">{{ S.diskUse.folder }}<HelpTip :text="S.diskUse.folderHint" :about="S.diskUse.folder" /></th>
              <th scope="col">{{ S.diskUse.history }}<HelpTip :text="S.diskUse.historyHint" :about="S.diskUse.history" /></th>
              <th scope="col">{{ S.diskUse.records }}<HelpTip :text="S.diskUse.recordsHint" :about="S.diskUse.records" /></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="w in use.workspaces" :key="w.id" :data-testid="`disk-use-${w.id}`">
              <th scope="row">{{ w.name }}</th>
              <td data-testid="disk-use-folder">{{ bytes(w.folder) }}<span v-if="w.folder" class="disk-use-count">{{ S.diskUse.files(w.folder.files) }}</span></td>
              <td data-testid="disk-use-history">{{ bytes(w.history) }}<span v-if="w.history?.versions != null" class="disk-use-count">{{ S.diskUse.versions(w.history.versions) }}</span></td>
              <td data-testid="disk-use-records">{{ bytes(w.records) }}<span v-if="w.records?.records != null" class="disk-use-count">{{ S.diskUse.recordCount(w.records.records) }}</span></td>
            </tr>
          </tbody>
          <tfoot v-if="use.workspaces.length > 1">
            <tr>
              <th scope="row">{{ S.diskUse.total }}</th>
              <td>{{ S.images.bytes(totals.folder) }}</td>
              <td>{{ S.images.bytes(totals.history) }}</td>
              <td>{{ S.images.bytes(totals.records) }}</td>
            </tr>
          </tfoot>
        </table>
      </component>
      <details v-if="use.left?.length" data-testid="disk-use-left">
        <summary>{{ S.diskUse.left(use.left.length, S.images.bytes(sum(use.left))) }}<HelpTip :text="S.diskUse.leftHint" :about="S.diskUse.left(use.left.length, S.images.bytes(sum(use.left)))" /></summary>
        <ul class="disk-use-left">
          <li v-for="h in use.left" :key="h.id" :data-testid="`disk-use-left-${h.id}`">
            <span class="disk-use-left-what" :title="h.folder">{{ h.name }}<span class="disk-use-count">{{ heldBy(h) }}</span></span>
            <span>{{ bytes(h) }}</span>
            <button v-if="choosePlace && h.versions" type="button" :disabled="working" :aria-label="S.diskUse.leftPutBackAbout(h.name)" data-testid="disk-use-put-back" @click="putBack(h)">{{ S.diskUse.leftPutBack }}</button>
            <button type="button" :disabled="working" :aria-label="S.diskUse.leftRemoveAbout(h.name)" @click="removeLeft(h)">{{ S.diskUse.leftRemove }}</button>
          </li>
        </ul>
      </details>
      <span v-if="leftSaid" class="pref-hint" role="status" data-testid="disk-use-left-said">{{ leftSaid }}</span>
      <span v-if="leftFailed" class="pref-hint warn" role="alert">{{ leftFailed }}</span>
    </template>
  </fieldset>
</template>

<style scoped>
.disk-use-table { width: 100%; border-collapse: collapse; table-layout: fixed; font-variant-numeric: tabular-nums; }
.disk-use-table th, .disk-use-table td { padding: var(--sp-4) var(--sp-6); text-align: right; vertical-align: top; }
.disk-use-table th:first-child { padding-left: 0; text-align: left; font-weight: 400; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.disk-use-table thead th { font-size: var(--fs-12); font-weight: 600; color: var(--muted); border-bottom: 1px solid var(--border); white-space: nowrap; }
.disk-use-table tfoot th, .disk-use-table tfoot td { font-weight: 600; border-top: 1px solid var(--border); }
.disk-use-left { margin: 0; padding: 0; list-style: none; }
.disk-use-left li { display: flex; align-items: center; gap: var(--sp-8); padding: var(--sp-4) 0; font-variant-numeric: tabular-nums; }
.disk-use-left-what { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.disk-use-count { display: block; font-size: var(--fs-11); color: var(--muted); }
</style>
