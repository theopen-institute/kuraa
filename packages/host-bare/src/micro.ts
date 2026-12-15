// The parts of a runtime the host leans on, each timed alone, under Node and under Bare (the investigation after 0323:
// where Bare's 10–25% goes). Bundled by build.mjs --measure as dist/micro.cjs (Node) and dist/micro.bundle (Bare), run
// by profile.ts, which sets each beside the other. Each case is run once to warm up, then KURAA_MICRO_ROUNDS times
// (5), its median said: `MICRO <case> <ms>` on a line of its own, and `MICRO_DONE` at the end.
//
// KURAA_MICRO_DIR is a folder to write in (made, then taken away); KURAA_MICRO_ONLY a pattern of the cases to run;
// KURAA_MICRO_BROTLI a file packed with Brotli, beside it what it unpacks to (`.br` taken off): unpacked as the office
// component and the voices unpack what they fetch, and checked (under Bare, src/brotli.ts's WebAssembly: 0365).
// With KURAA_MICRO_SERVE=1 it only serves HTTP (POST answered as the host answers a file written: the body read,
// parsed, 201 and a small JSON), says `MICRO_PORT <port>`, and profile.ts asks it from Node, as measure.ts's requests.
import { createReadStream, createWriteStream, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createBrotliDecompress } from 'node:zlib';
import { readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { Readable, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Worker } from 'node:worker_threads';
import { hashing } from '@kuraa-writer/host/sync/crypto';
import { initWorkspace, repositoryAt } from '@kuraa-writer/host';
import { libgit } from '@kuraa-writer/git-native';

const env = process.env;
const ROUNDS = Number(env.KURAA_MICRO_ROUNDS) || 5;
const ONLY = env.KURAA_MICRO_ONLY ? new RegExp(env.KURAA_MICRO_ONLY) : null;
const say = (m: string) => console.log(m);
const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]!;

/** Text that reads as prose, different in each (as measure.ts's): about 3 kB. */
function prose(i: number): string {
  const words = ['field', 'notes', 'river', 'measure', 'sample', 'morning', 'site', 'water', 'level', 'observed', 'again', 'later', 'the', 'and', 'of', 'a'];
  let s = `# Note ${i}\n\n`;
  let x = i * 2654435761;
  for (let p = 0; p < 6; p++) {
    for (let w = 0; w < 80; w++) {
      x = (x * 1103515245 + 12345) >>> 0;
      s += `${words[x % words.length]} `;
    }
    s += '\n\n';
  }
  return s;
}

async function time(name: string, run: (round: number) => unknown): Promise<void> {
  if (ONLY && !ONLY.test(name)) return;
  await run(-1);
  const ms: number[] = [];
  for (let r = 0; r < ROUNDS; r++) {
    const t0 = performance.now();
    await run(r);
    ms.push(performance.now() - t0);
  }
  say(`MICRO ${name} ${median(ms).toFixed(2)}`);
}

async function workerCases(): Promise<void> {
  // micro-worker.ts, packed as the git worker is (KURAA_MICRO_WORKER: its .cjs under Node, its .bundle under Bare).
  const w = new Worker(env.KURAA_MICRO_WORKER!);
  const pending = new Map<number, () => void>();
  w.on('message', (m: { id: number }) => {
    pending.get(m.id)?.();
    pending.delete(m.id);
  });
  let id = 0;
  const call = (args: unknown[]) => new Promise<void>((resolve) => {
    const n = ++id;
    pending.set(n, resolve);
    w.postMessage({ t: 'call', id: n, h: 1, method: 'resolve', args });
  });
  await call(['HEAD']);
  // One at a time: a call's round trip, its answer small (an oid).
  await time('worker: 5000 calls, one at a time', async () => {
    for (let i = 0; i < 5000; i++) await call(['0123456789abcdef0123456789abcdef01234567']);
  });
  // Ten at a time, as the host's requests overlap.
  await time('worker: 5000 calls, ten at a time', async () => {
    for (let i = 0; i < 5000; i += 10) await Promise.all(Array.from({ length: 10 }, () => call(['0123456789abcdef0123456789abcdef01234567'])));
  });
  // Carrying what a file write carries: a path and 3 kB of text out, back.
  const text = prose(1);
  await time('worker: 2000 calls carrying 3 kB', async () => {
    for (let i = 0; i < 2000; i++) await call([{ path: `folder/note-${i}.md`, content: text }]);
  });
  // An answer as a listing is: 5000 entries.
  const listing = Array.from({ length: 5000 }, (_, i) => ({ path: `folder-${Math.floor(i / 100)}/note-${i}.md`, oid: '0123456789abcdef0123456789abcdef01234567', mode: 0o100644, size: 3000 }));
  await time('worker: 20 calls carrying 5000 entries', async () => {
    for (let i = 0; i < 20; i++) await call([listing]);
  });
  await w.terminate();
}

/** A Node-API call's own cost: es-git's least functions, numbers in, a string in, a string out, 3 kB in. */
async function napiCases(): Promise<void> {
  const lg = libgit();
  if (!lg) throw new Error('libgit2 did not load');
  await time('napi: 200000 calls, numbers in, a boolean out', () => {
    for (let i = 0; i < 200_000; i++) lg.diffFlagsContains(i & 7, 1);
  });
  await time('napi: 200000 calls, a string in', () => {
    for (let i = 0; i < 200_000; i++) lg.isValidOid('0123456789abcdef0123456789abcdef01234567');
  });
  await time('napi: 200000 calls, a string out', () => {
    for (let i = 0; i < 200_000; i++) lg.zeroOid();
  });
  const bytes = Buffer.from(prose(1));
  await time('napi: 50000 blobs of 3 kB hashed', () => {
    for (let i = 0; i < 50_000; i++) lg.hashObjectOid('Blob' as never, bytes);
  });
}

async function gitCases(dir: string): Promise<void> {
  // A workspace of 1000 notes, committed by libgit2.
  const ws = join(dir, 'ws');
  mkdirSync(ws);
  await initWorkspace(ws, 'Micro');
  for (let i = 0; i < 1000; i++) {
    if (i % 100 === 0) mkdirSync(join(ws, `folder-${i / 100}`));
    writeFileSync(join(ws, `folder-${Math.floor(i / 100)}`, `note-${i}.md`), prose(i));
  }
  const repo = repositoryAt(ws);
  repo.setAuthor({ name: 'Micro', email: 'micro@kuraa.invalid' });
  await (repo as unknown as { commitAll(m: string): Promise<unknown> }).commitAll('Notes');
  const where = env.KURAA_GIT_THREAD === '0' ? 'in place' : 'on its thread';
  await time(`libgit2 ${where}: 2000 resolves of HEAD`, async () => {
    for (let i = 0; i < 2000; i++) await repo.resolve('HEAD');
  });
  await time(`libgit2 ${where}: 20 listings of 1000 files`, async () => {
    for (let i = 0; i < 20; i++) await repo.list('HEAD', { recursive: true });
  });
  const head = (await repo.resolve('HEAD'))!;
  const entries = await repo.list('HEAD', { recursive: true });
  const blobs = entries.filter((e) => e.type === 'blob').slice(0, 500).map((e) => e.oid);
  await time(`libgit2 ${where}: 500 blobs read`, async () => {
    for (const b of blobs) await repo.read(b);
  });
  await time(`libgit2 ${where}: 200 blobs written`, async (r) => {
    for (let i = 0; i < 200; i++) await repo.writeBlob(prose(10_000 + r * 1000 + i));
  });
  void head;
  repo.close();
}

async function main(): Promise<void> {
  const dir = env.KURAA_MICRO_DIR!;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const runtime = 'Bare' in globalThis ? 'bare' : 'node';
  say(`MICRO_RUNTIME ${runtime}`);
  try {
    if (env.KURAA_MICRO_SERVE === '1') return await serve();
    // —— JavaScript alone ——
    await time('js: 5000 notes made, as JSON, words counted', () => {
      const texts = Array.from({ length: 5000 }, (_, i) => prose(i));
      const back = JSON.parse(JSON.stringify(texts.map((text, i) => ({ path: `note-${i}.md`, text })))) as { text: string }[];
      let words = 0;
      for (const { text } of back) words += text.split(/\s+/).filter((w) => /^[a-z]+$/.test(w)).length;
      if (!words) throw new Error('none');
    });
    const texts = Array.from({ length: 2000 }, (_, i) => prose(i));
    // —— Buffers and text ——
    await time('buffer: 20000 strings to UTF-8 (3 kB)', () => {
      for (let i = 0; i < 20000; i++) Buffer.from(texts[i % 2000]!, 'utf8');
    });
    const bufs = texts.map((t) => Buffer.from(t));
    await time('buffer: 20000 UTF-8 to strings (3 kB)', () => {
      for (let i = 0; i < 20000; i++) bufs[i % 2000]!.toString('utf8');
    });
    await time('buffer: 20000 TextEncoder/TextDecoder (3 kB)', () => {
      const e = new TextEncoder();
      const d = new TextDecoder();
      for (let i = 0; i < 20000; i++) d.decode(e.encode(texts[i % 2000]!));
    });
    await time('buffer: 50000 small concats and slices', () => {
      for (let i = 0; i < 50000; i++) Buffer.concat([bufs[i % 2000]!.subarray(0, 64), bufs[(i + 1) % 2000]!.subarray(0, 64)]).toString('hex');
    });
    // —— Hashing, through the host's own crypto (0321): native under each ——
    await time('crypto: 20000 SHA-1 of 3 kB', () => {
      for (let i = 0; i < 20000; i++) hashing('sha1').update(bufs[i % 2000]!).digest();
    });
    await time('crypto: 100000 SHA-256 of 64 B', () => {
      const small = bufs[0]!.subarray(0, 64);
      for (let i = 0; i < 100000; i++) hashing('sha256').update(small).digest();
    });
    // —— The file system ——
    const fsd = join(dir, 'fs');
    mkdirSync(fsd);
    for (let f = 0; f < 20; f++) mkdirSync(join(fsd, `d${f}`));
    const path = (i: number) => join(fsd, `d${i % 20}`, `n${i}.md`);
    await time('fs sync: 2000 files written', () => {
      for (let i = 0; i < 2000; i++) writeFileSync(path(i), texts[i]!);
    });
    await time('fs sync: 2000 files read', () => {
      for (let i = 0; i < 2000; i++) readFileSync(path(i), 'utf8');
    });
    await time('fs sync: 20000 stats', () => {
      for (let i = 0; i < 20000; i++) statSync(path(i % 2000));
    });
    await time('fs sync: 500 listings of a folder of 100', () => {
      for (let i = 0; i < 500; i++) readdirSync(join(fsd, `d${i % 20}`), { withFileTypes: true });
    });
    await time('fs async: 2000 files written, ten at a time', async () => {
      for (let i = 0; i < 2000; i += 10) await Promise.all(Array.from({ length: 10 }, (_, j) => writeFile(path(i + j), texts[i + j]!)));
    });
    await time('fs async: 2000 files read, ten at a time', async () => {
      for (let i = 0; i < 2000; i += 10) await Promise.all(Array.from({ length: 10 }, (_, j) => readFile(path(i + j), 'utf8')));
    });
    await time('fs async: 2000 files read, one at a time', async () => {
      for (let i = 0; i < 2000; i++) await readFile(path(i), 'utf8');
    });
    await time('fs async: 10000 stats, ten at a time', async () => {
      for (let i = 0; i < 10000; i += 10) await Promise.all(Array.from({ length: 10 }, (_, j) => stat(path((i + j) % 2000))));
    });
    await time('fs async: 500 listings of a folder of 100', async () => {
      for (let i = 0; i < 500; i++) await readdir(join(fsd, `d${i % 20}`), { withFileTypes: true });
    });
    // —— The event loop ——
    await time('loop: 1000000 promises awaited', async () => {
      for (let i = 0; i < 1_000_000; i++) await Promise.resolve(i);
    });
    await time('loop: 50000 setImmediate', async () => {
      for (let i = 0; i < 50000; i++) await new Promise((r) => setImmediate(r));
    });
    await time('loop: 2000 setTimeout 0', async () => {
      for (let i = 0; i < 2000; i++) await new Promise((r) => setTimeout(r, 0));
    });
    // —— Streams ——
    // (Readable.from a generator into a Node-style Writable, (chunk, encoding, callback), throws in bare-stream's
    // Writable under Bare 1.39 (byteLength of an entry not there), uncaught: so a Readable that pushes.)
    await time('stream: 100000 chunks piped', async () => {
      let n = 0;
      let i = 0;
      await pipeline(new Readable({ read() {
        this.push(i < 100000 ? bufs[i++ % 2000]!.subarray(0, 256) : null);
      } }), new Writable({ write(c: Buffer, _e, cb) {
        n += c.length;
        cb();
      } }));
      if (!n) throw new Error('none');
    });
    if (env.KURAA_MICRO_FROM === '1') {
      await time('stream: Readable.from piped', async () => {
        await pipeline(Readable.from((function* () {
          for (let i = 0; i < 1000; i++) yield bufs[i % 2000]!.subarray(0, 256);
        })()), new Writable({ write(_c: Buffer, _e, cb) {
          cb();
        } }));
      });
    }
    // —— Brotli, from a file to a file, as a download is unpacked (0365) ——
    const packed = env.KURAA_MICRO_BROTLI;
    if (packed) {
      const whole = readFileSync(packed.replace(/\.br$/, ''));
      await time(`brotli: ${Math.round(whole.length / 1e6)} MB unpacked, file to file`, async (round) => {
        const out = join(dir, `unpacked-${round}`);
        await pipeline(createReadStream(packed), createBrotliDecompress(), createWriteStream(out));
        if (!readFileSync(out).equals(whole)) throw new Error('Brotli: not what was packed');
      });
    }
    // —— A worker's round trip, as every libgit2 call makes (0266) ——
    if (!ONLY || ONLY.test('worker')) await workerCases();
    // —— libgit2 ——
    if (!ONLY || ONLY.test('napi')) await napiCases();
    if (!ONLY || ONLY.test('libgit2')) await gitCases(dir);
  } finally {
    if (env.KURAA_MICRO_SERVE !== '1') {
      rmSync(dir, { recursive: true, force: true });
      say('MICRO_DONE');
    }
  }
}

/** Serving as the host serves a file written: the body read and parsed, answered 201 with a little JSON. */
async function serve(): Promise<void> {
  const server = createServer((req, res) => {
    if (req.url === '/quit') {
      res.end();
      setTimeout(() => process.exit(0), 10);
      return;
    }
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { path: string };
      const out = JSON.stringify({ path: body.path, oid: '0123456789abcdef0123456789abcdef01234567' });
      res.writeHead(201, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(out) });
      res.end(out);
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  say(`MICRO_PORT ${(server.address() as { port: number }).port}`);
}

main().catch((e: Error) => {
  console.error(`MICRO_FAILED ${e.stack ?? e.message}`);
  process.exit(1);
});
