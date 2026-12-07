// What Bare's modules (through bare-node-runtime's map) lack of Node's that the host, or what it bundles, uses: put in
// for Node's own names by the build (build.mjs), only where Bare's module has none (0265). Each is a small part of
// Node, made from what Bare has. (Starting a program, on a computer, src/child-process.ts: 0366.)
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

/** What is not in Kuraa under Bare at all: said where it is asked for, not where the host starts. */
export function notUnderBare(name: string): (...args: unknown[]) => never {
  return () => {
    throw new Error(`${name} is not in Kuraa under Bare`);
  };
}

/**
 * async_hooks.AsyncLocalStorage, which bare-async-hooks has not (Bare carries no async context): a store held from
 * `run` until what it ran settles, the latest held the one got. Less than Node's: something else running in that time
 * gets it too, where Node's gives it only to what `run` started. The host holds in one only an identity line pasted for
 * the act in hand (person.ts, withIdentityLine, 0454), the person's own on their own device.
 */
export class AsyncLocalStorage<T> {
  #held: { store: T }[] = [];

  getStore(): T | undefined {
    return this.#held.at(-1)?.store;
  }

  run<R, A extends unknown[]>(store: T, act: (...args: A) => R, ...args: A): R {
    const entry = { store };
    this.#held.push(entry);
    const drop = () => {
      const at = this.#held.indexOf(entry);
      if (at >= 0) this.#held.splice(at, 1);
    };
    let r: R;
    try {
      r = act(...args);
    } catch (e) {
      drop();
      throw e;
    }
    if (r && typeof (r as { then?: unknown }).then === 'function') return Promise.resolve(r).finally(drop) as R;
    drop();
    return r;
  }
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
