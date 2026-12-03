// What Bare's modules (through bare-node-runtime's map) lack of Node's that the host, or what it bundles, uses: put in
// for Node's own names by the build (build.mjs), only where Bare's module has none (0265). Each is a small part of
// Node, made from what Bare has; what a phone cannot do (start a program) said as Node says a program is not there.
import { createHmac, randomBytes } from 'node:crypto';
import { EventEmitter } from 'node:events';

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

/** zlib.crc32: CRC-32 as zlib reckons it, of bytes or a string's UTF-8, going on from `value`. */
export function crc32(data: Uint8Array | string, value = 0): number {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  let c = ~value >>> 0;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8);
  return ~c >>> 0;
}

/** crypto.randomInt: an integer from `min` (default 0) up to, not including, `max`, every one as likely. */
export function randomInt(min: number, max?: number): number {
  if (max === undefined) [min, max] = [0, min];
  const range = max - min;
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || range <= 0 || range > 2 ** 48) throw new RangeError(`randomInt(${min}, ${max}): not a range it takes`);
  // Six random bytes, drawn again past the last whole multiple of the range: none more likely than another.
  const limit = 2 ** 48 - (2 ** 48 % range);
  for (;;) {
    const v = randomBytes(6).readUIntBE(0, 6);
    if (v < limit) return min + (v % range);
  }
}

/** crypto.hkdfSync (RFC 5869), by HMAC: what pairing by words derives its keys by (0171). */
export function hkdfSync(digest: string, ikm: Uint8Array | string, salt: Uint8Array | string, info: Uint8Array | string, keylen: number): ArrayBuffer {
  const bytes = (v: Uint8Array | string) => (typeof v === 'string' ? Buffer.from(v, 'utf8') : Buffer.from(v));
  const size = createHmac(digest, Buffer.alloc(0)).digest().length;
  const prk = createHmac(digest, bytes(salt).length ? bytes(salt) : Buffer.alloc(size)).update(bytes(ikm)).digest();
  const out = Buffer.alloc(keylen);
  let previous = Buffer.alloc(0);
  for (let i = 0, at = 0; at < keylen; i++) {
    previous = createHmac(digest, prk).update(Buffer.concat([previous, bytes(info), Buffer.from([i + 1])])).digest();
    at += previous.copy(out, at);
  }
  return out.buffer.slice(out.byteOffset, out.byteOffset + keylen);
}

/** The error Node gives where a program is not there: what a phone says of every program (it starts none). */
function noProgram(file: string): NodeJS.ErrnoException {
  const e: NodeJS.ErrnoException = new Error(`spawn ${file} ENOENT: no program starts here (Kuraa under Bare)`);
  e.code = 'ENOENT';
  e.syscall = `spawn ${file}`;
  e.path = file;
  return e;
}

/** child_process.execFile: its callback told, as for a program that is not there; a process that has ended at once. */
export function execFile(file: string, ...rest: unknown[]): EventEmitter {
  const done = rest.find((r): r is (e: Error, out: string, err: string) => void => typeof r === 'function');
  const child = new EventEmitter();
  queueMicrotask(() => {
    const e = noProgram(file);
    done?.(e, '', '');
    // Node's execFile listens for its child's error itself: never an uncaught one, only to whoever else listens.
    if (child.listenerCount('error')) child.emit('error', e);
  });
  return child;
}

/** child_process.execFileSync: thrown, as for a program that is not there. */
export function execFileSync(file: string): never {
  throw noProgram(file);
}

/** What is not in Kuraa under Bare at all: said where it is asked for, not where the host starts. */
export function notUnderBare(name: string): (...args: unknown[]) => never {
  return () => {
    throw new Error(`${name} is not in Kuraa under Bare`);
  };
}

interface Handle {
  read(buffer: Buffer, offset: number, length: number, position?: number | null): Promise<number | { bytesRead: number }>;
  write(buffer: Buffer, offset: number, length: number, position?: number | null): Promise<number | { bytesWritten: number }>;
  readFile?: unknown;
  writeFile?: unknown;
}

/**
 * A file handle given readFile and writeFile, which bare-fs's have not, made of its read and write (on its kind, once:
 * every handle after has them).
 */
export function fillHandle<T>(fh: T): T {
  const kind = Object.getPrototypeOf(fh) as Handle;
  if (!kind.writeFile) {
    kind.writeFile = async function writeFile(this: Handle, data: string | Uint8Array, o?: BufferEncoding | { encoding?: BufferEncoding | null }) {
      const encoding = (typeof o === 'string' ? o : o?.encoding) ?? 'utf8';
      const buf = typeof data === 'string' ? Buffer.from(data, encoding) : Buffer.from(data.buffer, data.byteOffset, data.byteLength);
      for (let at = 0; at < buf.length; ) {
        const r = await this.write(buf, at, buf.length - at);
        at += typeof r === 'number' ? r : r.bytesWritten;
      }
    };
  }
  if (!kind.readFile) {
    kind.readFile = async function readFile(this: Handle, o?: BufferEncoding | { encoding?: BufferEncoding | null }) {
      const encoding = typeof o === 'string' ? o : o?.encoding;
      const chunks: Buffer[] = [];
      for (;;) {
        const b = Buffer.alloc(64 * 1024);
        const r = await this.read(b, 0, b.length);
        const n = typeof r === 'number' ? r : r.bytesRead;
        if (!n) break;
        chunks.push(b.subarray(0, n));
      }
      const all = Buffer.concat(chunks);
      return encoding ? all.toString(encoding) : all;
    };
  }
  return fh;
}
