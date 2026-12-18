<script setup lang="ts">
// Settings › Host, Disk use (0742): what each workspace here takes on this device's disk, its folder (your files),
// its history (every version saved) and Kuraa's records (who is in it, in order, and what this device keeps for it),
// each with a count, the whole, and what is free on the disk; and what is kept of workspaces deleted or taken off where
// there is no Trash (a phone: 0900). Read from the disk as Settings opens (it may take a
// moment for many files), the owner's alone, as the folders are (0047).
import { computed, shallowRef, watch } from 'vue';
import type { DiskTaken, DiskUse, HubApi } from './hubApi.js';
import { S } from './strings.js';
import HelpTip from './HelpTip.vue';

const props = defineProps<{ hub: HubApi }>();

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

/** Past this many workspaces the table is folded, the whole still said above it (0722: a part kept under a window high). */
const FOLD_PAST = 8;
</script>

<template>
  <fieldset class="settings-part pref-group" data-testid="disk-use">
    <legend>{{ S.diskUse.legend }}<HelpTip :text="S.diskUse.hint" :about="S.diskUse.legend" /></legend>
    <p v-if="loading" class="muted" data-testid="disk-use-loading">{{ S.diskUse.working }}</p>
    <span v-else-if="failed" class="pref-hint warn">{{ S.diskUse.failed(failed) }}</span>
    <template v-else-if="use">
      <span class="pref-hint" data-testid="disk-use-total">{{ summary }}</span>
      <span v-if="use.kept" class="pref-hint" data-testid="disk-use-kept">{{ S.diskUse.kept(S.images.bytes(use.kept.bytes)) }}</span>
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
    </template>
  </fieldset>
</template>

<style scoped>
.disk-use-table { width: 100%; border-collapse: collapse; table-layout: fixed; font-variant-numeric: tabular-nums; }
.disk-use-table th, .disk-use-table td { padding: var(--sp-4) var(--sp-6); text-align: right; vertical-align: top; }
.disk-use-table th:first-child { padding-left: 0; text-align: left; font-weight: 400; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.disk-use-table thead th { font-size: var(--fs-12); font-weight: 600; color: var(--muted); border-bottom: 1px solid var(--border); white-space: nowrap; }
.disk-use-table tfoot th, .disk-use-table tfoot td { font-weight: 600; border-top: 1px solid var(--border); }
.disk-use-count { display: block; font-size: var(--fs-11); color: var(--muted); }
</style>
