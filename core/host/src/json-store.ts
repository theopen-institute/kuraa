// A small JSON file read, changed and written whole, its changes in turn (0249's JsonStore, 0338): the one way the host
// keeps a small file of its own (1000 S6: the hub's settings, its reports' state, where a device's hub listens, the links
// a device made). A change takes the value as the last change left it and writes it whole (writeAtomic, readable by its
// owner alone where it is private), in the file's one turn (inTurn), which whole writes of it (writePrivate) wait for
// too. Two changes at once (two invite links made, two sources allowed) both kept; by hand, each read the file before
// the other wrote it, and the second write lost the first's change. No file is none; one that cannot be read now
// (its permissions, the disk) is thrown, never taken for none (0809); one read but not what it should hold (`read`
// throws) is none until a change writes there, and set aside beside it first (setAsideUnreadable), never written over.
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { inTurn, readIfThere, setAsideUnreadable, writeAtomic } from './base/files.js';

export interface JsonStoreOptions<T> {
  /**
   * The value from the file's text (null: no file), checked. Throws where the text is not what the file should hold (not
   * JSON, not its shape): the store takes it as none, and sets it aside before it writes there.
   */
  read: (text: string | null) => T;
  /** Readable by its owner alone (0600), as keys and what is kept beside them. */
  private?: boolean;
  /** Its folder made if it is not there (the default); false where its folder must be there already. */
  makeFolder?: boolean;
  /** The value as written (JSON.stringify's by default). */
  write?: (value: T) => string;
}

export class JsonStore<T> {
  constructor(
    private readonly file: () => string | Promise<string>,
    private readonly o: JsonStoreOptions<T>,
  ) {}

  /** The value as it is now, after any change asked before. */
  get(): Promise<T> {
    return this.inItsTurn((file) => this.readNow(file).then((now) => now.value));
  }

  /**
   * Change it: `change` is given the value as the last change left it and returns the new one (or undefined: nothing
   * to write), which is written whole before the next change is given it. The value after.
   */
  change(change: (now: T) => T | undefined | Promise<T | undefined>): Promise<T> {
    return this.inItsTurn(async (file) => {
      const now = await this.readNow(file);
      const next = await change(now.value);
      if (next === undefined) return now.value;
      if (this.o.makeFolder !== false) await mkdir(dirname(file), { recursive: true });
      // What it held is kept beside it, not lost to what is written now.
      if (now.unreadable) await setAsideUnreadable(file);
      const text = this.o.write?.(next) ?? JSON.stringify(next);
      await writeAtomic(file, text, this.o.private ? { mode: 0o600 } : {});
      return next;
    });
  }

  /** Work in the file's turn: taken as it is asked where the file is known at once, so turns go in the order asked. */
  private inItsTurn<R>(work: (file: string) => Promise<R>): Promise<R> {
    let file: string | Promise<string>;
    try {
      file = this.file();
    } catch (e) {
      return Promise.reject(e as Error);
    }
    return typeof file === 'string' ? inTurn(file, () => work(file)) : file.then((f) => inTurn(f, () => work(f)));
  }

  private async readNow(file: string): Promise<{ value: T; unreadable: boolean }> {
    // No file is none; one that cannot be read now is not (0809): taken for none, it would be written over.
    const text = await readIfThere(file);
    if (text === null) return { value: this.o.read(null), unreadable: false };
    try {
      return { value: this.o.read(text), unreadable: false };
    } catch {
      return { value: this.o.read(null), unreadable: true };
    }
  }
}
