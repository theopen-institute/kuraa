// Claims of ownership in words (0753): each by its claimant, reclaiming the owner's place (they say they are the owner,
// under a new identity), starting it anew (the owner themselves), or contesting it; and who has joined it. And what is
// said of them and of a workspace that goes on as two (1050) until it is dismissed, over the page and in People (1074).
import { shallowRef } from 'vue';
import type { ClaimShown, Named } from '@kuraa-writer/core-routes';
import { browserStorage } from '@kuraa-writer/page-kit';
import type { PeersInfo } from './api.js';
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

/**
 * That the workspace goes on as two copies, and whose the other is (1050); null where it does not, or where the owner is
 * told how to bring the other's changes back instead (1048).
 */
export function otherCopyWords(p: Extract<PeersInfo, { enabled: true }>): string | null {
  const copies = p.settling?.besideBegun ? [] : (p.settling?.copies ?? []);
  if (!copies.length) return null;
  const owners = new Set(copies.map((c) => p.people?.people.find((x) => x.id === c.owner)?.name ?? S.health.someone));
  return S.health.otherCopy([...owners].join(', '), copies.some((c) => c.handed) ? 'handed' : 'other');
}

/** Something about copies of the open workspace that whoever is in it is to see, wherever they are in the app (1074). */
export interface CopiesNews {
  /** What it is dismissed by: a claim's fork; for a workspace gone on as two, the owners of the others. */
  key: string;
  text: string;
}

/** What is to be seen of a workspace's copies: each claim of ownership made in it, and that it goes on as two. */
export function copiesNews(p: PeersInfo): CopiesNews[] {
  if (!p.enabled) return [];
  const two = p.removed ? null : otherCopyWords(p);
  return [
    ...(two ? [{ key: `two:${(p.settling?.copies ?? []).map((c) => c.owner ?? '').sort().join(',')}`, text: two }] : []),
    ...(p.people?.claims ?? []).map((c) => ({ key: c.fork, text: claimWords(c) })),
  ];
}

/** What was dismissed, in this browser, for you (0173): what you have read, not what the workspace keeps. */
const DISMISSED = 'kuraa.claimsDismissed';
const dismissed = shallowRef<string[] | null>(null);

/** What of `copiesNews` was dismissed, one answer for the page and People. */
export function useDismissed() {
  dismissed.value ??= (() => {
    try {
      return JSON.parse(browserStorage().local.get(DISMISSED) ?? '[]') as string[];
    } catch {
      return [];
    }
  })();
  return {
    isDismissed: (key: string) => dismissed.value!.includes(key),
    dismiss(key: string) {
      dismissed.value = [...new Set([...dismissed.value!, key])];
      browserStorage().local.set(DISMISSED, JSON.stringify(dismissed.value));
    },
  };
}
