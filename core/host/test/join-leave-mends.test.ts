// Mends to joining and leaving that change no form, each from a test that failed first: a checkpoint's ID checked as
// its record comes (records.ts, readRecord), the readers a beginning names withheld though the device stopped between
// the pin and the note (identity.ts, goOnUnder), and a join not ended as done where its operation in the policy could
// not be made (welcomes.ts).
import { afterEach, describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { another, clean, found, give, grant, letIn, meet, removeP, role, someone, type Dev } from './policySim.js';
import { outByLeavingBefore } from '../src/peers/reacting.js';
import { Welcomes, type WelcomesContext } from '../src/peers/welcomes.js';
import { NOT_SAID_YET } from '../src/peers/policyMaking.js';
import type { ControlMessage, PeerLink } from '../src/peers/link.js';

afterEach(clean);

const all = async (devices: Dev[]) => { for (let i = 0; i < 3; i++) for (const a of devices) for (const b of devices) await meet(a, b); };

describe('a checkpoint as its record comes', () => {
  it('is not taken where its ID is not what it says, so an altered copy is not kept in the true one’s place', async () => {
    const [ada, bo] = [someone('Ada'), someone('Bo')];
    const laptop = await found(ada);
    await laptop.cp.writeNow();
    const phone = await another(laptop, 'Ada-2');
    await all([laptop, phone]);
    await letIn(laptop, bo);
    await grant(laptop, bo, 'admin');
    const before = new Set((await laptop.id.records()).filter((r) => r.kind === 'checkpoint').map((r) => r.subject));
    await laptop.cp.writeNow();
    const records = JSON.parse(JSON.stringify(await laptop.id.records())) as { kind: string; subject: string; state?: string }[];
    const made = records.find((r) => r.kind === 'checkpoint' && !before.has(r.subject))!;
    expect(made?.state).toBeTruthy();
    // All it places, then a copy of it that says the log makes something else, its ID and signature as they were.
    await phone.id.takeRecords(records.filter((r) => r !== made));
    await phone.id.takeRecords([{ ...made, state: 'ab'.repeat(32) }]);
    await phone.id.takeRecords([made]);
    const held = (await phone.id.records()).filter((r) => r.kind === 'checkpoint' && r.subject === made.subject);
    expect(held.map((r) => r.state)).toEqual([made.state]);
    expect((await phone.id.settled()).chain.at(-1)?.id).toBe(made.subject);
  });
});

describe('the readers a beginning names', () => {
  it('are withheld from though the device stopped between pinning the beginning and noting them (1042)', async () => {
    const [ada, bo, cy] = [someone('Ada'), someone('Bo'), someone('Cy')];
    const laptop = await found(ada);
    await laptop.cp.writeNow();
    const bos = (await letIn(laptop, bo))!;
    const cys = (await letIn(laptop, cy))!;
    await laptop.cp.writeNow();
    const devices = [laptop, bos, cys];
    await all(devices);
    // A space of Bo's and Cy's, which Ada, the owner, does not read.
    const space = await bos.id.newSpace([bo.id, cy.id], bos.key as never);
    await all(devices);
    await laptop.cp.writeNow();
    await all(devices);
    // Cy's device away while the laptop confirms more; then a beginning whose state says Ada reads the space.
    await grant(laptop, cy, 'admin');
    await laptop.cp.writeNow();
    await all([laptop, bos]);
    const pin = (await laptop.id.pin())!;
    const read = await laptop.id.settled();
    const good = (await laptop.id.policy()).state!(pin);
    const spaces = good.spaces.map(([id, x]) => (id === space ? [id, { ...x, audience: [...x.audience, ada.id].sort() }] : [id, x])) as typeof good.spaces;
    const making = (laptop.id as unknown as { making: { makePolicy(op: unknown, key: unknown): Promise<string> } }).making;
    const forged = await making.makePolicy({ t: 'genesis', state: { ...good, spaces, at: read.chain.at(-1)!.id } }, laptop.key);
    const record = (await laptop.id.records()).filter((r) => r.subject === forged);
    // Cy's device stops just after it has pinned the beginning: what it does next there fails, once.
    const inner = cys.id as unknown as { leaveBefore(): Promise<void> };
    const leave = inner.leaveBefore.bind(cys.id);
    let stopped = false;
    inner.leaveBefore = async () => {
      if (!stopped && (await cys.id.pin()) === forged) {
        stopped = true;
        throw new Error('stopped');
      }
      return leave();
    };
    await cys.id.takeRecords(JSON.parse(JSON.stringify(record))).catch(() => undefined);
    expect(stopped).toBe(true);
    expect(await cys.id.pin()).toBe(forged);
    // Started again, it finishes going on under it, and gives Ada nothing of the space all the same.
    await cys.id.goOnIfBegun();
    expect((await cys.id.policy()).audienceReaders(space).has(ada.id)).toBe(true);
    expect([...((await cys.id.withheldReaders()).get(space) ?? [])]).toEqual([ada.id]);
  });
});

describe('a device welcomed as it joins', () => {
  async function welcomedWith(joinPolicy: () => Promise<void>) {
    const laptop = await found(someone('Ada'));
    const ticket = await laptop.id.createLink(null, true, undefined, { key: laptop.key as never });
    const said = { out: [] as string[], welcomed: 0, closed: 0 };
    const ctx = {
      identity: { joinPolicy, removed: async () => [] as string[], setJoinWaiting: async () => undefined, joinWaiting: async () => null },
      ws: () => ({ id: 'w', secret: 's', forkedFrom: null }),
      joining: () => true,
      ticket: () => ticket,
      myKey: () => 'bb'.repeat(32),
      takeRecords: async () => undefined,
      me: async () => ({ id: 'p', name: 'Bo' }),
      syncPerson: async () => true,
      signingKeyNow: async () => crypto.keyPair(),
      membersChanged: async () => undefined,
      close: async () => void said.closed++,
      out: (why: string) => void said.out.push(why),
      welcomed: () => void said.welcomed++,
      log: () => undefined,
    } as unknown as WelcomesContext;
    const welcomes = new Welcomes(ctx);
    const link = { accepted: true, key: 'aa'.repeat(32) } as unknown as PeerLink;
    await welcomes.take(link, { type: 'welcome', name: 'Ada', members: [], branch: 'main', secret: 's', records: [] } as unknown as ControlMessage);
    return { said, welcomes };
  }

  it('is not in, and says why, where its join could not be made in the policy', async () => {
    const { said, welcomes } = await welcomedWith(async () => {
      throw new Error('no space left on device');
    });
    expect(said.welcomed).toBe(0);
    expect(welcomes.joinedIn).toBe(false);
    expect(said.out).toHaveLength(1);
    expect(said.out[0]).toMatch(/no space left on device/);
    expect(said.closed).toBe(1);
  });

  it('is in where its join only waits for the device to say whose it is, or was made', async () => {
    for (const joinPolicy of [async () => undefined, async () => { throw new Error(NOT_SAID_YET); }]) {
      const { said, welcomes } = await welcomedWith(joinPolicy);
      expect(said.welcomed).toBe(1);
      expect(welcomes.joinedIn).toBe(true);
      expect(said.out).toEqual([]);
    }
  });
});

describe('someone back by a link whose leaving is heard only after (1144)', () => {
  /** Who would be let in again on a device, as its records say. */
  const again = async (d: Dev) => {
    const at = new Map((await d.id.records()).filter((r) => r.kind === 'policy').map((r) => [r.subject, r.at]));
    return outByLeavingBefore(await d.id.policy(), await d.id.policyEntries(), at);
  };
  /** Ada's workspace, with Bo and Cy; Cy leaves with only Bo there to hear it. */
  async function left() {
    const [ada, bo, cy] = [someone('Ada'), someone('Bo'), someone('Cy')];
    const adas = await found(ada);
    const bos = (await letIn(adas, bo))!;
    const cys = (await letIn(adas, cy))!;
    await all([adas, bos, cys]);
    await removeP(cys, cy);
    await give(cys, bos);
    expect([await role(bos, cy), await role(adas, cy)]).toEqual([null, 'member']);
    await new Promise((r) => setTimeout(r, 5));
    return { adas, bos, cys, cy };
  }

  it('is out as it comes, and the one who let them in gives them their place again, for everyone', async () => {
    const { adas, bos, cys, cy } = await left();
    const anew = (await letIn(adas, cy))!;
    expect(await role(adas, cy)).toBe('member');
    expect(await again(adas)).toEqual([]);
    await give(bos, adas);
    expect(await role(adas, cy)).toBe(null);
    const [one, ...more] = await again(adas);
    expect(more).toEqual([]);
    expect(one).toMatchObject({ who: cy.id, by: adas.key.publicKey.toString('hex'), group: 'workspace', role: 'member' });
    await grant(adas, cy, 'member');
    await all([adas, bos, anew, cys]);
    for (const d of [adas, bos, anew]) expect(await role(d, cy)).toBe('member');
    expect(await again(adas)).toEqual([]);
    // Leaving again, knowing of it all: out, and left so.
    await removeP(anew, cy);
    await all([adas, bos, anew]);
    expect(await role(adas, cy)).toBe(null);
    expect(await again(adas)).toEqual([]);
  });

  it('stays out where they left after they were let in, or were taken out by someone else', async () => {
    const { adas, bos, cy } = await left();
    const anew = (await letIn(adas, cy))!;
    await removeP(anew, cy);
    await give(anew, adas);
    await give(bos, adas);
    expect(await role(adas, cy)).toBe(null);
    expect(await again(adas)).toEqual([]);
    const two = await left();
    const back = (await letIn(two.adas, two.cy))!;
    await removeP(two.adas, two.cy);
    await all([two.adas, two.bos, back]);
    expect(await role(two.adas, two.cy)).toBe(null);
    expect(await again(two.adas)).toEqual([]);
  });
});
