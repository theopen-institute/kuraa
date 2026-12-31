// The meeting point (0806, step 2): a device with nothing but a recovery key finds the servers waiting at its backup key's
// topic, asks each as the key's holder, and opens and checks what they say. A server answers no one else.
import c from 'compact-encoding';
import crypto from 'hypercore-crypto';
import HyperDHT from 'hyperdht';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import Protomux from 'protomux';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { backupKeyOf, backupOf } from '../src/peers/backupKey.js';
import { backupXwingOf } from '../src/peers/backupXwing.js';
import { incept, resolve } from '../src/peers/kel.js';
import { askMeetingAt, askMeetingPoint, listenAtMeeting, meetKeyPair, MEETING_PROTOCOL, readMet, together, type Met, type MeetingPoint } from '../src/peers/meeting.js';
import { xeddsaSign } from '../src/xeddsa.js';

let testnet: Testnet;
/** The servers' DHT node and the asking device's apart, as on two computers: one per bootstrap list (dht.ts). */
let servers: unknown[];
let device: unknown[];
const points: MeetingPoint[] = [];

beforeAll(async () => {
  testnet = await createTestnet(3);
  servers = testnet.bootstrap as unknown[];
  device = [...servers].reverse();
});
afterAll(async () => {
  await testnet.destroy();
});
afterEach(async () => {
  for (const p of points.splice(0)) await p.close();
});

/** An identity with its recovery key, its backup key named in its log. */
function identity() {
  const recovery = crypto.keyPair();
  const key = crypto.keyPair();
  const events = [incept(key, recovery, Date.now(), backupOf(recovery))];
  const id = resolve(events)!.id;
  return { id, recovery, events, backup: backupOf(recovery), xwing: backupXwingOf(recovery).publicKey.toString('hex') };
}

const workspace = (n: number, from: string) => ({
  workspace: { id: `${n}`.padStart(32, 'a'), secret: 'b'.repeat(64), forkedFrom: null, genesis: null, branch: 'main', records: [] },
  from: { key: from, name: `server ${n}` },
  name: `Workspace ${n}`,
});

async function server(who: ReturnType<typeof identity>, o: { sealTo?: string; met?: Partial<Met> } = {}) {
  const signing = crypto.keyPair();
  const key = signing.publicKey.toString('hex');
  const p = await listenAtMeeting({
    bootstrap: servers,
    keyPair: meetKeyPair(signing.secretKey),
    backups: async () => [who.backup],
    answer: async (b) => (b !== who.backup ? null : {
      met: { person: who.id, name: 'Ada', events: who.events, workspaces: [workspace(1, key)], you: null, server: { key, name: 'Ada’s server' }, ...o.met },
      sealTo: o.sealTo ?? who.xwing,
    }),
  });
  points.push(p);
  return { key, meet: meetKeyPair(signing.secretKey).publicKey };
}

describe('the meeting point (0806, step 2)', () => {
  it('finds the servers waiting for a recovery key’s identity, and opens what each sealed to its backup key', async () => {
    const ada = identity();
    // Two seal to the backup key's X-Wing half; one that would seal to the backup key itself answers nothing (0871).
    const one = await server(ada);
    const two = await server(ada);
    await server(ada, { sealTo: ada.backup });
    const found = await askMeetingPoint(ada.id, ada.recovery, { bootstrap: device, ms: 20_000 });
    expect(found.map((f) => f.met.server.key).sort()).toEqual([one.key, two.key].sort());
    for (const f of found) {
      expect(f.met.person).toBe(ada.id);
      expect(f.met.events).toEqual(ada.events);
      expect(f.met.workspaces[0]!.from.key).toBe(f.met.server.key);
    }
    // One server asked by the key its address says (/info's `meet`), not looked for: the same, opened and checked.
    expect((await askMeetingAt(one.meet.toString('hex'), ada.id, ada.recovery, { bootstrap: device }))?.server.key).toBe(one.key);
    expect(await askMeetingAt(one.meet.toString('hex'), identity().id, ada.recovery, { bootstrap: device })).toBeNull();
    // Together: the workspace offered once in two, from each server holding it.
    const both = together(found.map((f) => ({ ...f, met: { ...f.met, workspaces: [workspace(1, f.met.server.key)] } })))!;
    expect(both.workspaces).toHaveLength(1);
    expect([both.workspaces[0]!.src.from.key, ...both.workspaces[0]!.also.map((d) => d.key)].sort()).toEqual([one.key, two.key].sort());
  }, 60_000);

  // 1130: someone let in was waited for from the next look only, up to a minute later (ten, at a server): the device they
  // lost had announced their place and was gone, and a new one asked it alone.
  it('waits for someone new once told, and no longer for someone gone', async () => {
    const ada = identity();
    const bo = identity();
    let people = [ada];
    const signing = crypto.keyPair();
    const key = signing.publicKey.toString('hex');
    const point = await listenAtMeeting({
      bootstrap: servers,
      keyPair: meetKeyPair(signing.secretKey),
      backups: async () => people.map((p) => p.backup),
      answer: async (b) => {
        const who = people.find((p) => p.backup === b);
        return who ? { met: { person: who.id, name: 'x', events: who.events, workspaces: [workspace(1, key)], you: null, server: { key, name: 'S' } }, sealTo: who.xwing } : null;
      },
    });
    points.push(point);
    expect(await askMeetingPoint(bo.id, bo.recovery, { bootstrap: device, ms: 5_000 })).toEqual([]);
    people = [bo];
    await point.refresh();
    expect((await askMeetingPoint(bo.id, bo.recovery, { bootstrap: device, ms: 20_000 })).map((f) => f.met.server.key)).toEqual([key]);
    expect(await askMeetingPoint(ada.id, ada.recovery, { bootstrap: device, ms: 5_000 })).toEqual([]);
  }, 60_000);

  // 1130: on a network that stops UDP none could be announced, and all were taken for announced, for ten minutes.
  it('announces at its next look what it could not', async () => {
    const ada = identity();
    const failing = vi.spyOn(HyperDHT.prototype, 'announce').mockImplementation(() => ({ finished: () => Promise.reject(new Error('Too few nodes responded')) }) as never);
    const s = await server(ada).finally(() => failing.mockRestore());
    const point = points.at(-1)!;
    expect(await askMeetingPoint(ada.id, ada.recovery, { bootstrap: device, ms: 5_000 })).toEqual([]);
    await point.refresh();
    expect((await askMeetingPoint(ada.id, ada.recovery, { bootstrap: device, ms: 20_000 })).map((f) => f.met.server.key)).toEqual([s.key]);
  }, 60_000);

  it('believes no server whose log is not the recovery key’s identity, or does not name its backup key now', async () => {
    const ada = identity();
    const bo = identity();
    // A server that says Bo's log for Ada's backup key: refused by the device.
    await server(ada, { met: { events: bo.events } });
    expect(await askMeetingPoint(ada.id, ada.recovery, { bootstrap: device, ms: 8_000 })).toEqual([]);
    // Read alone: another identity's, or another backup key's, refused.
    const met: Met = { person: ada.id, name: 'Ada', events: ada.events, workspaces: [], you: null, server: { key: 'c'.repeat(64), name: 'S' } };
    expect(readMet(met, ada.id, ada.backup)).not.toBeNull();
    expect(readMet(met, bo.id, ada.backup)).toBeNull();
    expect(readMet(met, ada.id, bo.backup)).toBeNull();
    expect(readMet({ ...met, workspaces: [{ name: 'x' }] }, ada.id, ada.backup)).toBeNull();
  }, 60_000);

  it('answers only the holder of the backup key, over the connection it signed', async () => {
    const ada = identity();
    const s = await server(ada);
    const dht = new HyperDHT({ bootstrap: [...servers, ...servers] as never });
    try {
      const ask = (proof: (hash: Buffer) => string) => new Promise<{ t: string; sealed?: string }>((done, fail) => {
        const socket = dht.connect(s.meet);
        socket.on('error', fail);
        const mux = Protomux.from(socket);
        const ch = mux.createChannel({ protocol: MEETING_PROTOCOL })!;
        const msg = ch.addMessage({ encoding: c.json, onmessage: (m: unknown) => { done(m as { t: string }); socket.destroy(); } });
        ch.open();
        void socket.opened.then(() => msg.send({ t: 'ask', backup: ada.backup, proof: proof(socket.handshakeHash!) }));
      });
      const message = (hash: Buffer) => Buffer.concat([Buffer.from(`${MEETING_PROTOCOL}\0ask\0`), hash, Buffer.from(ada.backup, 'hex')]);
      // Signed by another key: refused.
      const other = backupKeyOf(crypto.keyPair());
      expect(await ask((h) => xeddsaSign(other.secretKey, message(h)).toString('hex'))).toMatchObject({ t: 'refused' });
      // Signed for another connection: refused.
      const mine = backupKeyOf(ada.recovery);
      expect(await ask(() => xeddsaSign(mine.secretKey, message(Buffer.alloc(64, 7))).toString('hex'))).toMatchObject({ t: 'refused' });
      // Its holder, over this connection: answered.
      expect(await ask((h) => xeddsaSign(mine.secretKey, message(h)).toString('hex'))).toMatchObject({ t: 'met', sealed: expect.any(String) });
    } finally {
      await dht.destroy();
    }
  }, 60_000);
});
