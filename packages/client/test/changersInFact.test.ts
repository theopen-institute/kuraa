// Who can change a file in fact (docs/decisions/0775-who-can-change-it-of-those-who-read-it.md): of those who may,
// whoever reads it, the owner among them where the owner reads everything.
import { describe, expect, it } from 'vitest';
import type { PeopleInfo } from '../src/api.js';
import { changersInFact } from '../src/permissionNames.js';

const open = { founded: true, admin: true, owner: 'own', people: [] } as unknown as PeopleInfo;
const sealed = (ownerReads: boolean) => ({ ...open, sealed: { ownerReads } }) as PeopleInfo;

describe('changersInFact', () => {
  it('leaves the writers as they are where everyone reads it', () => {
    expect(changersInFact(null, null, open)).toBeNull();
    expect(changersInFact(['ann'], null, open)).toEqual(['ann']);
  });

  it('gives anyone who reads it, the owner too, where anyone may change it', () => {
    expect(changersInFact(null, ['own'], open)).toEqual(['own']);
    expect(changersInFact(null, ['ann'], open)).toEqual(['ann', 'own']);
  });

  it('leaves out those named who cannot read it, keeping groups and the admins', () => {
    expect(changersInFact(['ann', 'bo', 'group:editors', 'admins'], ['ann'], open)).toEqual(['ann', 'group:editors', 'admins']);
    expect(changersInFact(['bo'], ['ann'], open)).toEqual([]);
  });

  it('counts the owner, sealed, only by the workspace’s rule or where its readers name the owner', () => {
    expect(changersInFact(null, ['ann'], sealed(false))).toEqual(['ann']);
    expect(changersInFact(null, ['ann'], sealed(true))).toEqual(['ann', 'own']);
    expect(changersInFact(null, ['ann', 'owner'], sealed(false))).toEqual(['ann', 'own']);
    expect(changersInFact(['owner'], ['ann'], sealed(false))).toEqual([]);
    expect(changersInFact(['owner'], ['ann'], sealed(true))).toEqual(['owner']);
  });
});
