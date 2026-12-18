#!/usr/bin/env node
// 0868 step 1: what a device new to a space spends opening what it fetched, apart from the network: the history taken
// in as one whole pack, against every push's thin pack taken in one after another, as a chain never made whole would
// be (the worst case; item 7's whole packs keep it near the first). A push at each commit that is not a merge.
//
//   node docs/spikes/sealed-refs/catchup.mjs <git dir> <scratch dir> [branch]
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';

const [repo, scratch, branchArg] = process.argv.slice(2);
const g = (dir, args, input) => execFileSync('git', ['--git-dir', dir, ...args], { input, maxBuffer: 2 ** 31 });
const text = (args) => g(repo, args).toString().trim();
const branch = branchArg ?? ['refs/heads/main', 'refs/heads/master'].find((r) => {
  try {
    text(['rev-parse', '--verify', '-q', r]);
    return true;
  } catch {
    return false;
  }
});
const commits = text(['log', '--reverse', '--topo-order', '--format=%H %P', branch]).split('\n').map((r) => r.split(' '));
const fresh = (name) => {
  const d = `${scratch}/${name}`;
  rmSync(d, { recursive: true, force: true });
  mkdirSync(d, { recursive: true });
  g(d, ['init', '-q', '--bare']);
  return d;
};
const time = (f) => {
  const t = process.hrtime.bigint();
  f();
  return Number(process.hrtime.bigint() - t) / 1e9;
};

const tip = commits.at(-1)[0];
const whole = g(repo, ['pack-objects', '--revs', '-q', '--stdout'], `${tip}\n`);
const a = fresh('whole');
const tWhole = time(() => g(a, ['index-pack', '--stdin'], whole));

// Every push in order, each thin on the last one taken (one chain's worth: the whole history pushed bit by bit).
const b = fresh('pushes');
let prev = null;
let n = 0;
let bytes = 0;
let tPushes = 0;
// A push at each commit that is not a merge (devices sign those; merges come in with the next push).
for (const [id, ...parents] of commits) {
  if (parents.length > 1) continue;
  const pack = g(repo, ['pack-objects', '--revs', '--thin', '-q', '--stdout'], `${id}\n${prev ? `^${prev}\n` : ''}`);
  bytes += pack.length;
  tPushes += time(() => g(b, ['index-pack', '--stdin', '--fix-thin'], pack));
  prev = id;
  n++;
}
console.log(JSON.stringify({ repo: repo.split('/').at(-1), wholeBytes: whole.length, wholeSeconds: tWhole, pushes: n, pushBytes: bytes, pushesSeconds: tPushes }, null, 2));
