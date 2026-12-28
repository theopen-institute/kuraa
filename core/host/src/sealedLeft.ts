// What a copy that is a workspace of its own leaves behind (0868, step 7): the sealed copies and pack logs of the
// workspace it was copied from. They are of that workspace's spaces, which the copy has none of: nothing in it reads,
// serves or lets go of them. The copy has the history itself, in the clear. A fork keeps its spaces, so it keeps them.
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { readIfThere } from './base/files.js';
import { inState, type StateName } from './base/stateFolder.js';
import { SEALED_REFS } from './peers/index.js';
import { repositoryAt } from './repositoryAt.js';

/** What names the spaces last, so that a removal cut short is still seen as one to do. */
const SEALED: readonly StateName[] = [
  'pack-logs', 'sealed.git', 'sealed-copies.json', 'sealed-refused.json', 'sealed-collected.json', 'sealed-damaged.json', 'sealed-read.json', 'sealed-refs.json', 'pack-logs.json',
];

/** The spaces a workspace's sealed copies and logs here are of; `stateDir`: Kuraa's folder in its git folder. */
export async function sealedSpacesIn(stateDir: string): Promise<Set<string>> {
  const out = new Set<string>();
  const json = async (name: StateName) => JSON.parse((await readIfThere(inState(stateDir, name))) ?? '{}') as Record<string, unknown>;
  const logs = (await json('pack-logs.json')) as { mine?: Record<string, unknown>; theirs?: Record<string, { binding: { space: string } }>; carried?: Record<string, { binding: { space: string } }> };
  for (const space of Object.keys(logs.mine ?? {})) out.add(space);
  for (const { binding } of [...Object.values(logs.theirs ?? {}), ...Object.values(logs.carried ?? {})]) out.add(binding.space);
  for (const space of Object.keys(await json('sealed-refs.json'))) out.add(space);
  for (const chain of Object.keys(await json('sealed-read.json'))) out.add(chain.split('/')[0]!);
  const at = inState(stateDir, 'sealed.git');
  // Without its HEAD it is no repository: one whose removal was cut short.
  if ((await readIfThere(join(at, 'HEAD'))) === null) return out;
  const sealed = repositoryAt(at);
  try {
    for (const { name } of await sealed.refs(SEALED_REFS)) out.add(name.slice(SEALED_REFS.length).split('/')[0]!);
  } finally {
    sealed.close();
  }
  return out;
}

/** The sealed copies and logs taken out of a copy's state, before a host opens it. */
export async function leaveSealed(stateDir: string): Promise<void> {
  await rm(join(inState(stateDir, 'sealed.git'), 'HEAD'), { force: true });
  for (const name of SEALED) await rm(inState(stateDir, name), { recursive: true, force: true });
}
