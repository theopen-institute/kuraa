// 0073's spike, step 1: what sealing costs, measured on this repository (its prose under docs/ standing for a writing
// workspace, its whole history for a large one). Run with tsx from packages/host: KURAA_SPIKE_REPO (a repository; this
// one by default), KURAA_SPIKE_COMMITS (how many prose-only commits, 150).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { sodium } from './natives.js';
import crypto from 'hypercore-crypto';
import { libgit } from '@kuraa-writer/git-native';
import { LibgitRepository } from '../../src/repositoryLibgit.js';
import { newKey } from './epochEncryption.js';

const REPO = resolve(process.env.KURAA_SPIKE_REPO ?? join(import.meta.dirname, '../../../..'));
const COMMITS = Number(process.env.KURAA_SPIKE_COMMITS ?? 150);
const TMP = mkdtempSync(join(tmpdir(), 'kuraa-measure-'));
const git = (args: string[], o: { input?: string; cwd?: string } = {}) => execFileSync('git', args, { cwd: o.cwd ?? REPO, input: o.input, maxBuffer: 1 << 30 });
const ms = (t: number) => Math.round(performance.now() - t);
const pct = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor((p / 100) * xs.length))]!;
const NONCE = 24;
const TAG = 16;
const BLOCK = 1 << 20;

async function packSizes(repo: LibgitRepository): Promise<Record<string, unknown>> {
  // Commits touching only docs/, with one parent: ordinary edits to prose.
  const out: { kuraa: number; thin: number; patch: number }[] = [];
  for (const c of git(['rev-list', '--no-merges', '-n', '3000', 'HEAD']).toString().trim().split('\n')) {
    if (out.length >= COMMITS) break;
    const files = git(['diff-tree', '--no-commit-id', '--name-only', '-r', c]).toString().trim().split('\n').filter(Boolean);
    if (!files.length || !files.every((f) => f.startsWith('docs/'))) continue;
    const file = join(TMP, `${c}.pack`);
    await repo.writePack([c], [git(['rev-parse', `${c}^`]).toString().trim()], file);
    const kuraa = statSync(file).size;
    rmSync(file);
    const thin = git(['pack-objects', '--revs', '--thin', '--stdout', '-q'], { input: `${c}\n^${c}^\n` }).length;
    const patch = git(['diff', `${c}^`, c]).length;
    out.push({ kuraa, thin, patch });
  }
  const k = out.map((o) => o.kuraa);
  const t = out.map((o) => o.thin);
  const p = out.map((o) => o.patch);
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  return {
    commits: out.length,
    kuraaPack: { median: pct(k, 50), p90: pct(k, 90), max: Math.max(...k), total: sum(k) },
    thinPack: { median: pct(t, 50), p90: pct(t, 90), max: Math.max(...t), total: sum(t) },
    patch: { median: pct(p, 50), p90: pct(p, 90) },
    kuraaOverThin: Math.round((sum(k) / sum(t)) * 10) / 10,
  };
}

function lockboxes(devices: number, spaces: number): Record<string, unknown> {
  const boxes = Array.from({ length: devices }, () => {
    const pk = Buffer.alloc(32);
    const sk = Buffer.alloc(32);
    sodium.crypto_box_keypair(pk, sk);
    return { pk, sk };
  });
  const signer = crypto.keyPair();
  // One epoch made anew: a key, its lockbox for each device (sealed, as a signed record), and the chain to the one before.
  const epoch = (space: string, n: number) => {
    const key = newKey();
    const records = boxes.map((b) => {
      const sealed = Buffer.alloc(32 + sodium.crypto_box_SEALBYTES);
      sodium.crypto_box_seal(sealed, key, b.pk);
      const body = { t: 'lockbox', space, epoch: n, for: b.pk.toString('hex'), sealed: sealed.toString('base64url') };
      return { ...body, sig: crypto.sign(Buffer.from(JSON.stringify(body)), signer.secretKey).toString('base64url') };
    });
    return records;
  };
  const t0 = performance.now();
  let bytes = 0;
  for (let s = 0; s < spaces; s++) bytes += epoch(`space-${s}`, 2).reduce((a, r) => a + JSON.stringify(r).length, 0);
  const all = ms(t0);
  // Opening one's own: the device tries the lockbox named for it.
  const one = epoch('space-x', 3)[0]!;
  const t1 = performance.now();
  for (let i = 0; i < 1000; i++) {
    const out = Buffer.alloc(32);
    sodium.crypto_box_seal_open(out, Buffer.from(one.sealed, 'base64url'), boxes[0]!.pk, boxes[0]!.sk);
  }
  return { devices, spaces, newEpochEverywhereMs: all, recordsBytes: bytes, perRecordBytes: Math.round(bytes / (devices * spaces)), openOneMicros: Math.round((ms(t1) * 1000) / 1000) };
}

async function snapshot(repo: LibgitRepository): Promise<Record<string, unknown>> {
  const head = git(['rev-parse', 'HEAD']).toString().trim();
  const key = newKey();
  // Leaving: the whole history as one pack, sealed in blocks of 1 MiB.
  let t = performance.now();
  const packFile = join(TMP, 'whole.pack');
  await repo.writePack([head], [], packFile);
  const packMs = ms(t);
  t = performance.now();
  const plain = readFileSync(packFile);
  const sealedParts: Buffer[] = [];
  for (let at = 0; at < plain.length; at += BLOCK) {
    const part = plain.subarray(at, at + BLOCK);
    const nonce = Buffer.alloc(NONCE);
    sodium.randombytes_buf(nonce);
    const out = Buffer.alloc(part.length + TAG);
    sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(out, part, null, null, nonce, key);
    sealedParts.push(nonce, out);
  }
  const sealedFile = join(TMP, 'whole.sealed');
  writeFileSync(sealedFile, Buffer.concat(sealedParts));
  const sealMs = ms(t);
  rmSync(packFile);
  // Returning: opened, taken into a repository of its own, and its files written.
  t = performance.now();
  const sealed = readFileSync(sealedFile);
  const opened: Buffer[] = [];
  for (let at = 0; at < sealed.length; ) {
    const len = Math.min(BLOCK + TAG, sealed.length - at - NONCE);
    const nonce = sealed.subarray(at, at + NONCE);
    const body = sealed.subarray(at + NONCE, at + NONCE + len);
    const out = Buffer.alloc(len - TAG);
    sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(out, null, body, null, nonce, key);
    opened.push(out);
    at += NONCE + len;
  }
  const openMs = ms(t);
  const back = join(TMP, 'back');
  git(['init', '-q', back]);
  const fresh = new LibgitRepository(libgit()!, back);
  t = performance.now();
  await fresh.takePack((async function* () {
    for (const o of opened) yield o;
  })());
  const takeMs = ms(t);
  t = performance.now();
  git(['update-ref', 'refs/heads/main', head], { cwd: back });
  git(['checkout', '-q', '-f', 'main'], { cwd: back });
  const checkoutMs = ms(t);
  const files = Number(git(['ls-files'], { cwd: back }).toString().split('\n').length);
  return {
    commits: Number(git(['rev-list', '--count', head]).toString()),
    files,
    packBytes: plain.length,
    sealedBytes: sealed.length,
    leave: { packMs, sealMs },
    return: { openMs, takeMs, checkoutMs, totalMs: openMs + takeMs + checkoutMs },
  };
}

async function main(): Promise<void> {
  const repo = new LibgitRepository(libgit()!, REPO);
  const saw = {
    packs: await packSizes(repo),
    lockboxes: [lockboxes(40, 1), lockboxes(40, 50)],
    snapshot: await snapshot(repo),
  };
  console.log(JSON.stringify(saw, null, 2));
  rmSync(TMP, { recursive: true, force: true });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
