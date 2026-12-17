<script setup lang="ts">
// Settings › Workspace, How it is kept (0744): what the workspace is made of, layer by layer, each built on the one
// before (its files, their history, the records of who is in it, its people and rules, and how changes travel), each
// said in a sentence and counted; the longer lists folded under Details, so the part stays under a window high (0722).
// For its owner and admins; the facts are its section's, read as it opens (workspaceHealth.ts).
import { computed } from 'vue';
import { time } from './labels.js';
import { S } from './strings.js';
import HelpTip from './HelpTip.vue';
import { wholeKeptLine, type HealthFacts } from './workspaceHealth.js';

const props = defineProps<{ facts: HealthFacts | null }>();

const at = (ms: number) => time(new Date(ms).toISOString());
const counted = computed(() => props.facts?.counted ?? null);
const peers = computed(() => (props.facts?.peers?.enabled ? props.facts.peers : null));

const files = computed(() => {
  const f = counted.value?.files;
  if (!f) return null;
  const c = f.counts;
  const parts = [
    c.documents && S.kept.documents(c.documents),
    c.pictures && S.kept.pictures(c.pictures),
    c.pdfs && S.kept.pdfs(c.pdfs),
    c.data && S.kept.data(c.data),
    c.other && S.kept.other(c.other),
  ].filter((p): p is string => !!p);
  return parts.length ? { line: `${parts.join(', ')}; ${S.kept.inAll(S.images.bytes(f.bytes))}`, largest: f.largest } : null;
});

const history = computed(() => {
  const h = counted.value?.history;
  return h && { line: S.kept.historyLine(h.versions, h.since ? at(h.since) : '—', h.lastWeek), by: h.by };
});
/** Where the whole history is kept (0771), said here since Health shows nothing when all is well (0875). */
const wholeKept = computed(() => (props.facts ? wholeKeptLine(props.facts) : null));

const records = computed(() => {
  const r = counted.value?.records;
  if (!r) return null;
  const line = r.order ? S.kept.recordsLine(r.held, r.order.settled, r.order.records) : S.diskUse.recordCount(r.held);
  const began = r.bases.first ? [S.kept.orderBegan(at(r.bases.first)), r.bases.begunAgain ? S.kept.begunAgain(r.bases.begunAgain) : ''].filter(Boolean).join(' ') : S.kept.noOrder;
  return { line, began, kinds: r.kinds };
});

const people = computed(() => {
  const p = peers.value?.people;
  if (!p?.founded) return null;
  const admins = p.people.filter((x) => x.role === 'admin').length;
  const devices = p.people.reduce((n, x) => n + x.devices.length, 0);
  const servers = p.servers?.length ?? 0;
  const line = [S.kept.peopleLine(p.people.length, admins, devices), servers ? S.kept.servers(servers) : ''].filter(Boolean).join('; ');
  const r = props.facts?.rules;
  const rules = r && S.kept.rulesLine(r.groups.length, r.rules.length, (r.permissions ?? []).filter((x) => x.private || x.read).length);
  return { line, rules, clashes: r?.clashes?.length ?? 0 };
});

const sync = computed(() => {
  const p = peers.value;
  if (!p) return null;
  const devices = p.devices.filter((d) => !d.related);
  const online = devices.filter((d) => d.online);
  const by = (v: string[]) => online.filter((d) => v.includes(d.via ?? '')).length;
  const ways = [
    by(['lan']) && S.kept.viaLan(by(['lan'])),
    by(['internet', 'tcp']) && S.kept.viaInternet(by(['internet', 'tcp'])),
    by(['tunnel']) && S.kept.viaTunnel(by(['tunnel'])),
  ].filter((w): w is string => !!w);
  const line = devices.length ? `${S.kept.connectedNow(online.length, devices.length)}${ways.length ? `: ${ways.join(', ')}` : ''}` : S.kept.noOther;
  const network = p.network ? S.kept.network[p.network.kind] : '';
  const copies = (props.facts?.backups ?? []).map((t) => (t.lastSync ? S.kept.onlineCopy(t.name, time(t.lastSync)) : S.kept.onlineNever(t.name)));
  // The releases side by side, this device's among them: who will stop syncing at the next break, before it comes. A
  // device not saying which (this one where it is not a release, as in development) is counted apart.
  const releases = new Map<string, number>();
  let unknown = 0;
  for (const r of [p.device.release, ...devices.map((d) => d.release)]) {
    if (r) releases.set(r, (releases.get(r) ?? 0) + 1);
    else unknown++;
  }
  const said = [...releases].sort((a, b) => b[1] - a[1]).map(([v, n]) => S.kept.releases(n, v));
  if (unknown) said.push(S.kept.releasesUnknown(unknown));
  const each = devices.map((d) => {
    const runs = d.release ? S.kept.device(d.name, d.release) : S.kept.deviceUnknown(d.name);
    return d.lastSynced ? `${runs}, ${S.kept.lastSynced(at(d.lastSynced))}` : runs;
  });
  return { line, network, copies, releases: said.join('; '), each, sealedRefs: !!p.people?.sealed?.sealedRefs };
});
</script>

<template>
  <fieldset class="settings-part pref-group" data-testid="workspace-kept">
    <legend>{{ S.kept.legend }}<HelpTip :text="S.kept.hint" :about="S.kept.legend" /></legend>
    <p v-if="!facts" class="muted">{{ S.kept.counting }}</p>
    <template v-else>
      <p v-if="!counted" class="pref-hint">{{ S.kept.notCounted }}</p>
      <dl class="kept">
        <div data-testid="kept-files">
          <dt>{{ S.kept.files }}</dt>
          <dd>
            <span>{{ files?.line ?? S.kept.noFiles }}</span>
            <span class="kept-about">{{ S.kept.filesAbout }}</span>
            <details v-if="files?.largest.length">
              <summary>{{ S.kept.largest }}</summary>
              <ul><li v-for="l in files.largest" :key="l.path"><span class="kept-path">{{ l.path }}</span> {{ S.images.bytes(l.bytes) }}</li></ul>
            </details>
          </dd>
        </div>
        <div data-testid="kept-history">
          <dt>{{ S.kept.history }}</dt>
          <dd>
            <span>{{ history?.line ?? S.kept.noHistory }}</span>
            <span v-if="wholeKept" data-testid="kept-whole">{{ wholeKept }}</span>
            <span class="kept-about">{{ S.kept.historyAbout }}</span>
            <details v-if="history?.by.length">
              <summary>{{ S.kept.byWhom }}</summary>
              <ul><li v-for="b in history.by" :key="b.name">{{ b.name }}: {{ S.health.versions(b.versions) }}</li></ul>
              <p class="kept-about">{{ S.kept.syncMerges }}</p>
            </details>
          </dd>
        </div>
        <div data-testid="kept-records">
          <dt>{{ S.kept.records }}</dt>
          <dd>
            <template v-if="records">
              <span>{{ records.line }}</span>
              <span>{{ records.began }}</span>
            </template>
            <span v-else>{{ S.kept.noSync }}</span>
            <span class="kept-about">{{ S.kept.recordsAbout }}</span>
            <details v-if="records?.kinds.length">
              <summary>{{ S.kept.byKind }}</summary>
              <ul><li v-for="k in records.kinds" :key="k.kind" :data-testid="`kept-kind-${k.kind}`">{{ S.kept.kinds[k.kind] ?? k.kind }}: {{ S.kept.kindRow(k.held, k.inOrder, k.lastWeek) }}</li></ul>
            </details>
          </dd>
        </div>
        <div data-testid="kept-people">
          <dt>{{ S.kept.people }}</dt>
          <dd>
            <template v-if="people">
              <span>{{ people.line }}</span>
              <span v-if="people.rules">{{ people.rules }}</span>
              <span v-if="people.clashes">{{ S.kept.clashes(people.clashes) }}</span>
            </template>
            <span v-else>{{ S.kept.noPeople }}</span>
            <span class="kept-about">{{ S.kept.peopleAbout }}</span>
          </dd>
        </div>
        <div data-testid="kept-sync">
          <dt>{{ S.kept.sync }}</dt>
          <dd>
            <template v-if="sync">
              <span v-if="sync.line">{{ sync.line }}</span>
              <span v-if="sync.network">{{ sync.network }}</span>
              <span v-if="sync.sealedRefs" data-testid="kept-sealed-refs">{{ S.kept.sealedRefs }}</span>
              <span v-for="c in sync.copies" :key="c">{{ c }}</span>
            </template>
            <span v-else>{{ S.kept.noSync }}</span>
            <span class="kept-about">{{ S.kept.syncAbout }}</span>
            <details v-if="sync">
              <summary>{{ S.kept.eachDevice }}</summary>
              <p data-testid="kept-releases">{{ sync.releases }}</p>
              <ul><li v-for="d in sync.each" :key="d">{{ d }}</li></ul>
            </details>
          </dd>
        </div>
      </dl>
    </template>
  </fieldset>
</template>

<style scoped>
.kept { display: grid; gap: var(--sp-12); margin: 0; }
.kept > div { display: grid; grid-template-columns: 11em 1fr; column-gap: var(--sp-12); }
.kept dt { font-weight: 600; }
.kept dd { margin: 0; display: grid; gap: var(--sp-2); font-variant-numeric: tabular-nums; }
.kept-about { font-size: var(--fs-12); color: var(--muted); }
.kept ul { margin: var(--sp-4) 0 0; padding-left: var(--sp-16); }
.kept details summary { font-size: var(--fs-13); cursor: pointer; }
.kept-path { overflow-wrap: anywhere; }
@media (max-width: 560px) {
  .kept > div { grid-template-columns: 1fr; }
}
</style>
