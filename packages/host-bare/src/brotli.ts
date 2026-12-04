// zlib.createBrotliDecompress under Bare (0365, the second of 0358's pieces): bare-zlib has gzip and deflate, not
// Brotli, which the office component and the Kokoro voices unpack what they download with (0271, 0280). Made of
// brotli-dec-wasm (Google's decoder, in Rust, as WebAssembly: some 200 KB), as a stream Node's way, which bare-stream
// takes too. Not on iOS, whose V8 runs no WebAssembly; nor does a phone fetch such code (refuseDownloads): the build
// gives it there as it was, saying it is not in Kuraa under Bare (build.mjs).
import { Transform, type TransformCallback } from 'node:stream';
import { BrotliDecStream, BrotliStreamResultCode, initSync } from 'brotli-dec-wasm/web';

/** How much it hands on at a time, at most. */
const OUT = 1 << 20;

/** A decompressor of Brotli, as zlib's: bytes in, bytes out, an error for what is not Brotli or ends before it does. */
class BrotliDecompress extends Transform {
  private readonly dec = new BrotliDecStream();
  private done = false;

  override _transform(chunk: Buffer, _encoding: BufferEncoding, cb: TransformCallback): void {
    try {
      let input = new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength);
      for (;;) {
        if (this.done) {
          if (input.byteLength) throw new Error('Brotli data goes on past its end');
          break;
        }
        const r = this.dec.dec(input, OUT);
        const { code, input_offset: used } = r;
        if (r.buf.byteLength) this.push(Buffer.from(r.buf));
        r.free();
        input = input.subarray(used);
        if (code === BrotliStreamResultCode.ResultSuccess) this.done = true;
        else if (code !== BrotliStreamResultCode.NeedsMoreOutput) break;
      }
      cb();
    } catch (e) {
      cb(e instanceof Error ? e : new Error(`Brotli data could not be read (${String(e)})`));
    }
  }

  override _flush(cb: TransformCallback): void {
    this.dec.free();
    cb(this.done ? null : new Error('Brotli data ended before it was whole'));
  }
}

let ready = false;

/** zlib.createBrotliDecompress, given the decoder's WebAssembly (its bytes: the build puts them in). */
export function brotliDecompressor(wasm: Uint8Array): () => Transform {
  return () => {
    if (!ready) {
      initSync({ module: wasm });
      ready = true;
    }
    return new BrotliDecompress();
  };
}
