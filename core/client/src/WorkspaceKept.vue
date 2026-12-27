<script setup lang="ts">
// Settings › Workspace, How it is kept (0744): what the workspace is made of, layer by layer, each built on the one
// before (its files, their history, the records of who is in it, its people and rules, and how changes travel), each
// said in a sentence and counted; the longer lists folded under one Details, each a name and its count side by side
// (0900), so the part stays under a window high (0722).
// For its owner and admins; the facts are its section's, read as it opens (workspaceHealth.ts).
// And what its owner does to the record of who is in it, on the primary device (the owner, 25
// December: here, not among People's buttons): another device of theirs made the primary one (1013), and the record
// tidied (1020), each asked first.
import { computed, ref } from 'vue';
import type { HostApi } from './api.js';
import { askConfirm } from './ask.js';
import { useAction } from './actions.js';
import ErrorBanner from './ErrorBanner.vue';
import { time } from './labels.js';
import { S } from './strings.js';
import { wholeKeptLine, type HealthFacts } from './workspaceHealth.js';
import { blockedSaid } from './peopleView.js';

const props = defineProps<{ api: HostApi; facts: HealthFacts | null }>();
const emit = defineEmits<{ changed: [] }>();
const { busy, error, act } = useAction(async () => emit('changed'));

const named = (o: { key: string; name: string }) => o.name || o.key.slice(0, 8);
/** With several to choose from: the one chosen, while choosing. */
const choosing = ref<string | null>(null);
/** Another of your devices made the primary one (1013): passed on by this one, asked first. With several, chosen first. */
async function orderElsewhere() {
  const [only, more] = others.value;
  if (!only) return;
  if (more) {
    choosing.value = only.key;
    return;
  }
  await orderTo(only);
}
async function orderTo(to: { key: string; name: string } | undefined) {
  if (!to || !(await askConfirm(S.devices.orderToAsk(named(to)), S.devices.orderToButton))) return;
  choosing.value = null;
  await act(() => props.api.orderHere(false, to.key));
}
/** The record of changes tidied by hand (1020): asked first, as invitation links not used yet stop working. */
async function beginAgain() {
  if (await askConfirm(S.devices.tidyAsk, S.devices.tidyButton)) await act(() => props.api.beginAgain());
}

const at = (ms: number) => time(new Date(ms).toISOString());
const counted = computed(() => props.facts?.counted ?? null);
const peers = computed(() => (props.facts?.peers?.enabled ? props.facts.peers : null));
/** The owner's other devices the primary one can be: each by its signing key, as it names itself. */
const others = computed<{ key: string; name: string }[]>(() => peers.value?.settling?.moveTo ?? []);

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
/** Where the whole history is kept (0771), said here since Health shows nothing when all is well (0876). */
const wholeKept = computed(() => (props.facts ? wholeKeptLine(props.facts) : null));

const records = computed(() => {
  const r = counted.value?.records;
  if (!r) return null;
  const line = r.order ? S.kept.recordsLine(r.held, r.order.settled, r.order.records) : S.diskUse.recordCount(r.held);
  const began = r.checkpoints.first ? `${S.kept.orderBegan(at(r.checkpoints.first))} ${S.kept.checkpoints(r.checkpoints.count)}` : S.kept.noOrder;
  // Which device is the primary one (1013): this one, another by its name, or none said.
  const s = peers.value?.settling;
  const primary = s?.writer === 'here' ? S.kept.confirmedHere : s?.writer === 'elsewhere' ? (s.writerName ? S.kept.confirmedOn(s.writerName) : S.kept.confirmedElsewhere) : '';
  return { line, began, kinds: r.kinds, primary };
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
  // Blocked, said by what still syncs, as People says it (0953).
  const network = !p.network ? '' : p.network.kind === 'unreachable' ? blockedSaid(p) : S.kept.network[p.network.kind];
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
    const runs = d.release ? S.kept.device(d.release) : S.kept.deviceUnknown;
    return { key: d.key, name: d.name, said: d.lastSynced ? `${runs}, ${S.kept.lastSynced(at(d.lastSynced))}` : runs };
  });
  return { line, network, copies, releases: said.join('; '), each, sealedRefs: !!p.people?.sealed?.sealedRefs };
});

/** A file's path in two: its folder, said muted and cut short first, and its name. */
const split = (path: string) => {
  const cut = path.lastIndexOf('/') + 1;
  return { folder: path.slice(0, cut), name: path.slice(cut) };
};
</script>

<template>
  <fieldset class="settings-part pref-group" data-testid="workspace-kept">
    <legend>{{ S.kept.legend }}</legend>
    <p v-if="!facts" class="muted">{{ S.kept.counting }}</p>
    <template v-else>
      <p v-if="!counted" class="pref-hint">{{ S.kept.notCounted }}</p>
      <dl class="kept">
        <div data-testid="kept-files">
          <dt>{{ S.kept.files }}</dt>
          <dd>
            <span>{{ files?.line ?? S.kept.noFiles }}</span>
          </dd>
        </div>
        <div data-testid="kept-history">
          <dt>{{ S.kept.history }}</dt>
          <dd>
            <span>{{ history?.line ?? S.kept.noHistory }}</span>
            <span v-if="wholeKept" data-testid="kept-whole">{{ wholeKept }}</span>
          </dd>
        </div>
        <div data-testid="kept-records">
          <dt>{{ S.kept.records }}</dt>
          <dd>
            <template v-if="records">
              <span>{{ records.line }}</span>
              <span>{{ records.began }}</span>
              <span v-if="records.primary" data-testid="kept-primary">{{ records.primary }}</span>
            </template>
            <span v-else>{{ S.kept.noSync }}</span>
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
          </dd>
        </div>
      </dl>
      <ErrorBanner v-if="error" :error="error" inline />
      <div v-if="peers?.settling?.writer === 'here'" class="menu-actions">
        <template v-if="peers.settling.canMove && choosing !== null">
          <select v-model="choosing" :aria-label="S.devices.orderToChoose" :disabled="busy" data-testid="order-to">
            <option v-for="o in others" :key="o.key" :value="o.key">{{ named(o) }}</option>
          </select>
          <button type="button" :disabled="busy" data-testid="order-to-ok" @click="orderTo(others.find((o) => o.key === choosing))">{{ S.devices.orderToButton }}</button>
          <button type="button" :disabled="busy" @click="choosing = null">{{ S.common.cancel }}</button>
        </template>
        <button v-else-if="peers.settling.canMove" type="button" :disabled="busy" data-testid="order-elsewhere" @click="orderElsewhere">{{ S.devices.orderElsewhere }}</button>
        <button type="button" :disabled="busy" data-testid="begin-again" @click="beginAgain">{{ S.devices.tidy }}</button>
      </div>
      <!-- The longer lists, under one Details (0900): each a name on the left, its count on the right. -->
      <details v-if="files?.largest.length || history?.by.length || records?.kinds.length || sync" class="kept-details" data-testid="kept-details">
        <summary>{{ S.kept.details }}</summary>
        <template v-if="files?.largest.length">
          <h4 class="menu-subhead">{{ S.kept.largest }}</h4>
          <ul class="kept-list">
            <li v-for="l in files.largest" :key="l.path" :title="l.path">
              <span class="kept-path"><span class="kept-folder">{{ split(l.path).folder }}</span><span class="kept-file">{{ split(l.path).name }}</span></span>
              <span class="kept-count">{{ S.images.bytes(l.bytes) }}</span>
            </li>
          </ul>
        </template>
        <template v-if="history?.by.length">
          <h4 class="menu-subhead">{{ S.kept.byWhom }}</h4>
          <ul class="kept-list">
            <li v-for="b in history.by" :key="b.name"><span class="kept-name">{{ b.name }}</span><span class="kept-count">{{ S.health.versions(b.versions) }}</span></li>
          </ul>
        </template>
        <template v-if="records?.kinds.length">
          <h4 class="menu-subhead">{{ S.kept.byKind }}</h4>
          <ul class="kept-list">
            <li v-for="k in records.kinds" :key="k.kind" :data-testid="`kept-kind-${k.kind}`"><span class="kept-name">{{ S.kept.kinds[k.kind] ?? k.kind }}</span><span class="kept-count">{{ S.kept.kindRow(k.held, k.inOrder, k.lastWeek) }}</span></li>
          </ul>
        </template>
        <template v-if="sync">
          <h4 class="menu-subhead">{{ S.kept.eachDevice }}</h4>
          <p class="kept-about" data-testid="kept-releases">{{ sync.releases }}</p>
          <ul class="kept-list">
            <li v-for="d in sync.each" :key="d.key"><span class="kept-name">{{ d.name }}</span><span class="kept-count">{{ d.said }}</span></li>
          </ul>
        </template>
      </details>
    </template>
  </fieldset>
</template>

<style scoped>
.kept { display: grid; gap: var(--sp-12); margin: 0; }
.kept > div { display: grid; grid-template-columns: 11em 1fr; column-gap: var(--sp-12); }
.kept dt { font-weight: 600; }
.kept dd { margin: 0; display: grid; gap: var(--sp-2); font-variant-numeric: tabular-nums; }
.kept-about { font-size: var(--fs-12); color: var(--muted); }
.kept-details { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sp-4); margin-top: var(--sp-12); }
.kept-details summary { width: fit-content; font-size: var(--fs-13); cursor: pointer; }
.kept-details .menu-subhead { margin-top: var(--sp-8); }
/* A name and its count in two columns, without bullets: a path's folder muted and cut short first, its whole in the title. */
.kept-list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sp-2); font-size: var(--fs-13); font-variant-numeric: tabular-nums; }
.kept-list li { display: flex; align-items: baseline; gap: var(--sp-12); }
.kept-name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.kept-path { flex: 1; min-width: 0; display: flex; white-space: nowrap; }
.kept-folder { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; color: var(--muted); }
.kept-file { flex: 0 0 auto; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
.kept-count { flex: none; margin-left: auto; text-align: right; color: var(--muted); white-space: nowrap; }
@media (max-width: 560px) {
  .kept > div { grid-template-columns: minmax(0, 1fr); }
  /* A name of several words, or a server's address, and what is said of it do not fit side by side: one under the other. */
  .kept-list { gap: var(--sp-8); }
  .kept-list li { flex-direction: column; align-items: stretch; gap: 0; }
  .kept-count { margin-left: 0; text-align: left; white-space: normal; }
}
</style>
