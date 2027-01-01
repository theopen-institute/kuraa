// Your settings carried, sealed (0830): whose settings' store each workspace it holds for that reason is. It carries the
// store as it carries any sealed workspace, reading none of it; kept apart here so that at the meeting point it is given
// back to its person's recovery key as their settings, never listed among their workspaces. In settings-kept.json in
// the server's folder: each person's id, the store's own id, and their name as they last handed it over.
import { join } from 'node:path';
import { isHexKey, readIfThere, writePrivate } from '@kuraa-writer/host';

interface Kept {
  workspace: string;
  name: string;
}

export class SettingsKept {
  private readonly file: string;
  private kept = new Map<string, Kept>();
  private writing: Promise<void> = Promise.resolve();

  constructor(private readonly o: { data: string; log?: (m: string) => void }) {
    this.file = join(o.data, 'settings-kept.json');
  }

  /**
   * What it carries, read. None only where there is no file: one there that cannot be read, or not as JSON, is thrown,
   * and the server does not start, never taken for none and written over by the next store handed over, every other
   * person's left out (0832).
   */
  async start(): Promise<void> {
    const text = await readIfThere(this.file);
    if (text === null) return;
    let v: Record<string, unknown>;
    try {
      v = JSON.parse(text) as Record<string, unknown>;
      if (!v || typeof v !== 'object') throw new Error('not an object');
    } catch (e) {
      throw new Error(`The settings this server carries (${this.file}) could not be read (${(e as Error).message}). Put it right and start the server again: nothing was changed.`, { cause: e });
    }
    for (const [person, k] of Object.entries(v)) {
      const x = k as Partial<Kept> | null;
      if (isHexKey(person) && x && typeof x.workspace === 'string' && /^[0-9a-f]{16,128}$/.test(x.workspace) && typeof x.name === 'string') {
        this.kept.set(person, { workspace: x.workspace, name: x.name.slice(0, 200) });
      }
    }
  }

  /** The own id of a person's settings' store carried here; null where none is. */
  of(person: string): string | null {
    return this.kept.get(person)?.workspace ?? null;
  }

  /** Whose settings' stores it carries: waited for at the meeting point too, as its people are. */
  people(): { id: string; name: string }[] {
    return [...this.kept].map(([id, k]) => ({ id, name: k.name }));
  }

  /** Whose settings' store a workspace (its own id) is, by their name, where it is one carried here; else null. */
  whose(workspace: string): string | null {
    return [...this.kept.values()].find((k) => k.workspace === workspace)?.name ?? null;
  }

  /** A person's settings' store carried from now on (the one handed over last: a store founded again takes its place). */
  keep(person: { id: string; name: string }, workspace: string): Promise<void> {
    this.kept.set(person.id, { workspace, name: person.name.slice(0, 200) });
    return this.write();
  }

  /** A store its person took this server out of (0963), its copy let go of: carried no longer, nor waited for. */
  forget(workspace: string): Promise<void> {
    for (const [person, k] of this.kept) if (k.workspace === workspace) this.kept.delete(person);
    return this.write();
  }

  private write(): Promise<void> {
    const text = `${JSON.stringify(Object.fromEntries(this.kept), null, 1)}\n`;
    const written = this.writing.then(() => writePrivate(this.file, text));
    this.writing = written.catch((e: Error) => this.o.log?.(`settings carried: could not write ${this.file}: ${e.message}`));
    return written;
  }

  close(): Promise<void> {
    return this.writing;
  }
}
