// 0659: links after a removal. A welcome from a device that does not hold the link joined by (a device removed before
// it was made) is not taken. 0670: a welcome from a device not the link's maker is held back until another shows it
// in; a lost device's link is unlinked by an admin's. (The secret made anew after a race or a leaving went with 0916:
// the removal carries the secret.)
import { LinkLife } from '../src/peers/linkState.js';
import { describe, expect, it, vi } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { digestOf } from '../src/peers/gossip.js';
import { Inviting, type InvitingContext } from '../src/peers/inviting.js';
import { NodeMembership } from '../src/peers/nodeMembership.js';
import { Welcomes, type WelcomesContext } from '../src/peers/welcomes.js';
import { encodeLink, type InviteLink } from '../src/peers/invite.js';
import { signRecord, type MemberRecord } from '../src/peers/records.js';
import type { ControlMessage, PeerLink } from '../src/peers/link.js';

const hex = (b: Buffer) => b.toString('hex');
const WS = 'ab'.repeat(16);

describe('a welcome, as a device joining takes it (0659)', () => {
  const maker = crypto.keyPair();
  const link: InviteLink = {
    workspace: { id: WS, forkedFrom: null }, topic: 'cd'.repeat(32), issuer: { key: hex(maker.publicKey), name: 'desk' },
    id: '0123456789abcdef', expires: 0, once: true, signature: 'ee'.repeat(64),
  };
  const linkRecord = signRecord({ kind: 'link', workspace: WS, subject: link.id, topic: link.topic!, expires: 0 }, maker);

  function joining(welcomer: string) {
    const adopt = vi.fn(async () => undefined);
    const holdBack = vi.fn(async () => undefined);
    const ctx = {
      identity: { devicesIn: async () => new Set([welcomer]), addRemote: async () => 'remote', adopt, removed: async () => [], secretMatches: async () => true },
      ws: () => ({ id: WS, secret: '', forkedFrom: null }),
      adopted: () => undefined, name: () => 'joiner', myKey: () => 'ff'.repeat(32), joining: () => true, ticket: () => encodeLink(link),
      branch: async () => 'main', parts: () => ({ most: 100, bytes: 1 << 20, welcome: 1 << 20 }), takeRecords: async () => undefined,
      tellPresence: () => undefined, retopic: async () => undefined, sayAgain: () => undefined, syncPerson: async () => false, me: async () => null,
      signingKeyNow: async () => crypto.keyPair(), membersChanged: async () => undefined, close: async () => undefined, out: () => undefined,
      welcomed: vi.fn(), holdBack, log: () => undefined,
    } as unknown as WelcomesContext;
    const peer = Object.assign(new LinkLife(), { key: welcomer, hello: { type: 'hello', workspace: WS, name: 'laptop' }, close: vi.fn() }) as unknown as PeerLink & { close: ReturnType<typeof vi.fn> };
    return { welcomes: new Welcomes(ctx), adopt, peer, holdBack };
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

  it('holds back a device that let it in other than the link’s maker, until another shows it in (0670)', async () => {
    const other = joining('aa'.repeat(32));
    await other.welcomes.take(other.peer, welcome([linkRecord]));
    expect(other.holdBack).toHaveBeenCalledWith('aa'.repeat(32));
    const byMaker = joining(hex(maker.publicKey));
    await byMaker.welcomes.take(byMaker.peer, welcome([linkRecord]));
    expect(byMaker.holdBack).not.toHaveBeenCalled();
  });
});

describe('a device that let this one in, held back (0670)', () => {
  const WELCOMER = 'aa'.repeat(32);
  const OTHER = 'bb'.repeat(32);
  const records = [{ kind: 'link', subject: 'x', at: 1, sig: 'ab' } as unknown as MemberRecord];
  function node(removed: string[]) {
    const refsMissed = vi.fn(async () => undefined);
    const setHeldBack = vi.fn(async () => undefined);
    // Its rooms told of the device let go of, so they send it what they hold (0670: peers.ts, rooms.connected).
    const heldIn = vi.fn();
    // And said its space keys and pack logs, held from it meanwhile (0778: nodeHistory.ts, sayKeys).
    const sayKeys = vi.fn();
    const welcomer = { key: WELCOMER, accepted: true, closed: false };
    const links = new Map([[WELCOMER, welcomer]]);
    const n = {
      held: new Set([WELCOMER]), removedKeys: new Set<string>(), links,
      ctx: {
        ws: () => ({ id: WS }), links: () => links,
        identity: { records: async () => records, removed: async () => removed, setHeldBack },
        log: () => undefined, refsMissed, events: () => ({ heldIn }), sayKeys,
      },
    };
    const confirm = (by: unknown) => (NodeMembership.prototype as unknown as { confirmHeld(this: unknown, by: unknown): Promise<void> }).confirmHeld.call(n, by);
    return { n, confirm, refsMissed, setHeldBack, heldIn, sayKeys };
  }
  const peer = (key: string, digest: string) => ({ key, accepted: true, closed: false, remote: 'desk', hello: { workspace: WS, digest } });

  it('stays held while only it, or a device holding other records, has spoken', async () => {
    const { n, confirm, refsMissed } = node([]);
    await confirm(peer(WELCOMER, digestOf(records)));
    await confirm(peer(OTHER, 'ff'.repeat(32)));
    expect(n.held.has(WELCOMER)).toBe(true);
    expect(refsMissed).not.toHaveBeenCalled();
  });

  it('is let go of once another device holds the same records: told what it missed if in, nothing if out', async () => {
    const inStill = node([]);
    await inStill.confirm(peer(OTHER, digestOf(records)));
    expect(inStill.n.held.size).toBe(0);
    expect(inStill.refsMissed).toHaveBeenCalledTimes(1);
    expect(inStill.setHeldBack).toHaveBeenCalledWith([]);
    expect(inStill.heldIn).toHaveBeenCalledWith(inStill.n.links.get(WELCOMER));
    expect(inStill.sayKeys).toHaveBeenCalledWith(inStill.n.links.get(WELCOMER));
    const out = node([WELCOMER]);
    await out.confirm(peer(OTHER, digestOf(records)));
    expect(out.n.held.size).toBe(0);
    expect(out.refsMissed).not.toHaveBeenCalled();
    expect(out.heldIn).not.toHaveBeenCalled();
    expect(out.sayKeys).not.toHaveBeenCalled();
  });
});

describe('the link a lost device joined by (0670)', () => {
  const admin = crypto.keyPair();
  const lost = 'dd'.repeat(32);
  const LINK = '0123456789abcdef';
  function inviting(o: { cut: boolean; revoked?: boolean; admin?: boolean; expires?: number }) {
    const records = [
      { kind: 'policy', subject: 'j1', signer: lost, op: { t: 'join', group: 'workspace', role: 'member', link: LINK, once: false, granter: 'aa'.repeat(32), grant: 'bb'.repeat(64), expires: o.expires ?? 0, issuer: 'cc'.repeat(32), linkKey: 'ee'.repeat(32) } },
      ...(o.revoked === false ? [] : [{ kind: 'revoke-link', subject: LINK, by: 'ff'.repeat(32) }]),
    ] as unknown as MemberRecord[];
    const makePolicy = vi.fn(async () => 'h');
    const policy = { founded: true, rulesVersion: 14, unlinked: new Set<string>(), unlinks: () => false, out: { keys: new Map(), people: new Map() }, isAdmin: () => o.admin !== false };
    const ctx = {
      stateDir: mkdtempSync(join(tmpdir(), 'kuraa-inviting-')),
      workspace: async () => ({ id: WS, secret: '12'.repeat(32), forkedFrom: null }), pin: async () => 'pin', policy: async () => policy,
      records: async () => records, deviceKey: async () => admin,
      who: () => ({ personOf: new Map([[hex(admin.publicKey), { key: 'q'.repeat(64) }]]) }),
      cutKeys: async () => new Map(o.cut ? [[lost, {}]] : []), makePolicy,
    } as unknown as InvitingContext;
    return { inviting: new Inviting(ctx), makePolicy };
  }

  it('is unlinked by an admin’s device, though another revoked it on record', async () => {
    const { inviting: i, makePolicy } = inviting({ cut: true });
    await i.unlinkStale(admin);
    expect(makePolicy).toHaveBeenCalledWith({ t: 'unlink', link: LINK, group: 'workspace' }, admin);
  });

  it('is not unlinked for having expired: whoever was let in by it in time, on a device not heard from yet, stays in (the audit of 24 December)', async () => {
    const { inviting: i, makePolicy } = inviting({ cut: false, revoked: false, expires: 1 });
    await i.unlinkStale(admin);
    expect(makePolicy).not.toHaveBeenCalled();
  });

  it('is not where the key that joined by it is not cut, the link is not revoked, or the device is no admin’s', async () => {
    for (const o of [{ cut: false }, { cut: true, revoked: false }, { cut: true, admin: false }]) {
      const { inviting: i, makePolicy } = inviting(o);
      await i.unlinkStale(admin);
      expect(makePolicy).not.toHaveBeenCalled();
    }
  });
});
