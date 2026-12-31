// What a workspace's host says of its copies, and of a backup a copy is still to be given (1074, 1077; copies-said.ts,
// host-conditions.ts): claims of ownership and that it goes on as two, as the core's conditions in the device's list,
// each by its fact, withdrawn once it is over.
import { describe, expect, it } from 'vitest';
import type { NotificationGiven } from '@kuraa-writer/feature-kit';
import { NOTIFICATION_KEY } from '@kuraa-writer/feature-kit';
import { copiesSaid } from '../src/copies-said.js';
import { HostConditions } from '../src/host-conditions.js';

const ADA = { id: 'ada', name: 'Ada' };
const BO = { id: 'bo', name: 'Bo' };
type Status = Parameters<typeof copiesSaid>[0];
const status = (o: object, people: object = {}) => ({ removed: false, settling: null, people: { people: [ADA, BO], ...people }, ...o }) as unknown as Status;

describe('what is said of a workspace’s copies', () => {
  it('a claim of ownership, by its fork: contesting, reclaiming, or the owner starting anew; nothing where there is none', () => {
    const claim = (o: object) => ({ claimant: BO, owner: ADA, reclaims: false, fork: 'f1', at: 1, joined: [], ...o });
    expect(copiesSaid(status({}, { claims: [claim({})] }))).toEqual([{ key: 'copies/claim.f1', claim: true, fact: 'f1', text: 'Bo claims ownership of this workspace, in place of Ada.' }]);
    // A fork whose letters are no key's: each as its number, the same wherever it is made.
    expect(copiesSaid(status({}, { claims: [claim({ fork: 'a+/' })] }))[0]!.key).toBe('copies/claim.61-2b-2f');
    expect(copiesSaid(status({}, { claims: [claim({ reclaims: true })] }))[0]!.text).toBe('Bo says they are Ada, its owner, with a new identity key, and reclaims this workspace.');
    expect(copiesSaid(status({}, { claims: [claim({ claimant: ADA })] }))[0]!.text).toBe('Ada, its owner, started this workspace anew.');
    expect(copiesSaid(status({}))).toEqual([]);
  });

  it('that it goes on as two, by whose the other is; not where the owner is told how to bring the other’s back, nor on a device out of it', () => {
    const copies = [{ owner: 'bo', handed: true }];
    const [two] = copiesSaid(status({ settling: { copies } }));
    expect(two).toMatchObject({ claim: false, text: expect.stringMatching(/^This workspace was handed on, .* one owned by Bo\. /) });
    expect(copiesSaid(status({ settling: { copies: [{ owner: 'bo' }] } }))[0]!.text).toMatch(/^This workspace now continues as two copies: this one, and one owned by Bo\./);
    // Another owner's is another fact under the one key; and every key is one a notification may have.
    const other = copiesSaid(status({ settling: { copies: [{ owner: 'ada+/=' }, { owner: 'bo' }] } }))[0]!;
    expect([two!.key, other.key, other.fact === two!.fact]).toEqual(['copies/two', 'copies/two', false]);
    for (const n of [two!, other, ...copiesSaid(status({}, { claims: [{ claimant: BO, owner: ADA, reclaims: false, fork: 'a+/', at: 1, joined: [] }] }))]) expect(n.key).toMatch(NOTIFICATION_KEY);
    expect(copiesSaid(status({ settling: { copies, besideBegun: 2 } }))).toEqual([]);
    expect(copiesSaid(status({ settling: { copies }, removed: true }))).toEqual([]);
  });
});

describe('raised by the workspace’s host as the core’s', () => {
  it('each thing said of its copies a condition with See People, withdrawn once no longer so; a backup wanted with Add a backup…', () => {
    const said: string[] = [];
    const conditions = new HostConditions({
      notifications: {
        raise: (source, given: NotificationGiven) => void said.push(`${source} ${given.key} ${given.kind} ${given.nature}: ${given.title} | ${given.body} | ${(given.actions ?? []).map((a) => `${a.id}=${a.label}`).join(',')}`),
        withdraw: (source, key) => void said.push(`${source} ${key} withdrawn`),
        over: () => undefined,
        onAction: () => () => undefined,
      },
      answerHeld: async () => undefined,
      putBack: async () => undefined,
    });
    const two = { key: 'copies/two', claim: false, fact: 'bo', text: 'Two copies.' };
    conditions.copiesNow([{ key: 'copies/claim.f1', claim: true, fact: 'f1', text: 'Bo claims it.' }, two]);
    expect(said.splice(0)).toEqual([
      'core copies/claim.f1 needs condition: Ownership claimed | Bo claims it. | see=See People',
      'core copies/two needs condition: Separate copies | Two copies. | see=See People',
    ]);
    // The claim over: withdrawn, the other said again as it is (the list keeps one of a key).
    conditions.copiesNow([two]);
    expect(said.splice(0)).toEqual(['core copies/claim.f1 withdrawn', 'core copies/two needs condition: Separate copies | Two copies. | see=See People']);
    // The other copy another's now: another fact under the one key, withdrawn and asked anew.
    conditions.copiesNow([{ ...two, fact: 'cy' }]);
    expect(said.splice(0)).toEqual(['core copies/two withdrawn', 'core copies/two needs condition: Separate copies | Two copies. | see=See People']);
    conditions.backupNow({ kind: 'git', url: 'example.org/ada/notes' });
    conditions.backupNow({ kind: 'git', url: 'example.org/ada/notes', another: true });
    conditions.backupNow(null);
    expect(said).toEqual([
      'core backup needs condition: No backup | This copy has no backup. The workspace it came from is backed up at example.org/ada/notes. | add=Add a backup…',
      'core backup needs condition: No backup | The workspace this copy came from is also backed up at example.org/ada/notes, and this copy isn’t yet backed up in a second place. | add=Add a backup…',
      'core backup withdrawn',
    ]);
  });
});
