// A workspace handed on by its owner's identity's own act (0979), as a key's revocation is: the identity's word for the
// handover (policyMaking.ts, HandoverAsk) signed where this device holds the identity, asking for the person's presence
// where the key store keeps it (identityAct); or, where a server keeps it (0611), signed there once the person's
// passkey on its page approves it (serverAccount.ts, accountAct: 428 `needIdentity` until then). A device's key alone
// hands nothing on.
import type { HandoverAsk, HandoverGiver } from './policyMaking.js';
import type { PersonKeys } from './personKeys.js';
import type { Person } from './person.js';

/** The identity's signed field for a handover: to whom, or by which link for one person (handoverText). */
export const handoverTo = (ask: Pick<HandoverAsk, 'who' | 'link'>): string => (ask.link ? `l:${ask.link}` : ask.who);

/**
 * How this person's identity gives its word for a handover to `name` (whom it is to, as the dialog says them): on this
 * device, in an act of its own; else by the server keeping it, approved by the grant the request carries (`headers`).
 * `person`: the person in memory a host was given (a test's), in place of the one kept beside `keys`.
 */
export function handoverGiver(keys: PersonKeys, name: string, headers: Record<string, string | string[] | undefined> = {}, person?: Person | null): HandoverGiver {
  return async (ask) => {
    const { holdsIdentity, identityAct } = await import('./person.js');
    const p = person ?? (await keys.readPerson());
    const { accountAct, readAccount } = await import('../serverAccount.js');
    if (!person && p && !holdsIdentity(p) && (await readAccount(keys.file))) {
      const r = await accountAct(headers, keys.file, { kind: 'owner', workspace: ask.workspace, genesis: ask.genesis, to: handoverTo(ask), n: ask.n, signer: ask.signer, name });
      if (!r?.handed) throw new Error('Your server did not sign the handover');
      return r.handed;
    }
    return identityAct(`make ${name} the owner of this workspace`, () => keys.handoverWord(ask, person), { t: 'owner', name, to: handoverTo(ask) });
  };
}
