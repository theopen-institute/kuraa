// Claims of ownership in words (0753): each by its claimant, reclaiming the owner's place (they say they are the owner,
// under a new identity), starting it anew (the owner themselves), or contesting it; and who has joined it.
import type { ClaimShown, Named } from '@kuraa-writer/core-routes';
import { S } from './strings.js';

const nameOf = (p: Named) => p.name || S.claim.someone;

/** What a claim is, as its notice says it. */
export function claimWords(c: ClaimShown): string {
  if (c.claimant.id === c.owner.id) return S.claim.anew(nameOf(c.owner));
  return c.reclaims ? S.claim.reclaims(nameOf(c.claimant), nameOf(c.owner)) : S.claim.contests(nameOf(c.claimant), nameOf(c.owner));
}

/** Who has joined a claim, as its notice says it; `you`, this person, said as you; and your sealed spaces that wait for you. */
export function joinedWords(c: ClaimShown, you: string | null): string {
  if (you && c.joined.some((p) => p.id === you)) return S.claim.youJoined;
  const joined = c.joined.length ? S.claim.joined(c.joined.map(nameOf)) : S.claim.noneJoined;
  return c.waitsForYou?.length ? `${joined} ${S.claim.waitsForYou(c.waitsForYou.map((p) => p ?? S.claim.sealedSpace))}` : joined;
}
