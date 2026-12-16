// A file a feature keeps beside the person's keys (0196, step 10; a feature's own, 0427 §5): `<their folder>/<beside>/<name>.json`, or for one workspace `<beside>/<name>/<the workspace's
// folder, hashed>.json`. Where the core kept these things before the features did, so that what was kept stays;
// private to the person (writePrivate), never in a workspace.
import { hashing } from './base/crypto.js';
import { mkdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { writePrivate } from './base/keys.js';
import { readIfThere } from './base/files.js';
import type { HostPorts } from './host-ports.js';

/** What the person's kept files are found by (0792 R1: its port). */
type KeptHost = Pick<HostPorts, 'keys' | 'options'>;

/**
 * The folder a host keeps its person's things in (their pairings, what features keep for them): beside their key where
 * it manages its person; a server device's own where the server device keeps its person's credentials (0385, 0427), apart from the server's own
 * person's and every other server device's; null where it keeps nobody's.
 */
export function personFolderOf(host: KeptHost): string | null {
  if (host.options.managePerson) return dirname(host.keys.file);
  return host.options.deviceCredentials?.folder ?? null;
}

/** A file kept: its text, or null where there is none. */
export interface KeptFile {
  read(): Promise<string | null>;
  write(text: string): Promise<void>;
  remove(): Promise<void>;
}

/** A name for a kept file: lowercase words, digits and dashes, in folders. */
const KEPT_NAME = /^[a-z0-9][a-z0-9-]{0,80}(?:\/[a-z0-9][a-z0-9-]{0,80}){0,2}$/;

/**
 * `folder`: the person's (personFolderOf); `beside`: the folder of what it is kept with (`features/<id>`);
 * `withWhat`, what that is, said where the name is refused ('your key'); `workspace`: the folder of the workspace it is
 * kept for, if one.
 */
export function keptFile(folder: string, beside: string, withWhat: string, name: string, workspace: string | null): KeptFile {
  if (!KEPT_NAME.test(name)) throw new Error(`"${name}" is not a name for a file kept with ${withWhat}`);
  const base = join(folder, beside);
  const file = workspace ? join(base, name, `${hashing('sha256').update(workspace).digest('hex').slice(0, 24)}.json`) : join(base, `${name}.json`);
  return {
    // None only where there is none (0823, as 0809's stores): a disk's error is thrown, never taken for nothing kept and written over.
    read: () => readIfThere(file),
    write: async (text) => {
      await mkdir(dirname(file), { recursive: true });
      await writePrivate(file, text);
    },
    remove: () => rm(file, { force: true }),
  };
}
