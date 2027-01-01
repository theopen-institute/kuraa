// Claims of ownership in words (0753): each by its claimant, reclaiming the owner's place (they say they are the owner,
// under a new identity), starting it anew (the owner themselves), or contesting it; and who has joined it. And what is
// said of them in People until it is dismissed (1074); the workspace's host says them, and a workspace that goes on as
// two (1050), in the device's list (core/host/src/copies-said.ts).
import { shallowRef, type InjectionKey } from 'vue';
import type { ClaimShown, Named } from '@kuraa-writer/core-routes';
import { browserStorage } from '@kuraa-writer/page-kit';
import type { PeersInfo } from './api.js';
import { S } from './strings.js';

const nameOf = (p: Named) => p.name || S.claim.someone;

/** What a claim is, as its notice says it. */
export function claimWords(c: ClaimShown): string {
  if (c.claimant.id === c.owner.id) return S.claim.anew(nameOf(c.owner));
  const made = c.reclaims ? S.claim.reclaims(nameOf(c.claimant), nameOf(c.owner)) : S.claim.contests(nameOf(c.claimant), nameOf(c.owner));
  return c.handed ? `${made} ${S.claim.handed(nameOf(c.owner))}` : made;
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

/** What was dismissed, in this browser, for you (0173): what you have read, not what the workspace keeps. */
const DISMISSED = 'kuraa.claimsDismissed';
const dismissed = shallowRef<string[] | null>(null);

/**
 * Which claims were dismissed, as People asks it: the device's list's answer where the workspace's host raised the
 * claim there (1114: dismissed on all your devices), which App.vue provides; else this browser's own.
 */
export const CLAIMS_SEEN: InjectionKey<{ isDismissed(fork: string): boolean; dismiss(fork: string): void }> = Symbol('claims seen');

/** What was dismissed in this browser. */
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
