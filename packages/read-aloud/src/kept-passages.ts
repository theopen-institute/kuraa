// What a voice said, kept on this computer (0254; the core's until 0298): by source, its version, voice and text, so
// that a passage read again (a step back, a document read twice) costs nothing, and nothing is sent away again. In the
// feature's own folder of this computer's cache (`ctx.cacheDir()`), never in a workspace; the least lately used dropped
// once they come to more than it keeps. A passage asked for while it is being said joins it: the reader gets the next
// passage ready, then asks for it.
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { SaidPassage, Speech } from './contract.js';

/** How much is kept, at most: the oldest used goes first. About three hours of speech. */
const KEEP_BYTES = 200_000_000;

/** A passage as kept: a 4-byte length, its marks and rate as JSON, then its PCM. */
function packed(p: SaidPassage): Buffer {
  const head = Buffer.from(JSON.stringify({ sampleRate: p.sampleRate, marks: p.marks }));
  const len = Buffer.alloc(4);
  len.writeUInt32LE(head.length);
  return Buffer.concat([len, head, Buffer.from(p.pcm.buffer, p.pcm.byteOffset, p.pcm.byteLength)]);
}

function unpacked(b: Buffer): SaidPassage | null {
  if (b.length < 4) return null;
  const n = b.readUInt32LE(0);
  if (4 + n > b.length || (b.length - 4 - n) % 2) return null;
  try {
    const head = JSON.parse(b.subarray(4, 4 + n).toString('utf8')) as Omit<SaidPassage, 'pcm'>;
    const bytes = b.subarray(4 + n);
    // Copied: an Int16Array needs its own aligned buffer.
    const pcm = new Int16Array(bytes.length / 2);
    Buffer.from(pcm.buffer).set(bytes);
    return { sampleRate: head.sampleRate, marks: head.marks, pcm };
  } catch {
    return null;
  }
}

/** Passages kept in a folder, the least lately used dropped once they come to more than `limit`. */
export class KeptPassages {
  private trimming: Promise<void> | null = null;
  constructor(private readonly dir: string, private readonly limit = KEEP_BYTES) {}

  static key(source: string, version: string, voice: string, text: string): string {
    return createHash('sha256').update(`${source}\n${version}\n${voice}\n${text}`).digest('hex');
  }

  async get(key: string): Promise<SaidPassage | null> {
    const file = join(this.dir, `${key}.said`);
    const b = await readFile(file).catch(() => null);
    if (!b) return null;
    const p = unpacked(b);
    if (!p) {
      await rm(file, { force: true });
      return null;
    }
    // Used now: kept the longer.
    const now = new Date();
    await utimes(file, now, now).catch(() => undefined);
    return p;
  }

  async put(key: string, p: SaidPassage): Promise<void> {
    await mkdir(this.dir, { recursive: true });
    const tmp = join(this.dir, `${key}.${process.pid}.tmp`);
    await writeFile(tmp, packed(p));
    await rename(tmp, join(this.dir, `${key}.said`));
    this.trimming ??= this.trim().finally(() => (this.trimming = null));
  }

  private async trim(): Promise<void> {
    const files = await Promise.all(
      (await readdir(this.dir).catch(() => [] as string[])).filter((f) => f.endsWith('.said')).map(async (f) => {
        const s = await stat(join(this.dir, f)).catch(() => null);
        return s ? { f, size: s.size, used: s.mtimeMs } : null;
      }),
    );
    const kept = files.filter((x) => !!x).sort((a, b) => b.used - a.used);
    let total = 0;
    for (const k of kept) {
      total += k.size;
      if (total > this.limit) await rm(join(this.dir, k.f), { force: true });
    }
  }
}

/** One for each folder, shared by every workspace's session in the process: what is being said, joined. */
const shared = new Map<string, { kept: KeptPassages; saying: Map<string, Promise<SaidPassage>> }>();

/**
 * A passage said by read aloud's service (`read-aloud.speech`), or given as kept: asked of the voice once, however many ask at once. A passage
 * kept is given back without the voice, so without asking again what saying it needs (the person's key, their yes to
 * sending the text away): nothing is sent anywhere.
 */
export async function sayKept(dir: string, voices: Speech, workspace: string | null, source: string, voice: string, text: string, o: { around?: { before: string; after: string } }, log: (m: string) => void): Promise<SaidPassage> {
  let at = shared.get(dir);
  if (!at) shared.set(dir, (at = { kept: new KeptPassages(dir), saying: new Map() }));
  const { kept, saying } = at;
  const key = KeptPassages.key(source, voices.version(source), voice, text);
  const under = saying.get(key);
  if (under) return under;
  const p = (async () => {
    const had = await kept.get(key).catch(() => null);
    if (had) return had;
    const said = await voices.say(workspace, source, voice, text, o);
    await kept.put(key, said).catch((e: Error) => log(`a passage could not be kept: ${e.message}`));
    return said;
  })().finally(() => saying.delete(key));
  saying.set(key, p);
  return p;
}
