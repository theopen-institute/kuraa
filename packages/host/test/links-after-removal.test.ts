// 0659: links after a removal. A welcome from a device that does not hold the link joined by (a device removed before
// it was made) is not taken; a device that let in the device whose join lost a race for a link for one person makes
// the workspace's secret anew.
import { describe, expect, it, vi } from 'vitest';
import crypto from 'hypercore-crypto';
import { Welcomes, type WelcomesContext } from '../src/peers/welcomes.js';
import { encodeLink, type InviteLink } from '../src/peers/invite.js';
import { signRecord, type MemberRecord } from '../src/peers/records.js';
import { Members } from '../src/peers/members.js';
import type { PolicyEntry } from '../src/peers/policyOps.js';
import type { ControlMessage, PeerLink } from '../src/peers/link.js';

const hex = (b: Buffer) => b.toString('hex');
const WS = 'ab'.repeat(16);

describe('a welcome, as a device joining takes it (0659)', () => {
  const maker = crypto.keyPair();
  const link: InviteLink = {
    workspace: { id: WS, secret: null, forkedFrom: null }, topic: 'cd'.repeat(32), issuer: { key: hex(maker.publicKey), name: 'desk' }, through: [],
    id: '0123456789abcdef', expires: 0, once: true, signature: 'ee'.repeat(64),
  };
  const linkRecord = signRecord({ kind: 'link', workspace: WS, subject: link.id, topic: link.topic!, expires: 0 }, maker);

  function joining(welcomer: string) {
    const adopt = vi.fn(async () => undefined);
    const ctx = {
      identity: { devicesIn: async () => new Set([welcomer]), addRemote: async () => 'remote', adopt, removed: async () => [] },
      ws: () => ({ id: WS, secret: '', forkedFrom: null }),
      adopted: () => undefined, name: () => 'joiner', myKey: () => 'ff'.repeat(32), joining: () => true, ticket: () => encodeLink(link),
      branch: async () => 'main', parts: () => ({ most: 100, bytes: 1 << 20, welcome: 1 << 20 }), takeRecords: async () => undefined,
      tellPresence: () => undefined, retopic: async () => undefined, sayAgain: () => undefined, syncPerson: async () => false, me: async () => null,
      signingKeyNow: async () => crypto.keyPair(), membersChanged: async () => undefined, close: async () => undefined, out: () => undefined,
      welcomed: vi.fn(), log: () => undefined,
    } as unknown as WelcomesContext;
    const peer = { key: welcomer, accepted: false, hello: { type: 'hello', workspace: WS, name: 'laptop' }, close: vi.fn() } as unknown as PeerLink & { close: ReturnType<typeof vi.fn> };
    return { welcomes: new Welcomes(ctx), adopt, peer };
  }
  const welcome = (records: unknown[]): ControlMessage => ({ type: 'welcome', name: 'laptop', members: [], branch: 'main', records, secret: '12'.repeat(32) });

  it('turns away one whose records do not hold the link it joins by', async () => {
    const { welcomes, adopt, peer } = joining('aa'.repeat(32));
    await welcomes.take(peer, welcome([]));
    expect(peer.close).toHaveBeenCalled();
    expect(adopt).not.toHaveBeenCalled();
    expect(peer.accepted).toBe(false);
  });

  it('turns away one whose record of the link is another workspace’s, or not signed', async () => {
    const other = signRecord({ kind: 'link', workspace: 'cd'.repeat(16), subject: link.id, topic: link.topic!, expires: 0 }, maker);
    const forged = { ...linkRecord, sig: '00'.repeat(64) };
    const { welcomes, adopt, peer } = joining('aa'.repeat(32));
    await welcomes.take(peer, welcome([other, forged]));
    expect(peer.close).toHaveBeenCalled();
    expect(adopt).not.toHaveBeenCalled();
  });

  it('takes one whose records hold it, and the secret it gives', async () => {
    const { welcomes, adopt, peer } = joining('aa'.repeat(32));
    await welcomes.take(peer, welcome([linkRecord]));
    expect(peer.close).not.toHaveBeenCalled();
    expect(adopt).toHaveBeenCalledWith({ id: WS, secret: '12'.repeat(32), forkedFrom: null });
  });
});

describe('a link for one person raced at two devices (0659)', () => {
  const me = crypto.keyPair();
  const loser = hex(crypto.keyPair().publicKey);
  const LINK = '0123456789abcdef';
  const join: PolicyEntry = { id: 'j1', op: { t: 'join', group: 'workspace', role: 'member', link: LINK, once: true, granter: 'aa'.repeat(32), grant: 'bb'.repeat(64), expires: 0, issuer: 'cc'.repeat(32) }, parents: [], signer: loser, proof: '' };
  const admit = (by: string): PolicyEntry => ({ id: `a-${by.slice(0, 4)}`, op: { t: 'admit', link: LINK, key: loser }, parents: [], signer: by, proof: '' });

  function node(o: { admittedBy?: string; personIn?: boolean; since?: boolean } = {}) {
    const entries = new Map<string, PolicyEntry>([[join.id, join], ...(o.admittedBy ? [[`a`, admit(o.admittedBy)] as const] : [])]);
    const newSecret = vi.fn(async () => undefined);
    const n = {
      policy: async () => ({ policy: { clashes: [{ lost: join.id, won: null, why: 'refused', refused: 'linkUsed' }], role: () => (o.personIn ? 'member' : null) }, me: null }),
      identity: {
        policyEntries: async () => entries,
        records: async () => [{ kind: 'policy', subject: join.id, at: 5, sig: 'ab' } as unknown as MemberRecord],
        personOfKey: async () => 'p'.repeat(64),
        secretSince: async () => !!o.since,
      },
      signingKeyNow: async () => me,
      newSecret, log: () => undefined, membersChanged: async () => undefined,
    };
    return { members: new Members(n as never, {}, '/nonexistent'), newSecret };
  }

  it('makes the secret anew where this device let in the device whose join lost, once', async () => {
    const { members, newSecret } = node({ admittedBy: hex(me.publicKey) });
    expect(await members.racedHere()).toBe(true);
    expect(await members.racedHere()).toBe(false);
    expect(newSecret).toHaveBeenCalledTimes(1);
  });

  it('leaves it where another device let it in, its person is in by another join, or a secret was made since', async () => {
    for (const o of [{ admittedBy: 'dd'.repeat(32) }, { admittedBy: hex(me.publicKey), personIn: true }, { admittedBy: hex(me.publicKey), since: true }]) {
      const { members, newSecret } = node(o);
      expect(await members.racedHere()).toBe(false);
      expect(newSecret).not.toHaveBeenCalled();
    }
  });
});
