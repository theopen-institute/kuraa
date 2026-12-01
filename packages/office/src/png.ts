// A tile's pixels as a PNG (decision 0200), with nothing but Node's zlib: 8-bit RGBA, each row filtered by the
// difference from the row above (filter 2), which suits a page of text, then deflated.
import { crc32, deflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function chunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(data, crc32(head.subarray(4))) >>> 0, 0);
  return Buffer.concat([head, data, crc]);
}

/** RGBA pixels, `width` × `height`, as a PNG. */
export function encodePng(rgba: Uint8Array, width: number, height: number): Uint8Array {
  const row = width * 4;
  if (rgba.length < row * height) throw new Error('Not enough pixels for the size said.');
  const raw = Buffer.alloc((row + 1) * height);
  for (let y = 0; y < height; y++) {
    const out = y * (row + 1);
    const at = y * row;
    if (y === 0) {
      raw[out] = 0;
      raw.set(rgba.subarray(at, at + row), out + 1);
    } else {
      raw[out] = 2;
      for (let x = 0; x < row; x++) raw[out + 1 + x] = (rgba[at + x]! - rgba[at - row + x]!) & 0xff;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const png = Buffer.concat([SIGNATURE, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
  return new Uint8Array(png.buffer, png.byteOffset, png.byteLength);
}
