// A JSON file read, changed and written whole, its changes in turn (0249's JsonStore, 0338): a queue per file, each
// change taking the value as the last change left it and writing it whole (writeAtomic, or writePrivate for a file
// readable by its owner alone). Two changes at once (two invite links made, two sources allowed) both kept; by hand,
// each read the file before the other wrote it, and the second write lost the first's change.
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { readIfThere, writeAtomic } from './base/files.js';
import { writePrivate } from './base/keys.js';

/** Each file's changes in this process, in the order asked: the last of them, settled. */
const turns = new Map<string, Promise<unknown>>();

function inTurn<R>(file: string, work: () => Promise<R>): Promise<R> {
  const run = (turns.get(file) ?? Promise.resolve()).then(work);
  const settled = run.catch(() => undefined);
  turns.set(file, settled);
  void settled.then(() => {
    if (turns.get(file) === settled) turns.delete(file);
  });
  return run;
}

export interface JsonStoreOptions<T> {
  /** The value from the file's text (null: no file, or none readable), checked: what a missing or broken file is too. */
  read: (text: string | null) => T;
  /** Readable by its owner alone (0600), as keys and what is kept beside them. */
  private?: boolean;
  /** Its folder made if it is not there (the default); false where its folder must be there already. */
  makeFolder?: boolean;
}

export class JsonStore<T> {
  constructor(
    private readonly file: () => string | Promise<string>,
    private readonly o: JsonStoreOptions<T>,
  ) {}

  /** The value as it is now, after any change asked before. */
  async get(): Promise<T> {
    const file = await this.file();
    return inTurn(file, () => this.readNow(file));
  }

  /**
   * Change it: `change` is given the value as the last change left it and returns the new one (or undefined: nothing
   * to write), which is written whole before the next change is given it. The value after.
   */
  async change(change: (now: T) => T | undefined | Promise<T | undefined>): Promise<T> {
    const file = await this.file();
    return inTurn(file, async () => {
      const now = await this.readNow(file);
      const next = await change(now);
      if (next === undefined) return now;
      if (this.o.makeFolder !== false) await mkdir(dirname(file), { recursive: true });
      const text = JSON.stringify(next);
      if (this.o.private) await writePrivate(file, text);
      else await writeAtomic(file, text);
      return next;
    });
  }

  private async readNow(file: string): Promise<T> {
    // No file is none; one that cannot be read now is not (0809): taken for none, it would be written over.
    return this.o.read(await readIfThere(file));
  }
}
