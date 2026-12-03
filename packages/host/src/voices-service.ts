// The core's `voices` service (0254): the voices the run components bring (Kokoro), for the reader in the page, on a
// host that is its person's own. What a voice said is kept on this computer, by source, its version, voice and text,
// so that a passage read again (a step back, a document read twice) costs nothing; never in a workspace. A passage
// asked for while it is being said joins it: the reader gets the next passage ready, then asks for it.
//
//   KURAA_VOICES_CACHE   the folder passages are kept in (tests), instead of the computer's cache
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import type { RendererDownload, SaidPassage, VoiceSource, VoiceSourceState, VoicesService } from '@kuraa/run-kit';
import { HttpError } from './errors.js';
import { downloadInfo, startDownload } from './render-downloads.js';

/** How much is kept, at most: the oldest used goes first. About three hours of speech. */
const KEEP_BYTES = 200_000_000;

/** The folder passages are kept in: this computer's cache, as what is fetched when first needed is (0135). */
export function voicesCacheDir(): string {
  if (process.env.KURAA_VOICES_CACHE) return resolve(process.env.KURAA_VOICES_CACHE);
  const base = process.platform === 'darwin' ? join(homedir(), 'Library', 'Caches')
    : process.platform === 'win32' ? (process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'))
      : (process.env.XDG_CACHE_HOME || join(homedir(), '.cache'));
  return join(base, 'kuraa', 'voices');
}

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

/** Passages kept on this computer, the least lately used dropped once they come to more than `limit`. */
export class KeptPassages {
  private trimming: Promise<void> | null = null;
  constructor(private readonly dir: () => string = voicesCacheDir, private readonly limit = KEEP_BYTES) {}

  static key(source: VoiceSource, voice: string, text: string): string {
    return createHash('sha256').update(`${source.id}\n${source.version}\n${voice}\n${text}`).digest('hex');
  }

  async get(key: string): Promise<SaidPassage | null> {
    const file = join(this.dir(), `${key}.said`);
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
    const dir = this.dir();
    await mkdir(dir, { recursive: true });
    const tmp = join(dir, `${key}.${process.pid}.tmp`);
    await writeFile(tmp, packed(p));
    await rename(tmp, join(dir, `${key}.said`));
    this.trimming ??= this.trim().finally(() => (this.trimming = null));
  }

  private async trim(): Promise<void> {
    const dir = this.dir();
    const files = await Promise.all(
      (await readdir(dir).catch(() => [] as string[])).filter((f) => f.endsWith('.said')).map(async (f) => {
        const s = await stat(join(dir, f)).catch(() => null);
        return s ? { f, size: s.size, used: s.mtimeMs } : null;
      }),
    );
    const kept = files.filter((x) => !!x).sort((a, b) => b.used - a.used);
    let total = 0;
    for (const k of kept) {
      total += k.size;
      if (total > this.limit) await rm(join(dir, k.f), { force: true });
    }
  }
}

/** The service, over the host's voice sources. */
export function voicesService(o: { sources: () => Map<string, VoiceSource>; log: (m: string) => void; kept?: KeptPassages }): VoicesService {
  const kept = o.kept ?? new KeptPassages();
  const saying = new Map<string, Promise<SaidPassage>>();
  const source = (id: string): VoiceSource => {
    const s = o.sources().get(id);
    if (!s) throw new HttpError(404, 'This computer has no such voice.');
    return s;
  };
  /** Whether what it fetches is all here; its downloads as they stand. */
  const fetched = async (s: VoiceSource) => {
    const infos = await Promise.all((s.downloads ?? []).map((d) => downloadInfo(d)));
    return { all: infos.every((i) => i.state === 'ready'), infos };
  };
  const state = async (s: VoiceSource): Promise<VoiceSourceState> => {
    const unusable = (await s.unusable?.().catch((e: Error) => e.message)) ?? null;
    const { all, infos } = await fetched(s);
    const busy = infos.find((i) => i.state === 'downloading' || i.state === 'removing');
    const failed = infos.find((i) => i.error);
    const download = infos.length
      ? {
          bytes: infos.reduce((n, i) => n + (i.state === 'ready' ? 0 : i.downloadBytes), 0),
          state: busy ? (busy.state as 'downloading' | 'removing') : all ? ('ready' as const) : ('absent' as const),
          ...(busy?.progress ? { progress: busy.progress } : {}),
          ...(failed?.error ? { error: failed.error } : {}),
        }
      : null;
    return {
      id: s.id,
      label: s.label,
      description: s.description,
      ...(s.sendsTo ? { sendsTo: s.sendsTo } : {}),
      languages: [...new Set(s.voices().map((v) => v.language))],
      ready: !unusable && all,
      unusable,
      download,
    };
  };
  return {
    sources: () => Promise.all([...o.sources().values()].map(state)),
    async voices() {
      const out = [];
      for (const s of o.sources().values()) {
        if (!(await state(s)).ready) continue;
        out.push(...s.voices().map((v) => ({ ...v, source: s.id })));
      }
      return out;
    },
    async say(id, voice, text, opts) {
      const s = source(id);
      if (!s.voices().some((v) => v.id === voice)) throw new HttpError(404, `${s.label} has no such voice.`);
      const key = KeptPassages.key(s, voice, text);
      const under = saying.get(key);
      if (under) return under;
      const p = (async () => {
        const had = await kept.get(key).catch(() => null);
        if (had) return had;
        const said = await s.say(voice, text, opts);
        await kept.put(key, said).catch((e: Error) => o.log(`voices: a passage could not be kept: ${e.message}`));
        return said;
      })().finally(() => saying.delete(key));
      saying.set(key, p);
      return p;
    },
    fetch(id) {
      const s = source(id);
      const downloads: RendererDownload[] = s.downloads ?? [];
      for (const d of downloads) {
        void d.present().catch(() => null).then((here) => {
          if (!here) startDownload(d, o.log);
        });
      }
    },
  };
}
