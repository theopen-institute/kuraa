---
status: done
area: apps
---
# 0365 · Brotli under Bare

The second of the pieces [0358](0358-where-bares-time-goes.md) named before the desktop's runtime is decided (its gap 2).
The office component (0219) and the Kokoro voices (0271) unpack what they download with Node's
`zlib.createBrotliDecompress`: Brotli was chosen for the smallest downloads (0271, 0280). Bare's zlib (bare-zlib) has
gzip and deflate, not Brotli; the host under Bare said so where it was asked for (build.mjs's fills).

**Status: built.** Under Bare on a computer, `zlib.createBrotliDecompress` is there, as Node's; the components are as
they were; nothing changes under Node.

## How

Of 0358's three choices (a WebAssembly decoder, the files published as gzip, an addon of Kuraa's own), the first: it
keeps the downloads as small, and the decoder is an established one. **brotli-dec-wasm** (2.3.2; Google's decoder in Rust,
as WebAssembly, some 200 KB; MIT or Apache-2.0), decoding as a stream.

- [host-bare's brotli.ts](../../packages/host-bare/src/brotli.ts) makes `createBrotliDecompress` of it: a Transform made
  Node's way, which bare-stream takes too; an error for what is not Brotli, ends too soon or goes on past its end, as
  zlib's.
- The build ([build.mjs](../../packages/host-bare/build.mjs)) puts it in for Node's name, as it fills what else Bare
  lacks, with the decoder's bytes in the bundle (the WebAssembly compiled when first asked for).
- **Not for iOS**: iOS's V8 runs no WebAssembly, and a phone fetches no code (`refuseDownloads`, 0300). There the build
  leaves it as it was, saying it is not in Kuraa under Bare; the iOS app's bundle is as it was.

Tried: [brotli.test.ts](../../packages/host-bare/test/brotli.test.ts) (under Node: what Node's zlib packed comes out whole
in pieces of any size, and the three errors); and under Bare itself, `profile.ts micro`'s new case (`KURAA_MICRO_ONLY=
brotli`): 5 MB packed, unpacked from a file to a file through `pipeline` as a download is, and checked: 13 ms under
Bare, 13 under Node's own (load 5).

## Not done here

The downloads themselves under Bare (fetch, `Readable.fromWeb`, the components' counting stream) are tried only when a
desktop runs Bare (0358's gap 5): their code is Node's, which Bare's modules mostly take, untried end to end.
*Dropped: the desktop stays on Node ([0358](0358-where-bares-time-goes.md)).*
