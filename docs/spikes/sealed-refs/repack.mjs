#!/usr/bin/env node
// 0868 step 1: what keeping a sealed repository costs git: a chain of `pushes` sealed commits, their blobs random bytes
// (sealed data does not compress or delta) adding up to `bytes`, each push's pack cut into blobs of at most 8 MiB.
// Times a repack of the chain as it grew (loose objects and many small packs), then replaces it by one whole commit
// (0868 item 7) and times the collection that clears the old chain.
//
//   node docs/spikes/sealed-refs/repack.mjs <dir to make it in> <pushes> <bytes>
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const [dir, pushesArg, bytesArg] = process.argv.slice(2);
const pushes = Number(pushesArg);
const bytes = Number(bytesArg);
const BLOB_MOST = 8 * 1024 * 1024;
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
const g = (args, input) => execFileSync('git', ['--git-dir', dir, ...args], { input, maxBuffer: 2 ** 31 });
g(['init', '-q', '--bare']);

// Push sizes as the history has them: most small, a few large (an exponential spread with the same mean).
const mean = bytes / pushes;
const sizes = Array.from({ length: pushes }, () => Math.max(200, Math.round(-Math.log(1 - Math.random()) * mean)));

// git fast-import: blobs, a tree each (envelope, pack/0001…), a commit each on the device's ref, in one stream.
function stream(list, ref, parentless) {
  const parts = [];
  let mark = 1;
  let prev = null;
  for (const [n, size] of list.entries()) {
    const files = [['envelope', 300]];
    for (let at = 0, k = 1; at < size; at += BLOB_MOST, k++) files.push([`pack/${String(k).padStart(4, '0')}`, Math.min(BLOB_MOST, size - at)]);
    const marks = [];
    for (const [, len] of files) {
      parts.push(Buffer.from(`blob\nmark :${mark}\ndata ${len}\n`), randomBytes(len), Buffer.from('\n'));
      marks.push(mark++);
    }
    const msg = 'sealed';
    parts.push(Buffer.from(`commit ${ref}\nmark :${mark}\ncommitter k <k> 0 +0000\ndata ${msg.length}\n${msg}\n${prev && !parentless ? `from :${prev}\n` : ''}deleteall\n`));
    files.forEach(([name], k) => parts.push(Buffer.from(`M 100644 :${marks[k]} ${name}\n`)));
    parts.push(Buffer.from('\n'));
    prev = mark++;
    void n;
  }
  return Buffer.concat(parts);
}

const time = (f) => {
  const t = Date.now();
  f();
  return (Date.now() - t) / 1000;
};
const size = () => {
  const out = g(['count-objects', '-v']).toString();
  const v = (k) => Number(new RegExp(`${k}: (\\d+)`).exec(out)[1]);
  return { looseKiB: v('size'), packKiB: v('size-pack'), packs: v('packs'), loose: v('count') };
};

// The chain as it grew: each push its own small pack, as a fetch of it leaves one (fast-import writes one pack, so
// each push is imported on its own).
const tImport = time(() => {
  let prev = null;
  for (const s of sizes) {
    const st = stream([s], 'refs/sealed/space/device', false);
    // Each push on the last: fast-import's `from` by the ref's tip.
    const withParent = prev ? Buffer.concat([st.subarray(0, st.indexOf('deleteall')), Buffer.from(`from ${prev}\n`), st.subarray(st.indexOf('deleteall'))]) : st;
    spawnSync('git', ['--git-dir', dir, 'fast-import', '--quiet', '--force'], { input: withParent });
    prev = g(['rev-parse', 'refs/sealed/space/device']).toString().trim();
  }
});
const grown = size();
const tRepack = time(() => g(['repack', '-a', '-d', '-q']));
const repacked = size();
// Item 7: the chain replaced by one whole commit (a whole pack about the size of all it held), the old one let go of.
const wholeBytes = Math.round(bytes * 0.5);
spawnSync('git', ['--git-dir', dir, 'fast-import', '--quiet', '--force'], { input: stream([wholeBytes], 'refs/sealed/space/device', true) });
const tGc = time(() => {
  g(['reflog', 'expire', '--expire=now', '--all']);
  g(['gc', '--prune=now', '-q']);
});
const collected = size();
console.log(JSON.stringify({ pushes, bytes, importSeconds: tImport, grown, repackSeconds: tRepack, repacked, wholeBytes, gcSeconds: tGc, collected }, null, 2));
