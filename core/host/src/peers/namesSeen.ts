// The names this device has seen each person of a workspace go by (0292), kept beside its records
// (.git/kuraa/shared/names-seen.json): when one changes, what it was and when this device first saw the new one, for People to
// say "formerly …" a while. Only what this device saw: a workspace keeps only the latest name each key was vouched for
// with, so once every computer of theirs has said the new one, the old is nowhere on record. A device that never saw
// the old name says nothing of it, as its people were never misled by it.
import { readIfThere } from '../base/files.js';
import { inState, makeStateFolders } from '../base/stateFolder.js';
import { writePrivate } from '../base/keys.js';

/** A person's name as this device saw it: now, and, where it changed, what it was and when this device first saw it so. */
export interface SeenName {
  name: string;
  from?: string;
  at?: number;
}

/**
 * The names seen, with the people's names now taken in: one seen first is kept as it is; one changed keeps what it was
 * and when (`at`). Whether anything changed. Pure.
 */
export function noteNames(seen: Record<string, SeenName>, now: Map<string, string>, at: number): { seen: Record<string, SeenName>; changed: boolean } {
  const out = { ...seen };
  let changed = false;
  for (const [id, name] of now) {
    if (!name.trim()) continue;
    const was = out[id];
    if (was?.name === name) continue;
    out[id] = was ? { name, from: was.name, at } : { name };
    changed = true;
  }
  return { seen: out, changed };
}

const isSeen = (v: unknown): v is SeenName => {
  if (!v || typeof v !== 'object') return false;
  const s = v as Record<string, unknown>;
  return typeof s.name === 'string' && (s.from === undefined || typeof s.from === 'string') && (s.at === undefined || typeof s.at === 'number');
};

/** A workspace's names seen on this device. */
export class NamesSeen {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly stateDir: string) {}

  private get file(): string {
    return inState(this.stateDir, 'names-seen.json');
  }

  private async read(): Promise<Record<string, SeenName>> {
    // None only where none are kept, or what is there is not the names (0832): one that cannot be read now is thrown.
    const text = await readIfThere(this.file);
    if (text === null) return {};
    try {
      const v = JSON.parse(text) as unknown;
      if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
      return Object.fromEntries(Object.entries(v).filter(([, s]) => isSeen(s))) as Record<string, SeenName>;
    } catch {
      return {};
    }
  }

  /** Take in the people's names now (by identity ID); what each was before, where this device saw it change, and when. */
  note(now: Map<string, string>, at = Date.now()): Promise<Map<string, { from: string; at: number }>> {
    const done = this.queue.then(async () => {
      const { seen, changed } = noteNames(await this.read(), now, at);
      if (changed) {
        await makeStateFolders(this.stateDir);
        await writePrivate(this.file, JSON.stringify(seen, null, 1));
      }
      const out = new Map<string, { from: string; at: number }>();
      for (const [id, s] of Object.entries(seen)) if (s.from !== undefined && s.at !== undefined) out.set(id, { from: s.from, at: s.at });
      return out;
    });
    this.queue = done.catch(() => undefined);
    return done;
  }
}
