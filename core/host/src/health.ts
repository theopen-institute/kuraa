// What a workspace is made of, as counts (docs/decisions/0744-a-workspaces-health-in-settings-workspace.md), for
// Settings › Workspace's Health and Statistics, its owner's and admins': its records by kind (as this device holds
// them, how many the policy's order has settled, and how many came lately), its checkpoints (when the first was
// written, how many); its history's versions (since when, lately, by whom); its
// folder's files by kind, and the largest; what was carried in it to this version (0754). Facts alone: what is wrong among them is the page's to say, as the sync
// light's warnings are (syncTrouble.ts). Read as asked, never kept.
import { type ApartDevice, type MemberRecord, type PastVersionsFacts, pastVersionsHealth, type PastVersionsHealth, type RecordKind, type Reread, type SettledRecords } from './peers/index.js';
import { lstat, opendir } from 'node:fs/promises';
import { extname, join, relative } from 'node:path';
import type { Repository } from './repository.js';
import { carriedIn, type Carried } from './carries/index.js';
import type { HostPorts } from './host-ports.js';

const DAY_MS = 24 * 60 * 60_000;

/** One kind of record: how many this device holds, how many the policy's order has settled, and how many came lately. */
export interface RecordKindCount {
  kind: RecordKind;
  held: number;
  /** Settled: placed by the order's checkpoints (0903). */
  inOrder: number;
  /** Made in the last day, and in the last week (by when their makers say they were), of those held. */
  lastDay: number;
  lastWeek: number;
}

export interface RecordsHealth {
  /** This workspace's records this device holds (the store keeps only the latest of what says the same). */
  held: number;
  /** Made in the last day; and in the seven days before it (the week a day is weighed against). */
  lastDay: number;
  weekBefore: number;
  /** By kind, the kinds there are. */
  kinds: RecordKindCount[];
  /** The policy's order (0903): how many records it places or waits to place, how many it has settled. Null: no checkpoint yet. */
  order: { records: number; settled: number } | null;
  /** The order's checkpoints (0903): when the first was written, how many there are, and how many in the last day. */
  checkpoints: { first: number | null; count: number; lastDay: number };
}

export interface HistoryHealth {
  /** The versions its HEAD holds. */
  versions: number;
  /** When its first version was made (ms since 1970); null: none. */
  since: number | null;
  /** Versions made in the last week. */
  lastWeek: number;
  /** Versions by whom made them (their name as the version says it), the most first. */
  by: { name: string; versions: number }[];
}

/** What a file is, to the person counting them. */
export type FileKind = 'documents' | 'pictures' | 'pdfs' | 'data' | 'other';

export interface FilesHealth {
  /** How many of each kind. */
  counts: Record<FileKind, number>;
  /** Their length in all (bytes). */
  bytes: number;
  /** The largest, the largest first: each by its path in the folder. */
  largest: { path: string; bytes: number }[];
}

export interface WorkspaceHealth {
  /** Null where the workspace does not sync (no records). */
  records: RecordsHealth | null;
  /** Null where it could not be read. */
  history: HistoryHealth | null;
  files: FilesHealth | null;
  /** What carried it to how this version has it (0754) since Kuraa started here, and what could not be. */
  carries: Carried[];
  /** Its past versions of large files (0756): what this device let go of, and how whole copies last answered for it. */
  pastVersions: PastVersionsHealth | null;
  /**
   * The whole copies of it this device knows of (0756, *Whole copies* 9): the owner's to keep, said here alone. Null
   * where it does not sync.
   */
  wholeCopies: WholeCopiesHealth | null;
  /** Changes to the workspace itself in the last FROM_SERVERS_DAYS days signed by a person's server device (0870); none where it does not sync. */
  fromServers?: FromServer[];
  /** Whole sealed packs refused as not holding the whole history (0868, step 6); none where it has no sealed refs. */
  sealedRefused?: SealedRefused[];
  /** Damaged sealed copies not mended (0868): whose, and since when. */
  sealedDamaged?: SealedDamaged[];
  /** Pack logs kept still a week after this device first looked to let them go (0868, step 7): whose, and why. */
  logsKept?: LogKept[];
  /** The same records last read differently here (reading.ts), by an update: who is in, what counts; the people by name. */
  reread?: RereadHealth | null;
  /**
   * Devices not in step with this one (0846; 0962): each began a history of its own, with no commit in common with the
   * workspace's, and has not carried its work onto it yet. None where it does not sync.
   */
  apart?: ApartDevice[];
  /** What went to each device and came from it since the workspace was opened here (1158), by its key. */
  traffic?: { since: number; devices: { [key: string]: { sent: number; taken: number } } };
}

/** A reread as Health says it: the people by name (their identities' where no name is known). */
export interface RereadHealth { at: number; from: string | null; to: string | null; joined: string[]; left: string[]; roles: string[]; counts: number; countsNoMore: number }

/** The last reread (Identity.reread), its people by name as the records have them now. */
export async function rereadNamed(id: { reread(): Promise<Reread | null>; people(): Promise<{ key: string; name: string }[]> }): Promise<RereadHealth | null> {
  const r = await id.reread();
  if (!r) return null;
  const names = new Map((await id.people()).map((p) => [p.key, p.name]));
  const named = (ids: string[]) => ids.map((w) => names.get(w) || `${w.slice(0, 8)}…`);
  return { ...r, joined: named(r.joined), left: named(r.left), roles: named(r.roles) };
}

/** A whole sealed pack refused (0868, step 6): whose (this device's own: not written), why, when. */
export interface SealedRefused { name: string; here: boolean; why: string; at: number }

/** Damaged sealed copies no device has mended for a while, nor a newer full copy stands in for (0868): whose, by the member's name. */
export interface SealedDamaged {
  name: string;
  /** Since when it has been known to be damaged. */
  at: number;
}

/** An older sealed copy (a pack log) not known to be on a chain (0868, step 7): whose, and why it is kept. */
export interface LogKept { name: string; why: string }

/** A change to the workspace itself signed by a person's server device (0870): by whom, from which server, which change, when. */
export interface FromServer { by: string; server: string; what: string; at: number }

/** How far back changes signed by servers are said (0870): long enough for an owner who opens Health now and then. */
export const FROM_SERVERS_DAYS = 30;

/** The whole copies a device knows of (0756): itself, by its setting; servers, by their kind; others, by what they said. */
export interface WholeCopiesHealth {
  /** How many devices the workspace has, this one too. */
  devices: number;
  /** How many of them let past versions go (0771), relying on a whole copy: this one by its list, others by what they said. */
  relying: number;
  /** Each whole copy: its name; whether it is this device, a server; when it last said it keeps the whole history. */
  known: { name: string; here: boolean; server: boolean; said: number | null }[];
}

/** The records of a workspace counted, as this device holds them and as the policy's order has settled them. */
export function recordsHealth(all: readonly MemberRecord[], settled: SettledRecords | null, workspace: string, now = Date.now()): RecordsHealth {
  const records = all.filter((r) => r.workspace === workspace);
  const kinds = new Map<RecordKind, RecordKindCount>();
  const kind = (k: RecordKind) => {
    let c = kinds.get(k);
    if (!c) kinds.set(k, (c = { kind: k, held: 0, inOrder: 0, lastDay: 0, lastWeek: 0 }));
    return c;
  };
  let lastDay = 0;
  let weekBefore = 0;
  for (const r of records) {
    const c = kind(r.kind);
    c.held++;
    const age = now - r.at;
    if (age < DAY_MS) {
      c.lastDay++;
      lastDay++;
    } else if (age < 8 * DAY_MS) weekBefore++;
    if (age < 7 * DAY_MS) c.lastWeek++;
  }
  for (const r of settled?.placed ?? []) kind(r.kind).inOrder++;
  const checkpoints = records.filter((r) => r.kind === 'checkpoint');
  return {
    held: records.length,
    lastDay,
    weekBefore,
    kinds: [...kinds.values()].sort((a, b) => b.held - a.held || a.kind.localeCompare(b.kind)),
    order: settled?.chain.length ? { records: settled.keys.length + settled.tail.length, settled: settled.keys.length } : null,
    checkpoints: {
      first: checkpoints.length ? Math.min(...checkpoints.map((r) => r.at)) : null,
      count: checkpoints.length,
      lastDay: checkpoints.filter((r) => now - r.at < DAY_MS).length,
    },
  };
}

/** A file whose versions take room in the history: how many it has there, their length in all, and whether it is there still. */
export interface HistoryFile {
  path: string;
  versions: number;
  bytes: number;
  /** No longer in the workspace: its versions are kept all the same. */
  deleted: boolean;
}

/** Versions smaller than this are not weighed: many small ones of one file still are, from a document of this size. */
const WEIGHED_BYTES = 16 * 1024;

/**
 * The files whose versions take the most room in the history (1147), the most first. Binary files alone (pictures,
 * PDFs, office documents), each version of which is kept almost whole; a text's are kept as what changed, and weigh
 * little. A version this device let go of (0756) is not here, and not counted. A file renamed is counted under each name
 * its versions had. It walks the whole history, so it is asked for apart, as Statistics is opened.
 */
export async function historyFiles(repo: Repository, minBytes = WEIGHED_BYTES): Promise<HistoryFile[]> {
  const head = await repo.head();
  if (!head) return [];
  const by = new Map<string, HistoryFile>();
  for (const v of await repo.binaryFiles([head], [], minBytes)) {
    const f = by.get(v.path) ?? { path: v.path, versions: 0, bytes: 0, deleted: false };
    f.versions++;
    f.bytes += v.size;
    by.set(v.path, f);
  }
  const most = [...by.values()].sort((a, b) => b.bytes - a.bytes || a.path.localeCompare(b.path)).slice(0, LARGEST);
  return Promise.all(most.map(async (f) => ({ ...f, deleted: !(await repo.objectAt(head, f.path)) })));
}

/** The history's versions counted: in all, since when, lately, by whom. Null where there is none to read. */
export async function historyHealth(repo: Repository, now = Date.now()): Promise<HistoryHealth | null> {
  try {
    if (!(await repo.head())) return null;
    const commits = await repo.log({ from: ['HEAD'] });
    if (!commits.length) return null;
    const by = new Map<string, number>();
    let since = Infinity;
    let lastWeek = 0;
    for (const c of commits) {
      const at = c.author.time * 1000;
      since = Math.min(since, at);
      if (now - at < 7 * DAY_MS) lastWeek++;
      // Merges of what syncing brought are no one's work: counted in all, not by whom.
      if (c.parents.length > 1) continue;
      const name = c.author.name || c.author.email;
      by.set(name, (by.get(name) ?? 0) + 1);
    }
    return {
      versions: commits.length,
      since,
      lastWeek,
      by: [...by].map(([name, versions]) => ({ name, versions })).sort((a, b) => b.versions - a.versions || a.name.localeCompare(b.name)),
    };
  } catch {
    return null;
  }
}

const KINDS: [FileKind, Set<string>][] = [
  ['documents', new Set(['.md', '.markdown', '.txt', '.docx', '.doc', '.odt', '.rtf', '.tex', '.qmd', '.rmd', '.epub', '.html', '.htm'])],
  ['pictures', new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.avif', '.heic', '.heif', '.tif', '.tiff', '.bmp'])],
  ['pdfs', new Set(['.pdf'])],
  ['data', new Set(['.csv', '.tsv', '.json', '.xlsx', '.xls', '.ods', '.yaml', '.yml', '.xml', '.sqlite', '.db', '.parquet', '.rds', '.rdata', '.sav', '.dta', '.bib'])],
];

/** What a file is, by its name. */
export function fileKind(name: string): FileKind {
  const ext = extname(name).toLowerCase();
  return KINDS.find(([, exts]) => exts.has(ext))?.[0] ?? 'other';
}

/** How many largest files are named. */
const LARGEST = 5;

/**
 * The workspace's files, as they are in its folder: by kind, their length, and the largest. What is hidden (a name
 * beginning with a dot: Kuraa's own settings, a `.git`) and links are left out, as a person looking at the folder sees
 * it. Null where the folder is not there.
 */
export async function filesHealth(dir: string): Promise<FilesHealth | null> {
  // eslint-disable-next-line kuraa/read-not-absent -- only shown
  if (!(await lstat(dir).catch(() => null))?.isDirectory()) return null;
  const counts: Record<FileKind, number> = { documents: 0, pictures: 0, pdfs: 0, data: 0, other: 0 };
  let bytes = 0;
  const largest: { path: string; bytes: number }[] = [];
  const folders = [dir];
  for (let here = folders.pop(); here !== undefined; here = folders.pop()) {
    let d;
    try {
      d = await opendir(here);
    } catch {
      continue;
    }
    for await (const e of d) {
      if (e.name.startsWith('.')) continue;
      const path = join(here, e.name);
      if (e.isDirectory()) {
        folders.push(path);
        continue;
      }
      if (!e.isFile()) continue;
      // eslint-disable-next-line kuraa/read-not-absent -- only shown
      const s = await lstat(path).catch(() => null);
      if (!s) continue;
      counts[fileKind(e.name)]++;
      bytes += s.size;
      if (largest.length < LARGEST || s.size > largest.at(-1)!.bytes) {
        largest.push({ path: relative(dir, path).split('\\').join('/'), bytes: s.size });
        largest.sort((a, b) => b.bytes - a.bytes || a.path.localeCompare(b.path));
        largest.length = Math.min(largest.length, LARGEST);
      }
    }
  }
  return { counts, bytes, largest };
}

/** A workspace's health, all of it. */
export async function workspaceHealth(o: {
  dir: string;
  repo: Repository;
  /** Its records and their order, where it syncs. */
  peers: { workspace: string; records: () => Promise<MemberRecord[]>; settled: () => Promise<SettledRecords | null>; wholeCopies?: () => Promise<WholeCopiesHealth>; fromServers?: (since: number) => Promise<FromServer[]>; sealedRefused?: () => Promise<SealedRefused[]>; sealedDamaged?: () => Promise<SealedDamaged[]>; logsKept?: () => Promise<LogKept[]>; reread?: () => Promise<RereadHealth | null>; apart?: () => Promise<ApartDevice[]> } | null;
  /** The device's facts of past versions (device.ts, 0831 R7): how whole copies last answered, what could not come back. */
  facts: PastVersionsFacts;
  /** Whether past versions are fetched when opened here: the device's setting, as the workspace's host follows it. */
  fetched: boolean;
  now?: number;
}): Promise<WorkspaceHealth> {
  const now = o.now ?? Date.now();
  const p = o.peers;
  const [records, history, files, pastVersions, wholeCopies, fromServers, sealedRefused, sealedDamaged, logsKept, reread, apart] = await Promise.all([
    p ? Promise.all([p.records(), p.settled()]).then(([all, settled]) => recordsHealth(all, settled, p.workspace, now)) : null,
    historyHealth(o.repo, now),
    filesHealth(o.dir),
    pastVersionsHealth(o.repo, o.facts, o.fetched).catch(() => null),
    p?.wholeCopies ? p.wholeCopies().catch(() => null) : null,
    p?.fromServers ? p.fromServers(now - FROM_SERVERS_DAYS * DAY_MS).catch(() => []) : [],
    p?.sealedRefused ? p.sealedRefused().catch(() => []) : [],
    p?.sealedDamaged ? p.sealedDamaged().catch(() => []) : [],
    p?.logsKept ? p.logsKept().catch(() => []) : [],
    p?.reread ? p.reread().catch(() => null) : null,
    p?.apart ? p.apart().catch(() => []) : [],
  ]);
  return { records, history, files, carries: carriedIn(o.dir), pastVersions, wholeCopies, fromServers, sealedRefused, sealedDamaged, logsKept, reread, apart };
}

/** The health of the workspace a host serves, as asked now. */
export async function healthOf(host: Pick<HostPorts, 'dir' | 'git' | 'peers' | 'device' | 'pastVersions'>): Promise<WorkspaceHealth> {
  const peers = host.peers;
  const id = peers?.node.identity;
  const traffic = peers ? { traffic: { since: peers.node.traffic.since, devices: Object.fromEntries(peers.node.traffic.devices) } } : {};
  return { ...traffic, ...(await workspaceHealth({
    dir: host.dir,
    repo: host.git,
    peers: peers && id ? { workspace: peers.node.ws.id, records: () => id.records(), settled: () => id.settled(), wholeCopies: () => peers.node.wholeCopies(), fromServers: (since) => id.changesFromServers(since), sealedRefused: () => peers.node.sealedRefused(), sealedDamaged: () => peers.node.sealedDamaged(), logsKept: () => peers.node.logsKept(), reread: () => rereadNamed(id), apart: () => peers.apart() } : null,
    facts: host.device.pastVersions,
    fetched: host.pastVersions.fetched,
  })) };
}

/** A workspace's health in a line, for a report of what went wrong (0936): counts alone, no person nor file named. */
export function healthLine(h: WorkspaceHealth): string {
  const files = h.files ? `${Object.values(h.files.counts).reduce((n, c) => n + c, 0)} files, ${Math.round(h.files.bytes / 1e6)} MB` : 'files not read';
  const versions = h.history ? `${h.history.versions} versions, ${h.history.lastWeek} in the last week` : 'history not read';
  const r = h.records;
  const records = r ? `${r.held} records, ${r.lastDay} in the last day, ${r.order ? `${r.order.settled} of ${r.order.records} settled` : 'none settled'}, ${r.checkpoints.count} checkpoints` : 'not syncing';
  const notCarried = h.carries.filter((c) => !c.carried);
  return [
    files, versions, records,
    ...(notCarried.length ? [`not carried to this version: ${notCarried.map((c) => c.id).join(', ')}`] : []),
    ...(h.pastVersions?.lacking ? [`${h.pastVersions.lacking.versions} past versions lacking`] : []),
    ...(h.sealedRefused?.length ? [`${h.sealedRefused.length} sealed copies refused`] : []),
    ...(h.sealedDamaged?.length ? [`${h.sealedDamaged.length} sealed copies damaged`] : []),
    ...(h.apart?.length ? [`${h.apart.length} devices with a history of their own`] : []),
  ].join('; ');
}
