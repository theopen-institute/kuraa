<script setup lang="ts">
// Settings › Workspace, Statistics (0744; "How it is kept" before 1085): what the workspace is made of, layer by layer,
// each built on the one before (its files, their history, the records of who is in it, its people and rules, and how
// changes travel), each said in a line and counted, with its own longer list beneath it, a name and its count side by
// side (0900). All of it folded under its name until asked for (1085).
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
/** The files whose versions take the most room in the history (1147): read as Statistics is first opened, as it walks it all. */
const heavy = ref<{ path: string; versions: number; bytes: number; deleted: boolean }[] | null>(null);
async function opened(e: Event) {
  if (!(e.target as HTMLDetailsElement).open || heavy.value) return;
  // A host from before says none.
  heavy.value = (await props.api.historyFiles().catch(() => null))?.files ?? [];
}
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
  return { line, began, primary };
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
  const devices = p.devices;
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
  // What went to each and came from it, since the host opened the workspace (1158).
  const traffic = counted.value?.traffic;
  const each = devices.map((d) => {
    const runs = d.release ? S.kept.device(d.release) : S.kept.deviceUnknown;
    const t = traffic?.devices[d.key];
    return { key: d.key, name: d.name, said: [runs, d.lastSynced && S.kept.lastSynced(at(d.lastSynced)), t && S.kept.traffic(S.images.bytes(t.sent), S.images.bytes(t.taken))].filter(Boolean).join(', ') };
  });
  return { line, network, copies, releases: said.join('; '), each, since: traffic && each.length ? S.kept.trafficSince(at(traffic.since)) : '' };
});

/** A file's path in two: its folder, said muted and cut short first, and its name. */
const split = (path: string) => {
  const cut = path.lastIndexOf('/') + 1;
  return { folder: path.slice(0, cut), name: path.slice(cut) };
};
</script>

<template>
  <section class="settings-part" data-testid="workspace-kept">
    <details class="kept-all" @toggle="opened">
      <summary data-testid="kept-open">{{ S.kept.legend }}</summary>
      <p v-if="!facts" class="muted">{{ S.kept.counting }}</p>
      <template v-else>
        <p v-if="!counted" class="pref-hint">{{ S.kept.notCounted }}</p>
        <dl class="kept">
          <div data-testid="kept-files">
            <dt>{{ S.kept.files }}</dt>
            <dd>
              <span>{{ files?.line ?? S.kept.noFiles }}</span>
              <template v-if="files?.largest.length">
                <h5>{{ S.kept.largest }}</h5>
                <ul class="kept-list">
                  <li v-for="l in files.largest" :key="l.path" :title="l.path">
                    <span class="kept-path"><span v-if="split(l.path).folder" class="kept-folder">{{ split(l.path).folder }}</span><span class="kept-file">{{ split(l.path).name }}</span></span>
                    <span class="kept-count">{{ S.images.bytes(l.bytes) }}</span>
                  </li>
                </ul>
              </template>
            </dd>
          </div>
          <div data-testid="kept-history">
            <dt>{{ S.kept.history }}</dt>
            <dd>
              <span>{{ history?.line ?? S.kept.noHistory }}</span>
              <span v-if="wholeKept" data-testid="kept-whole">{{ wholeKept }}</span>
              <template v-if="history?.by.length">
                <h5>{{ S.kept.byWhom }}</h5>
                <ul class="kept-list">
                  <li v-for="b in history.by" :key="b.name"><span class="kept-name">{{ b.name }}</span><span class="kept-count">{{ S.health.versions(b.versions) }}</span></li>
                </ul>
              </template>
              <template v-if="heavy?.length">
                <h5>{{ S.kept.historyLargest }}</h5>
                <ul class="kept-list" data-testid="kept-history-files">
                  <li v-for="f in heavy" :key="f.path" :title="f.path">
                    <span class="kept-path"><span v-if="split(f.path).folder" class="kept-folder">{{ split(f.path).folder }}</span><span class="kept-file">{{ split(f.path).name }}</span></span>
                    <span class="kept-count">{{ S.kept.historyFile(S.health.versions(f.versions), S.images.bytes(f.bytes), f.deleted) }}</span>
                  </li>
                </ul>
              </template>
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
                <span v-for="c in sync.copies" :key="c">{{ c }}</span>
                <h5>{{ S.kept.eachDevice }}</h5>
                <span data-testid="kept-releases">{{ sync.releases }}</span>
                <ul v-if="sync.each.length" class="kept-list">
                  <li v-for="d in sync.each" :key="d.key"><span class="kept-name">{{ d.name }}</span><span class="kept-count">{{ d.said }}</span></li>
                </ul>
                <span v-if="sync.since" class="muted">{{ sync.since }}</span>
              </template>
              <span v-else>{{ S.kept.noSync }}</span>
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
            </dd>
          </div>
        </dl>
      </template>
    </details>
  </section>
</template>

<style scoped>
.kept-all > summary { width: fit-content; font-size: var(--fs-15); font-weight: 600; color: var(--text); cursor: pointer; }
.kept-all[open] > summary { margin-bottom: var(--sp-12); }
.kept { display: grid; gap: var(--sp-16); margin: 0; }
.kept > div { display: grid; grid-template-columns: 8em minmax(0, 1fr); column-gap: var(--sp-12); }
.kept dt { font-weight: 600; }
.kept dd { margin: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sp-2); font-variant-numeric: tabular-nums; }
.kept h5 { margin: var(--sp-6) 0 0; font-size: var(--fs-12); font-weight: 500; color: var(--muted); }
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
