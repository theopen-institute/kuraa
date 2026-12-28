// What is said of a workspace's copies until it is dismissed (1074; claims.ts): claims of ownership, and that it goes on
// as two (1050), to whoever is in it; dismissed once, for the page and People alike.
import { describe, expect, it } from 'vitest';
import type { PeersInfo } from '../src/api.js';
import { copiesNews, useDismissed } from '../src/claims.js';
import { S } from '../src/strings.js';

const ADA = { id: 'ada', name: 'Ada' };
const BO = { id: 'bo', name: 'Bo' };
const info = (o: object, people: object = {}) => ({ enabled: true, people: { founded: true, admin: false, people: [ADA, BO], ...people }, ...o }) as unknown as PeersInfo;

describe('what is to be seen of a workspace’s copies', () => {
  it('a claim of ownership, by its fork; nothing where there is none, or where it does not sync', () => {
    const claims = [{ claimant: BO, owner: ADA, reclaims: false, fork: 'f1', at: 1, joined: [] }];
    expect(copiesNews(info({}, { claims }))).toEqual([{ key: 'f1', text: S.claim.contests('Bo', 'Ada') }]);
    expect(copiesNews(info({}))).toEqual([]);
    expect(copiesNews({ enabled: false } as PeersInfo)).toEqual([]);
  });

  it('that it goes on as two, whoever reads it; not where the owner is told how to bring the other’s back, nor on a device out of it', () => {
    const copies = [{ owner: 'bo', handed: true }];
    expect(copiesNews(info({ settling: { copies } }))).toEqual([{ key: 'two:bo', text: S.health.otherCopy('Bo', 'handed') }]);
    expect(copiesNews(info({ settling: { copies, besideBegun: 2 } }))).toEqual([]);
    expect(copiesNews(info({ settling: { copies }, removed: true }))).toEqual([]);
  });

  it('dismissed in one place, dismissed in the other', () => {
    const [page, people] = [useDismissed(), useDismissed()];
    expect(people.isDismissed('f1')).toBe(false);
    page.dismiss('f1');
    expect([people.isDismissed('f1'), people.isDismissed('f2')]).toEqual([true, false]);
  });
});
