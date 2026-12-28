// A feature's files on the disk (0125, 0417 §4): read only where they are plain files, never through a link; and what
// its workspace part keeps on this device, in the repository's own folder, never synced or committed, with the format it
// was kept at. Out of features.ts (0613 2F).
import { constants } from 'node:fs';
import { lstat, mkdir, open, rm } from 'node:fs/promises';
import { isUtf8 } from 'node:buffer';
import { dirname } from 'node:path';
import { KEPT_NAME, type Json, type Kept } from '@kuraa-writer/host-kit';
import { readIfThere, writeAtomic } from './base/files.js';
import { inState, stateDirIn } from './base/stateFolder.js';

/** A file's text, if it is a plain file (never through a link) holding UTF-8; else null. */
export async function readPlain(abs: string, maxBytes = Infinity): Promise<string | null> {
  return utf8OrNull(await readPlainBytes(abs, maxBytes));
}

/** Bytes read as text where they are UTF-8; else null. */
export function utf8OrNull(bytes: Buffer | null): string | null {
  return bytes && isUtf8(bytes) ? bytes.toString('utf8') : null;
}

/** A file's bytes, if it is a plain file (never through a link) no larger than `maxBytes`; else null. */
export async function readPlainBytes(abs: string, maxBytes = Infinity): Promise<Buffer | null> {
  let fh;
  try {
    fh = await open(abs, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  } catch {
    return null;
  }
  try {
    const st = await fh.stat();
    if (!st.isFile() || st.size > maxBytes) return null;
    return await fh.readFile();
  } finally {
    await fh.close();
  }
}

/** Whether anything is at a path: a file of any kind, a folder, a link. */
export async function present(abs: string): Promise<boolean> {
  try {
    await lstat(abs);
    return true;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT' || (e as NodeJS.ErrnoException).code === 'ENOTDIR') return false;
    throw e;
  }
}

/**
 * A file a feature's workspace part keeps on this device (0125, 0417 §4: `kept`): .git/kuraa/work/features/<id>/<name>.json,
 * never synced or committed. `write` and `setJson` through a file beside it, renamed into place.
 */
export function keptInWorkspace(id: string, gitDir: () => Promise<string>, name: string): Kept {
  if (!KEPT_NAME.test(name)) throw new Error(`"${name}" is not a name for a file kept by ${id} (${KEPT_NAME})`);
  const file = async () => inState(stateDirIn(await gitDir()), 'features', id, `${name}.json`);
  return keptAs({
    // None only where there is no file: one that cannot be read now is thrown, never taken for none (0832).
    read: async () => readIfThere(await file()),
    write: async (text) => {
      const at = await file();
      await mkdir(dirname(at), { recursive: true });
      await writeAtomic(at, text);
    },
    remove: async () => rm(await file(), { force: true }),
  });
}

/** A kept file read and written as text, given JSON too (Kept). */
export function keptAs(text: Pick<Kept, 'read' | 'write' | 'remove'>): Kept {
  return {
    ...text,
    json: async () => {
      const t = await text.read();
      if (t === null) return null;
      try {
        return JSON.parse(t) as Json;
      } catch {
        return null;
      }
    },
    setJson: (value) => text.write(JSON.stringify(value)),
  };
}

/** The format a feature's workspace part last kept what it keeps at (HostFeature.format), beside it, in no name a part may take. */
export const keptFormatFile = async (gitDir: () => Promise<string>, id: string) => inState(stateDirIn(await gitDir()), 'features', id, '_format.json');
