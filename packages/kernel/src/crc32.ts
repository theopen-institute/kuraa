// CRC-32 as zlib reckons it: Node's zlib.crc32 where Bare's zlib has none (the phone's build fills it from this,
// packages/host-bare/src/fills.ts). Of neither the DOM nor Node. (A PNG chunk's check is the image format's own, 0630.)

const TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

/** CRC-32 of bytes, or of a string's UTF-8, going on from `value` (zlib.crc32's). */
export function crc32(data: Uint8Array | string, value = 0): number {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  let c = ~value >>> 0;
  for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8);
  return ~c >>> 0;
}
