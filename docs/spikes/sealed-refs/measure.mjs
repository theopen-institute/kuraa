#!/usr/bin/env node
// 0868 step 1: what sealed chains would cost, measured on a real workspace history (a copy: this only reads it).
//
//   node docs/spikes/sealed-refs/measure.mjs <git dir> [branch] > result.json
//
// The workspace's own history (the everyone-space, 0757) is replayed push by push. Each commit signed by a device
// (git's SSH signature: its public key names the device) is that device's push; unsigned commits (merges, which every
// device makes alike) come in with the next push that reaches them. Each push is measured as a real thin pack
// (`git pack-objects --revs --thin`), two ways:
//
//   alone:   built on the device's own last push only, as pack logs build now (and 0868 without its parents);
//   parents: built on that too, and on each other device's latest push that this one reaches (0868 item 3).
//
// Whole packs come as 0868 item 7 has them: once a chain's packs since its last whole pack come to as much as a whole
// pack would. What a carrier holds at the end is counted three ways: today's pack logs (two snapshots, and the packs
// after the newer), 0868 as written (`sealed-before` the previous tip: the previous chain whole), and `sealed-before`
// the previous whole pack alone. Sizes are git's packs, unsealed; sealing adds 56 bytes a blob. Large files (1 MiB or
// more) are sent once, in the push that brings them, and kept apart (`large/`): a whole pack lists them again without
// holding them, so whole packs and the size rule count the rest, and what is held counts them once, apart (`largeHeld`).
import { execFileSync } from 'node:child_process';

const repo = process.argv[2];
if (!repo) throw new Error('usage: measure.mjs <git dir> [branch]');
const g = (args, input) => execFileSync('git', ['--git-dir', repo, ...args], { input, maxBuffer: 2 ** 31 });
const text = (args, input) => g(args, input).toString('utf8').trim();
const branch = process.argv[3] ?? ['refs/heads/main', 'refs/heads/master'].find((r) => {
  try {
    text(['rev-parse', '--verify', '-q', r]);
    return true;
  } catch {
    return false;
  }
});

const BLOB_MOST = 8 * 1024 * 1024;
const LARGE = 1 << 20;

// The commits the branch reaches, oldest first, with their parents and time.
const rows = text(['log', '--reverse', '--topo-order', '--format=%H %ct %P', branch]).split('\n').filter(Boolean);
const commits = rows.map((r) => {
  const [id, ct, ...parents] = r.split(' ');
  return { id, at: Number(ct), parents };
});
const index = new Map(commits.map((c, i) => [c.id, i]));

// Who signed each: the SSH signature's public key (SSHSIG: magic, version, then the key as an SSH string).
function signerOf(id) {
  const raw = text(['cat-file', 'commit', id]);
  const m = /\ngpgsig -----BEGIN SSH SIGNATURE-----\n([\s\S]*?)\n -----END SSH SIGNATURE-----/.exec(raw);
  if (!m) return null;
  const b = Buffer.from(m[1].replace(/\s+/g, ''), 'base64');
  if (b.subarray(0, 6).toString() !== 'SSHSIG') return null;
  const len = b.readUInt32BE(10);
  return b.subarray(14, 14 + len).toString('base64').slice(-16);
}
for (const c of commits) c.by = signerOf(c.id);

// Ancestry, as bitsets: whether one commit reaches another.
const words = Math.ceil(commits.length / 32);
const anc = commits.map(() => new Uint32Array(words));
for (const [i, c] of commits.entries()) {
  anc[i][i >> 5] |= 1 << (i & 31);
  for (const p of c.parents) {
    const j = index.get(p);
    if (j === undefined) continue;
    for (let w = 0; w < words; w++) anc[i][w] |= anc[j][w];
  }
}
const reaches = (i, j) => (anc[i][j >> 5] & (1 << (j & 31))) !== 0;

const packBytes = (tip, excl, thin = true) => g(['pack-objects', '--revs', '-q', '--stdout', ...(thin ? ['--thin'] : [])], [tip, ...excl.map((x) => `^${x}`)].join('\n') + '\n').length;
const wholeCache = new Map();
const wholeBytes = (tip) => g(['pack-objects', '--revs', '-q', '--stdout', '--filter=blob:limit=1m'], `${tip}\n`).length;
const whole = (tip) => wholeCache.get(tip) ?? (wholeCache.set(tip, wholeBytes(tip)), wholeCache.get(tip));

// Large files a push brings: blobs of 1 MiB or more among the objects new to it.
function largeIn(tip, excl) {
  const objs = text(['rev-list', '--objects', '--no-object-names', tip, ...excl.map((x) => `^${x}`)]);
  if (!objs) return { count: 0, bytes: 0, ids: [] };
  const rows = text(['cat-file', '--batch-check=%(objecttype) %(objectsize) %(objectname)'], objs + '\n').split('\n');
  const ids = rows.filter((l) => l.startsWith('blob ') && Number(l.split(' ')[1]) >= LARGE).map((l) => [l.split(' ')[2], Number(l.split(' ')[1])]);
  return { count: ids.length, bytes: ids.reduce((a, [, b]) => a + b, 0), ids };
}

function chainState() {
  return { pushes: 0, sent: 0, wholes: 0, wholeSent: 0, whole: 0, since: 0, prevWhole: 0, prevSince: 0, snapOlder: 0, began: false };
}

const ways = { alone: new Map(), parents: new Map() };
// Large files already sealed, by id (item 6 sends each once: git's thin pack sends one again where the commit before
// had dropped it, as a file taken out and put back): each chain's own, alone; any chain's, with parents.
const largeSent = { alone: new Map(), parents: new Set() };
const last = new Map(); // device → its latest push (commit index)
// The sealed commits themselves, as git would keep them: each with its pack's bytes and its parents (its own last, and
// with parents the other chains' tips it built on; a whole pack none). What a carrier holds is what the refs reach,
// with `sealed-before` on the previous tip (as written) or on the previous whole pack (\`whole\`): another chain that
// built on an old commit keeps it, and all it reaches, until that chain's own next whole pack.
const dag = Object.fromEntries(['alone', 'parents'].map((w) => [w, { nodes: [], tip: new Map(), lastWhole: new Map(), before: { tip: new Map(), whole: new Map(), none: new Map() } }]));
const node = (way, bytes, parents) => dag[way].nodes.push({ bytes, parents }) - 1;
function reached(way, policy) {
  const { nodes, tip, before } = dag[way];
  const seen = new Uint8Array(nodes.length);
  const todo = [...tip.values(), ...before[policy].values()].filter((n) => n !== undefined);
  let bytes = 0;
  while (todo.length) {
    const n = todo.pop();
    if (seen[n]) continue;
    seen[n] = 1;
    bytes += nodes[n].bytes;
    todo.push(...nodes[n].parents);
  }
  return bytes;
}
const most = { alone: { tip: 0, whole: 0 }, parents: { tip: 0, whole: 0 } };
const days = new Map();
const pushes = [];
const t0 = Date.now();
for (const [i, c] of commits.entries()) {
  if (!c.by) continue;
  const own = last.get(c.by);
  const othersOf = [...last].filter(([d, j]) => d !== c.by && reaches(i, j));
  const others = othersOf.map(([, j]) => commits[j].id);
  // Its own last push always (item 8: a chain builds on its own last commit, whether or not the history it seals still
  // reaches it, as after a branch forced back); others' only where this one reaches them (item 3).
  const ownEx = own !== undefined ? [commits[own].id] : [];
  const sizes = { alone: packBytes(c.id, ownEx), parents: packBytes(c.id, [...ownEx, ...others]) };
  const largeOf = { alone: largeIn(c.id, ownEx), parents: largeIn(c.id, [...ownEx, ...others]) };
  const large = largeOf.parents.count;
  const newLarge = (way) => {
    const seen = way === 'parents' ? largeSent.parents : (largeSent.alone.get(c.by) ?? largeSent.alone.set(c.by, new Set()).get(c.by));
    let n = 0;
    for (const [id, b] of largeOf[way].ids) if (!seen.has(id)) (seen.add(id), (n += b));
    return n;
  };
  const largeNew = { alone: newLarge('alone'), parents: newLarge('parents') };
  // The pack itself, without the large files (their size as stored: they rarely compress).
  const packOf = (way) => Math.max(0, sizes[way] - largeOf[way].bytes);
  // What the push sends: its pack, and the large files new to it.
  const sends = { alone: packOf('alone') + largeNew.alone, parents: packOf('parents') + largeNew.parents };
  const day = new Date(c.at * 1000).toISOString().slice(0, 10);
  const d = days.get(day) ?? { pushes: 0, bytes: 0, objects: 0 };
  d.pushes++;
  d.bytes += sends.parents;
  // A sealed commit, its tree, its envelope, its pack in blobs of at most 8 MiB, and its large files one by one.
  d.objects += 3 + Math.max(1, Math.ceil(packOf('parents') / BLOB_MOST)) + large;
  days.set(day, d);
  for (const way of ['alone', 'parents']) {
    const map = ways[way];
    const s = map.get(c.by) ?? chainState();
    map.set(c.by, s);
    s.pushes++;
    const bytes = packOf(way);
    s.sent += bytes + largeNew[way];
    // A chain's first push: whole where it builds on nothing (alone, always), else on the chains it took (parents).
    const firstWhole = !s.began && (way === 'alone' || others.length === 0);
    s.began = true;
    const D = dag[way];
    const sealedParents = [D.tip.get(c.by), ...(way === 'parents' ? othersOf.map(([dev]) => D.tip.get(dev)) : [])].filter((n) => n !== undefined);
    const pushed = node(way, bytes, firstWhole ? [] : sealedParents);
    D.tip.set(c.by, pushed);
    if (firstWhole) {
      D.lastWhole.set(c.by, pushed);
      s.whole = bytes;
      s.wholes++;
      continue;
    }
    s.since += bytes;
    const w = whole(c.id);
    if (s.since >= (s.whole || w)) {
      const wn = node(way, w, []);
      D.before.tip.set(c.by, pushed);
      if (D.lastWhole.has(c.by)) D.before.whole.set(c.by, D.lastWhole.get(c.by));
      D.lastWhole.set(c.by, wn);
      D.tip.set(c.by, wn);
      // Item 7: replaced by a whole pack. The previous chain kept on sealed-before until the next.
      s.prevWhole = s.whole;
      s.prevSince = s.since;
      s.snapOlder = s.whole;
      s.whole = w;
      s.since = 0;
      s.wholes++;
      s.wholeSent += w;
    }
  }
  for (const way of ['alone', 'parents']) for (const policy of ['tip', 'whole']) most[way][policy] = Math.max(most[way][policy], reached(way, policy));
  pushes.push({ at: c.at, by: c.by, ...sends, large: largeNew.parents ? large : 0, pack: packOf('parents') });
  last.set(c.by, i);
}

const tip = commits.at(-1).id;
const W = whole(tip);
const sum = (m, f) => [...m.values()].reduce((a, s) => a + f(s), 0);
const held = {
  // Pack logs now: per log, its older snapshot, its newer, and the packs after (keptBy, sealedPacks.ts).
  packLogsNow: sum(ways.alone, (s) => s.snapOlder + s.whole + s.since),
  // 0868 as written: sealed-before the previous tip, so the previous chain whole.
  asWritten: { alone: sum(ways.alone, (s) => s.prevWhole + s.prevSince + s.whole + s.since), parents: sum(ways.parents, (s) => s.prevWhole + s.prevSince + s.whole + s.since) },
  // sealed-before the previous whole pack alone.
  beforeWholeOnly: { alone: sum(ways.alone, (s) => s.prevWhole + s.whole + s.since), parents: sum(ways.parents, (s) => s.prevWhole + s.whole + s.since) },
  // What the refs reach, as git keeps it: at the end, and the most at any push.
  reached: Object.fromEntries(['alone', 'parents'].map((w) => [w, { beforeTip: reached(w, 'tip'), beforeWhole: reached(w, 'whole'), mostBeforeTip: most[w].tip, mostBeforeWhole: most[w].whole, newDevice: reached(w, 'none') }])),
  // What a device new to the space fetches: each chain as it is now.
  newDevice: { alone: sum(ways.alone, (s) => s.whole + s.since), parents: sum(ways.parents, (s) => s.whole + s.since) },
};
const sent = {
  alone: sum(ways.alone, (s) => s.sent + s.wholeSent),
  parents: sum(ways.parents, (s) => s.sent + s.wholeSent),
};
const busiest = [...days].sort((a, b) => b[1].pushes - a[1].pushes)[0];
const weekly = {};
for (const p of pushes) {
  // The Monday of its week (day 0 of the epoch was a Thursday).
  const day = Math.floor(p.at / 86400);
  const wk = new Date((day - ((day + 3) % 7)) * 86400 * 1000).toISOString().slice(0, 10);
  const w = (weekly[wk] ??= { pushes: 0, alone: 0, parents: 0 });
  w.pushes++;
  w.alone += p.alone;
  w.parents += p.parents;
}
const out = {
  repo: repo.split('/').at(-1),
  branch,
  commits: commits.length,
  signed: commits.filter((c) => c.by).length,
  devices: Object.fromEntries([...ways.parents].map(([d, s]) => [d, s.pushes])),
  from: new Date(commits[0].at * 1000).toISOString().slice(0, 10),
  to: new Date(commits.at(-1).at * 1000).toISOString().slice(0, 10),
  wholeNow: W,
  wholePacks: { alone: sum(ways.alone, (s) => s.wholes), parents: sum(ways.parents, (s) => s.wholes) },
  sent,
  held,
  largeFiles: pushes.reduce((a, p) => a + p.large, 0),
  largeHeld: largeIn(tip, []).bytes,
  busiestDay: busiest ? { day: busiest[0], ...busiest[1] } : null,
  pushesPerDay: { median: [...days.values()].map((d) => d.pushes).sort((a, b) => a - b)[Math.floor(days.size / 2)], days: days.size },
  biggestPush: Math.max(...pushes.map((p) => p.parents)),
  biggestPack: Math.max(...pushes.map((p) => p.pack)),
  packsOver8MiB: pushes.filter((p) => p.pack > BLOB_MOST).length,
  weekly,
  seconds: Math.round((Date.now() - t0) / 1000),
};
console.log(JSON.stringify(out, null, 2));
