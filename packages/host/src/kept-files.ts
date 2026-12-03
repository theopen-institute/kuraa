// A file a feature keeps beside the person's keys or pairings (0196, step 10; `kept` of the core's references and
// devices services): `<their folder>/<beside>/<name>.json`, or for one workspace `<beside>/<name>/<the workspace's
// folder, hashed>.json`. Where the core kept these things before the features did, so that what was kept stays;
// private to the person (writePrivate), never in a workspace.
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { KeptFile } from '@kuraa/run-kit';
import { writePrivate } from './keys.js';
import { personFile } from './peers/person.js';

/** A name for a kept file: lowercase words, digits and dashes, in folders. */
const KEPT_NAME = /^[a-z0-9][a-z0-9-]{0,80}(?:\/[a-z0-9][a-z0-9-]{0,80}){0,2}$/;

/**
 * `beside`: the folder of what it is kept with ('references', 'devices'); `withWhat`, what that is, said where the
 * name is refused ('your key'); `workspace`: the folder of the workspace it is kept for, if one.
 */
export function keptFile(beside: string, withWhat: string, name: string, workspace: string | null): KeptFile {
  if (!KEPT_NAME.test(name)) throw new Error(`"${name}" is not a name for a file kept with ${withWhat}`);
  const base = join(dirname(personFile()), beside);
  const file = workspace ? join(base, name, `${createHash('sha256').update(workspace).digest('hex').slice(0, 24)}.json`) : join(base, `${name}.json`);
  return {
    read: () => readFile(file, 'utf8').catch(() => null),
    write: async (text) => {
      await mkdir(dirname(file), { recursive: true });
      await writePrivate(file, text);
    },
    remove: () => rm(file, { force: true }),
  };
}
