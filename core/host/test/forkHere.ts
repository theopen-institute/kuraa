// A copy forked in a test as syncing forks one (syncing.ts, fork): begun beside it and gone on in, with no devices.
import { beginForkAside, finishGoingOn, type GoingOnAt } from '../src/peers/going-on.js';
import { founding, type Founding } from '../src/peers/founding.js';
import { Identity } from '../src/peers/identity.js';
import type { SigningKey } from '../src/signer.js';

/** Where an Identity's copy is. */
export const placeOf = (id: Identity): GoingOnAt => {
  const { git, stateDir } = id as unknown as Pick<GoingOnAt, 'git' | 'stateDir'>;
  return { git, stateDir, personFile: (id as unknown as { person?: string }).person as string };
};

/** `id`'s copy forked by `person`, signing with `key`: the claim made, and the copy's identity in the fork. */
export async function forkHere(id: Identity, person: string, key: unknown, o: { reclaims?: boolean } = {}): Promise<{ id: Identity; f: Founding }> {
  const at = placeOf(id);
  const f = { ...founding(await id.policy(), person, o), known: await id.forksKnown() };
  await beginForkAside(at, f, { person, key: key as SigningKey, oneKey: id.oneKey });
  await finishGoingOn(at, () => undefined);
  return { id: new Identity(at.git, at.stateDir, at.personFile), f };
}
