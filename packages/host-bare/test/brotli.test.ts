// Brotli unpacked as zlib unpacks it, where Bare has no zlib.createBrotliDecompress (src/brotli.ts, 0365): what Node's
// zlib packed comes out whole, however it is cut up on the way, more than the decoder hands on at a time included; what
// is not Brotli, ends too soon, or goes on past its end is an error, as zlib's would be.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { Readable, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { brotliCompressSync, constants } from 'node:zlib';
import { brotliDecompressor } from '../src/brotli.js';

const decompress = brotliDecompressor(readFileSync(createRequire(import.meta.url).resolve('brotli-dec-wasm/web/bg.wasm')));

/** `bytes` unpacked, given in pieces of the sizes said (round and round). */
async function unpack(bytes: Uint8Array, sizes: number[]): Promise<Buffer> {
  const pieces: Buffer[] = [];
  for (let at = 0, i = 0; at < bytes.length; i++) {
    const n = sizes[i % sizes.length]!;
    pieces.push(Buffer.from(bytes.subarray(at, at + n)));
    at += n;
  }
  const out: Buffer[] = [];
  await pipeline(Readable.from(pieces), decompress(), new Writable({ write: (c: Buffer, _e, cb) => (out.push(c), cb()) }));
  return Buffer.concat(out);
}

// Some 3 MB: text that packs well, and bytes that do not.
const text = Buffer.from('The tide came in, and the boats lifted on it. '.repeat(40_000));
const noise = Buffer.alloc(1_000_000);
for (let i = 0, x = 7; i < noise.length; i++) noise[i] = x = (x * 1103515245 + 12345) & 0xff;
const whole = Buffer.concat([text, noise, text]);
const packed = brotliCompressSync(whole, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } });

describe('Brotli under Bare (0365)', () => {
  it('unpacks what zlib packed, in pieces of any size', async () => {
    expect((await unpack(packed, [packed.length])).equals(whole)).toBe(true);
    expect((await unpack(packed, [1, 7, 4096, 65_536, 3])).equals(whole)).toBe(true);
  });

  it('unpacks nothing packed to nothing', async () => {
    expect((await unpack(brotliCompressSync(Buffer.alloc(0)), [64])).length).toBe(0);
  });

  it('says so of what is not Brotli, ends too soon, or goes on past its end', async () => {
    const broken = Buffer.from(packed);
    for (let i = 100; i < 200; i++) broken[i] = broken[i]! ^ 0x5a;
    await expect(unpack(broken, [4096])).rejects.toThrow();
    await expect(unpack(packed.subarray(0, packed.length >> 1), [4096])).rejects.toThrow('ended before it was whole');
    await expect(unpack(Buffer.concat([packed, Buffer.from('more')]), [4096])).rejects.toThrow('past its end');
  });
});
