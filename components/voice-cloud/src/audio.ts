// Audio as services give it, as the reader takes it: 16-bit mono PCM. A service is asked for PCM or WAV (all those
// worth having give one or the other); MP3 and the like would need a decoder in the host, which there is no need for.

export type Audio =
  | { format: 'pcm16'; sampleRate: number; bytes: Uint8Array }
  | { format: 'f32'; sampleRate: number; bytes: Uint8Array }
  | { format: 'wav'; bytes: Uint8Array };

export interface Pcm {
  sampleRate: number;
  pcm: Int16Array;
}

const fromS16 = (bytes: Uint8Array): Int16Array => {
  const out = new Int16Array(Math.floor(bytes.length / 2));
  const v = new DataView(bytes.buffer, bytes.byteOffset, out.length * 2);
  for (let i = 0; i < out.length; i++) out[i] = v.getInt16(i * 2, true);
  return out;
};

const fromF32 = (bytes: Uint8Array): Int16Array => {
  const n = Math.floor(bytes.length / 4);
  const v = new DataView(bytes.buffer, bytes.byteOffset, n * 4);
  const out = new Int16Array(n);
  for (let i = 0; i < n; i++) out[i] = Math.max(-32768, Math.min(32767, Math.round(v.getFloat32(i * 4, true) * 32767)));
  return out;
};

/** A WAV file's samples: 16-bit or 32-bit float PCM, its first channel. */
function fromWav(bytes: Uint8Array): Pcm {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (bytes.length < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('The voice sent audio that is not a WAV file.');
  let at = 12;
  let fmt: { format: number; channels: number; rate: number; bits: number } | null = null;
  while (at + 8 <= bytes.length) {
    const id = tag(at);
    // A streamed WAV says 0 or more than there is: the rest.
    let size = v.getUint32(at + 4, true);
    if (id === 'data' && (size === 0 || at + 8 + size > bytes.length)) size = bytes.length - at - 8;
    if (id === 'fmt ') fmt = { format: v.getUint16(at + 8, true), channels: v.getUint16(at + 10, true), rate: v.getUint32(at + 12, true), bits: v.getUint16(at + 22, true) };
    if (id === 'data') {
      if (!fmt) break;
      const data = bytes.subarray(at + 8, at + 8 + size);
      const all = fmt.format === 3 && fmt.bits === 32 ? fromF32(data) : fmt.format === 1 && fmt.bits === 16 ? fromS16(data) : null;
      if (!all) throw new Error(`The voice sent WAV audio of a kind not read here (format ${fmt.format}, ${fmt.bits} bits).`);
      if (fmt.channels === 1) return { sampleRate: fmt.rate, pcm: all };
      const mono = new Int16Array(Math.floor(all.length / fmt.channels));
      for (let i = 0; i < mono.length; i++) mono[i] = all[i * fmt.channels]!;
      return { sampleRate: fmt.rate, pcm: mono };
    }
    at += 8 + size + (size % 2);
  }
  throw new Error('The voice sent a WAV file with no audio in it.');
}

export function toPcm(a: Audio): Pcm {
  if (a.format === 'wav') return fromWav(a.bytes);
  return { sampleRate: a.sampleRate, pcm: a.format === 'f32' ? fromF32(a.bytes) : fromS16(a.bytes) };
}

/** Passages said in parts, one after another. */
export function joinPcm(parts: Pcm[]): Pcm {
  const rate = parts[0]?.sampleRate ?? 24_000;
  if (parts.some((p) => p.sampleRate !== rate)) throw new Error('The voice sent the parts of a passage at different rates.');
  const out = new Int16Array(parts.reduce((n, p) => n + p.pcm.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p.pcm, at);
    at += p.pcm.length;
  }
  return { sampleRate: rate, pcm: out };
}

export const fromBase64 = (s: string): Uint8Array => new Uint8Array(Buffer.from(s, 'base64'));
