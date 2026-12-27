// What the audit of 24 December (the third review of that day) found in the one log (1013), each shown and mended:
// people out at the update where two identities had changed, old checkpoints taken back, links of before refused,
// a false dispute, and a workspace handed on where it could not be settled.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { another, clean, device, found, give, grant, handOver, hex, letIn, letInBeside, meet, removeP, revokeBy, role, says, someone } from './policySim.js';
import { NOT_SAID_YET } from '../src/peers/policyMaking.js';
import { foundedState } from '../src/peers/founding.js';
import { decodeLink, encodeLink, linkMessage, linkSigned } from '../src/peers/invite.js';
import { policyRead, recordOrder } from '../src/peers/policyOrder.js';
import { judge, recordKey, signRecord, type MemberRecord, type Standing } from '../src/peers/records.js';

afterEach(clean);

describe('histories made by 0.36.4 where the inviter had changed their identity and the invited recovered later', () => {
  // A change of an identity went among what cuts a key by its hash, so the later recovery could fall before the
  // change the invitation rests on, and the join was then by a key cut. It goes just before the first operation that
  // rests on it now, and one nothing rests on last.
  const dir = join(import.meta.dirname, 'histories-0.36.4-update');
  for (const f of readdirSync(dir).sort()) {
    it(`${f}: no one is out at the update`, () => {
      const h = JSON.parse(readFileSync(join(dir, f), 'utf8')) as { ws: { id: string }; pin: string; followed: string | null; names: Record<string, string>; roles: Record<string, string>; records: MemberRecord[] };
      const p = policyRead(recordOrder(h.records.filter((r) => r.kind !== 'checkpoint'), h.ws.id, h.pin, undefined, undefined, h.followed), h.ws.id, h.pin);
      const roles = Object.fromEntries(Object.entries(h.names).filter(([, name]) => name in h.roles).map(([id, name]) => [name, p.role(id)]));
      expect(roles).toEqual(h.roles);
    });
  }
});

describe('a checkpoint of before the log began again, passed on by a device that has not let go of it yet', () => {
  // Taken back, it was held for good, and Health said the update could not finish.
  const standing = (formNow: string[] = []): Standing => ({ workspace: 'w', self: 'aa'.repeat(32), members: new Set(), removed: new Set(), formNow: new Set(formNow) }) as unknown as Standing;
  const checkpoint = (o: Partial<MemberRecord>) => signRecord({ kind: 'checkpoint', workspace: 'w', subject: 'cd'.repeat(32), placed: [], signer: 'ef'.repeat(32), proof: '00'.repeat(64), ...o } as never, crypto.keyPair() as never);
  it('is refused: it says no state, appoints no one and follows none of the new form', () => {
    expect(judge(checkpoint({}), standing())).toBe('refuse');
    expect(judge(checkpoint({ previous: 'ab'.repeat(32) }), standing())).toBe('refuse');
  });
  it('is refused though this device wrote it itself (the fourth audit: it took its own back)', () => {
    const mine = crypto.keyPair();
    const st = { ...standing(), self: mine.publicKey.toString('hex') } as Standing;
    expect(judge(signRecord({ kind: 'checkpoint', workspace: 'w', subject: 'cd'.repeat(32), placed: [], signer: 'ef'.repeat(32), proof: '00'.repeat(64) } as never, mine as never), st)).toBe('refuse');
  });
  it('one of the new form is not: saying a state, appointing a writer, or following one held that is', () => {
    expect(judge(checkpoint({ state: '11'.repeat(32) }), standing())).not.toBe('refuse');
    expect(judge(checkpoint({ n: 1 }), standing())).not.toBe('refuse');
    expect(judge(checkpoint({ previous: 'ab'.repeat(32) }), standing(['ab'.repeat(32)]))).not.toBe('refuse');
  });
});

describe('an invite link made by 0.36.4 in a workspace handed on before', () => {
  // It named the handover its maker had followed, under its signature; read past, the signature no longer held.
  it('is signed still, and written out again as it came', async () => {
    const adas = await found(someone('Ada'));
    const l = decodeLink(await adas.id.createLink(null, false, undefined, { key: adas.key as never }));
    const handover = 'ab'.repeat(32);
    const device = await adas.id.deviceKey();
    const old = { ...l, handover, signature: crypto.sign(linkMessage(l.workspace.id, l.id, l.expires, l.once, l.issuer.key, l.topic, l.tip, l.grant?.linkKey, l.secretHash, l.workspace.forkedFrom, handover), device.secretKey).toString('hex') };
    expect(l.issuer.key).toBe(hex(device));
    const read = decodeLink(encodeLink(old));
    expect(read.handover).toBe(handover);
    expect(linkSigned(read)).toBe(true);
    expect(linkSigned({ ...read, handover: undefined })).toBe(false);
  });
});

describe('two of the owner’s devices each opened after the update before meeting, then an ordinary handover', () => {
  // The branch not read ended with the old owner, the one read with the new: said as a dispute between two owners,
  // with the advice to claim the workspace again.
  it('is no dispute', async () => {
    const ada = someone('Ada'), bo = someone('Bo');
    const laptop = await found(ada);
    const phone = await another(laptop, 'phone');
    const bos = (await letIn(laptop, bo))!;
    await meet(laptop, phone);
    await meet(laptop, bos);
    // Each begins the chain, apart.
    await laptop.cp.writeNow();
    await phone.cp.writeNow();
    await meet(laptop, phone);
    const writer = (await laptop.cp.settling()).writer === 'here' ? laptop : phone;
    await handOver(writer, bo);
    await writer.cp.writeNow();
    for (const d of [laptop, phone]) await give(writer, d);
    await meet(writer, bos);
    await bos.cp.writeNow();
    await meet(writer, bos);
    await meet(laptop, phone);
    for (const d of [laptop, phone, bos]) {
      expect((await d.id.policy()).owner).toBe(bo.id);
      expect((await d.cp.settling()).dispute).toBeUndefined();
    }
  });
});

describe('a workspace handed on from a device that does not confirm its changes', () => {
  // It waited for the writer; with the writer gone and the giver out since, no device of the new owner's could be
  // appointed. A handover is made only where it is settled at once (members.ts, makeOwner asks this).
  it('may not be placed there, and may on the writer', async () => {
    const ada = someone('Ada');
    const laptop = await found(ada);
    await laptop.cp.writeNow();
    const phone = await another(laptop, 'phone');
    await meet(laptop, phone);
    expect(await laptop.cp.mayPlace()).toBe(true);
    expect(await phone.cp.mayPlace()).toBe(false);
    // The laptop's term over: the phone may.
    await laptop.cp.endTerm();
    await meet(laptop, phone);
    expect(await phone.cp.mayPlace()).toBe(true);
    // So may the laptop itself: a handover made there is its person saying so. It writes nothing by itself meanwhile.
    expect(await laptop.cp.mayPlace()).toBe(true);
    expect(await laptop.cp.writeNow()).toBeNull();
    expect(await laptop.cp.takeTerm()).toBe(true);
    expect(await laptop.cp.mayPlace()).toBe(true);
  });

  // The notes app, handing its notes on as it becomes its person's device: founded, with no checkpoint written yet.
  // After the handover the owner is another, and the first checkpoint is the owner's: so it is written before.
  it('is settled by a device that had written no checkpoint, made the writer first', async () => {
    const ada = someone('Ada');
    const bo = someone('Bo');
    const lost = await found(ada);
    await letIn(lost, bo);
    await handOver(lost, bo);
    expect(await lost.cp.placeAll()).toBe(false);
    const laptop = await found(ada);
    await letIn(laptop, bo);
    // Until a first checkpoint is read, what waits is said to wait for the owner's Kuraa, not since a date.
    expect((await laptop.cp.settling()).notBegun).toBe(true);
    expect(await laptop.cp.placesHere()).toBe(true);
    expect((await laptop.cp.settling()).notBegun).toBeUndefined();
    await handOver(laptop, bo);
    expect(await laptop.cp.placeAll()).toBe(true);
    expect((await laptop.id.policy()).owner).toBe(bo.id);
  });
});

// The fourth audit of 24 December.
describe('someone let in whose join had not seen the word that let it in', () => {
  it('is in all the same: a join is read after its admit, where held', async () => {
    // Without the rule the two went by their IDs: in or out by chance, so several are tried.
    for (let i = 0; i < 8; i++) {
      const ada = someone('Ada');
      const bo = someone('Bo');
      const laptop = await found(ada);
      const bos = await letInBeside(laptop, bo);
      expect(await role(laptop, bo)).toBe('member');
      await laptop.cp.writeNow();
      await give(laptop, bos);
      expect(await role(bos, bo)).toBe('member');
    }
  });
});

describe('a writer made so while behind', () => {
  it('goes on from the end of the chain of before once it holds it, so what that writer settled stays', async () => {
    const ada = someone('Ada');
    const bo = someone('Bo');
    const mac = await found(ada);
    await mac.cp.writeNow();
    const pad = await another(mac, 'pad');
    await meet(mac, pad);
    await mac.cp.writeNow();
    // The Mac lets Bo in and settles it, the iPad off; then the Mac is lost, and the iPad, on alone, signs it out.
    const bos = (await letIn(mac, bo))!;
    await mac.cp.writeNow();
    await give(mac, bos);
    await revokeBy(pad, mac.key);
    await pad.cp.writeNow();
    expect((await pad.cp.settling()).writer).toBe('here');
    // It hears what the Mac had settled, from Bo's device: Bo stays in, on both.
    await give(bos, pad);
    await pad.cp.writeNow();
    await pad.cp.writeNow();
    expect(await role(pad, bo)).toBe('member');
    expect((await pad.cp.settling()).writer).toBe('here');
    await give(pad, bos);
    expect(await role(bos, bo)).toBe('member');
    expect((await bos.id.settled()).tail).toHaveLength(0);
  });
});

describe('a key’s revocation a checkpoint places', () => {
  it('is taken from whoever passes it on, a device in too: one joining later stayed behind it for good', () => {
    const r = signRecord({ kind: 'revoke-key', workspace: 'w', subject: 'ab'.repeat(32), person: 'p' } as never, crypto.keyPair() as never);
    const st = (placed: string[]): Standing => ({ workspace: 'w', self: 'aa'.repeat(32), members: new Set(), removed: new Set(), placed: new Set(placed) }) as unknown as Standing;
    expect(judge(r, st([]))).toBe('wait');
    expect(judge(r, st([recordKey(r)]))).toBe('take');
  });
});

// The fifth audit of 24 December.
describe('a join asked for before its device has said whose it is', () => {
  it('is not made: it would name no one, and settled before the statement came was no one’s for good', async () => {
    const ada = someone('Ada');
    const eve = someone('Eve');
    const laptop = await found(ada);
    await laptop.cp.writeNow();
    const l = decodeLink(await laptop.id.createLink(null, true, undefined, { key: laptop.key as never }));
    const eves = await device(eve, 'Eve’s', (await laptop.id.workspace())!, await laptop.id.pin());
    await laptop.id.admit(l.id, hex(eves.key), laptop.key as never);
    await give(laptop, eves);
    await expect(eves.id.joinPolicy(l, eves.key as never)).rejects.toThrow(NOT_SAID_YET);
    // Said, it is made, names her, and counts though the owner's device settled in between.
    await give(eves, laptop);
    await laptop.cp.writeNow();
    await says(eves);
    await eves.id.joinPolicy(l, eves.key as never);
    expect((await eves.id.records()).find((r) => r.op?.t === 'join')?.person).toBe(eve.id);
    await give(eves, laptop);
    await laptop.cp.writeNow();
    expect(await role(laptop, eve)).toBe('member');
  });
});

describe('a device that gave the confirming up', () => {
  it('goes on by itself once the owner has no other device in', async () => {
    const ada = someone('Ada');
    const bo = someone('Bo');
    const laptop = await found(ada);
    await laptop.cp.writeNow();
    const phone = await another(laptop, 'phone');
    await meet(laptop, phone);
    await laptop.cp.writeNow();
    expect(await laptop.cp.endTerm()).toBe(true);
    expect((await laptop.cp.settling()).stoodDown).toBe(true);
    // The phone signed out: no one else to go on.
    await revokeBy(laptop, phone.key);
    await letIn(laptop, bo);
    await laptop.cp.writeNow();
    const s = await laptop.cp.settling();
    expect(s.stoodDown).toBeUndefined();
    expect(s.writer).toBe('here');
    expect((await laptop.id.settled()).tail).toHaveLength(0);
  });
});

// The sixth audit of 24 December.
describe('a computer removed by the owner or an admin', () => {
  it('is none its person has in the workspace: nothing handed to them by it, no confirming moved to it', async () => {
    const ada = someone('Ada');
    const bo = someone('Bo');
    const mac = await found(ada);
    await mac.cp.writeNow();
    const bos = (await letIn(mac, bo))!;
    await mac.cp.writeNow();
    expect(await mac.id.hasDeviceIn(bo.id)).toBe(true);
    await mac.id.dropKey(hex(bos.key), [], mac.key as never);
    await mac.cp.writeNow();
    expect(await mac.id.hasDeviceIn(bo.id)).toBe(false);
    // The owner's own other device removed so: the confirming is not offered to it, nor waited on once given up.
    const phone = await another(mac, 'phone');
    await meet(mac, phone);
    await mac.cp.writeNow();
    expect((await mac.cp.settling()).canMove).toBe(true);
    await mac.id.dropKey(hex(phone.key), [], mac.key as never);
    await mac.cp.writeNow();
    expect((await mac.cp.settling()).canMove).toBeUndefined();
  });
});

describe('a workspace whose handover can be confirmed by no one', () => {
  // Two of the owner's devices began the log apart; one handed on to Bo; the other's longer chain came, and its device
  // went away; the old owner left.
  it('is Bo’s to write since the handover begins the log again (1050), and claimed again all the same', async () => {
    const ada = someone('Ada');
    const bo = someone('Bo');
    const cy = someone('Cy');
    const laptop = await found(ada);
    const phone = await another(laptop, 'phone');
    const bos = (await letIn(laptop, bo))!;
    await letIn(laptop, cy);
    await meet(laptop, phone);
    await meet(laptop, bos);
    // Asked to on each (1021): two chains begun apart, the phone's the longer by the end. (Unasked, the phone wrote
    // none here, the two were as long, and which was read fell to their IDs.)
    await phone.cp.writeNow(true);
    await laptop.cp.writeNow();
    expect(await laptop.cp.placesHere()).toBe(true);
    await handOver(laptop, bo);
    await laptop.cp.placeAll();
    await meet(laptop, bos);
    await grant(phone, cy, 'admin');
    await phone.cp.writeNow(true);
    await grant(phone, cy, 'member');
    await phone.cp.writeNow(true);
    await meet(laptop, phone);
    await meet(laptop, bos);
    await removeP(laptop, ada).catch(() => undefined);
    await meet(laptop, bos);
    for (let i = 0; i < 3; i++) await bos.cp.writeNow();
    // Since 1050 the handover began the log again under Bo, whose device writes it: the other chain, the longer, is
    // of the log before and takes nothing from it. (Before, Bo read as the owner and no checkpoint of theirs counted.)
    const now = await bos.cp.settling();
    expect((await bos.id.policy()).owner).toBe(bo.id);
    expect(now.writer).toBe('here');
    expect(now.settled).toBe(now.of);
    // Claimed again it is Bo's, with a log of its own that Bo's device confirms.
    await bos.id.forkUnder(bo.id, bos.key as never, foundedState(await bos.id.policy(), bo.id, null));
    expect((await bos.id.policy()).isOwner(bo.id)).toBe(true);
    await grant(bos, cy, 'admin');
    await bos.cp.writeNow();
    const s = await bos.cp.settling();
    expect(s.writer).toBe('here');
    expect(s.dispute).toBeUndefined();
    expect((await bos.id.settled()).tail).toHaveLength(0);
    expect(await role(bos, cy)).toBe('admin');
  });
});
