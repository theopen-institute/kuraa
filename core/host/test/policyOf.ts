// The policy as a device works it out from operations it holds with no base's order (0616): in one order, parents
// first, then by ID (linearOrder, as movingOrder places them), each judged by all before it (evaluateInOrder). The
// tests' stand-in for log.ts's policyByLog over movingOrder, with who is who given (`ctx`) rather than read from
// records. And joins by invite links of their own keys (0121), the only ones that let anyone in.
import crypto from 'hypercore-crypto';
import type { Policy } from '../src/peers/policy.js';
import { boundGrantMessage, handoverMessage, linkProofMessage, spaceIdFor, type JoinRole, type PolicyEntry, type PolicyOp } from '../src/peers/policyOps.js';
import { evaluateInOrder, linearOrder, type PolicyContext } from '../src/peers/judging.js';

type Key = ReturnType<typeof crypto.keyPair>;

export const evaluate = (entries: PolicyEntry[], ctx: PolicyContext): Policy => evaluateInOrder(linearOrder(entries), ctx);

/** A new space's operation as the app makes every one (0121, 0932): with a nonce, its ID its maker's (`maker`, an identity's ID). */
export function newSpace(workspace: string, maker: string, audience: string[], nonce = '5e'.repeat(16)): Extract<PolicyOp, { t: 'space' }> {
  return { t: 'space', id: spaceIdFor(workspace, maker, nonce), audience, nonce };
}

/**
 * A handover by its giver's identity's own act (0979), the only one that counts: to `who`, the `n`th of the
 * workspace's, signed by the giver's identity's key (`identity`) for the operation the signing key `signer` makes.
 */
export function handoverOp(workspace: string, genesis: string, identity: Key, signer: string, who: string, n = 1): Extract<PolicyOp, { t: 'owner' }> {
  return { t: 'owner', who, n, personKey: identity.publicKey.toString('hex'), given: crypto.sign(handoverMessage(workspace, genesis, { who }, n, signer), identity.secretKey).toString('hex') };
}

/** Each link's own key (0121), made once for its ID. */
const linkKeys = new Map<string, Key>();
const linkKeyOf = (link: string) => linkKeys.get(link) ?? (linkKeys.set(link, crypto.keyPair()), linkKeys.get(link)!);

/**
 * A join by an invite link of its own key (0121): `granter` signed its grant under `pin` (as `signedAs` says, if not
 * what the join says), its key signed the joiner's signing key (`signer`).
 */
export function joinOp(workspace: string, pin: string, o: { signer: string; granter: Key; link: string; group?: string; role: JoinRole; once: boolean; issuer: string; signedAs?: JoinRole; expires?: number }): Extract<PolicyOp, { t: 'join' }> {
  const group = o.group ?? 'workspace';
  const lk = linkKeyOf(o.link);
  const linkKey = lk.publicKey.toString('hex');
  const reads = o.role === 'server' ? 'all' : '';
  const grant = crypto.sign(boundGrantMessage(workspace, pin, o.link, group, o.signedAs ?? o.role, o.once, o.expires ?? 0, o.issuer, linkKey, reads), o.granter.secretKey).toString('hex');
  const linkProof = crypto.sign(linkProofMessage(workspace, o.link, o.signer), lk.secretKey).toString('hex');
  return { t: 'join', group, role: o.role, link: o.link, once: o.once, granter: o.granter.publicKey.toString('hex'), grant, expires: o.expires ?? 0, issuer: o.issuer, linkKey, linkProof, ...(reads ? { reads: 'all' as const } : {}) };
}
