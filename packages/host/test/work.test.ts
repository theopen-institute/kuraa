// Work sent to a device that can do it (0368): a chunk run asked of another device, and answered there, as the work
// module says, with two Works joined by links that hand each message across.
import { describe, expect, it } from 'vitest';
import type { ControlMessage, PeerLink } from '../src/peers/link.js';
import type { OfferedFor } from '../src/peers/offers.js';
import { readWorkRun, Work, type Asker, type WorkAnswer, type WorkContext, type WorkRun } from '../src/peers/work.js';

const ADA = 'a'.repeat(64);
const BO = 'b'.repeat(64);
const RUN: WorkRun = { path: 'notes.Rmd', language: 'r', code: 'x + 1', chunk: { label: 'count', index: 0, codeHash: 'h' }, color: '#33d' };

/**
 * Ada's device, which asks, and the doer's, which answers: `doer` the context the doer works by. Each Work's
 * messages reach the other through a fake link; `sent` is what each said.
 */
function pairOf(doer: Partial<WorkContext> & { forWhom?: OfferedFor; askerPerson?: string | null; doerPerson?: string | null } = {}) {
  const sent: { from: string; m: ControlMessage }[] = [];
  const ran: { asker: Asker; run: WorkRun }[] = [];
  const stopped: string[] = [];
  const base = (): WorkContext => ({
    runFor: () => 'nobody', myPerson: () => null, asker: async () => null, mayRead: () => true,
    run: async () => ({ ok: false, why: 'no' }), stop: () => undefined, log: () => undefined,
  });
  const asking = new Work(base());
  const doing = new Work({
    ...base(),
    runFor: () => doer.forWhom ?? 'members',
    myPerson: () => (doer.doerPerson === undefined ? 'p-ada' : doer.doerPerson),
    asker: async (key) => (key === ADA ? { key, person: doer.askerPerson === undefined ? 'p-bo' : doer.askerPerson, name: 'Bo' } : null),
    run: async (asker, run) => {
      ran.push({ asker, run });
      return { ok: true, record: { id: 'r1', state: 'queued' } };
    },
    stop: (path) => stopped.push(path),
    ...doer,
  });
  // The link the asker holds reaches the doer (its key the doer's); the doer's answers reach the asker.
  const toDoer = { key: BO, send: (m: ControlMessage) => (sent.push({ from: ADA, m }), queueMicrotask(() => doing.received(toAsker, m as never))) } as unknown as PeerLink;
  const toAsker = { key: ADA, send: (m: ControlMessage) => (sent.push({ from: BO, m }), queueMicrotask(() => asking.received(toDoer, m as never))) } as unknown as PeerLink;
  return { asking, doing, toDoer, toAsker, sent, ran, stopped };
}

describe('a run asked of another device', () => {
  it('is run there for a person in the workspace, the run as it was queued given back', async () => {
    const { asking, toDoer, ran } = pairOf();
    expect(await asking.ask(toDoer, RUN)).toEqual({ ok: true, record: { id: 'r1', state: 'queued' } });
    expect(ran).toEqual([{ asker: { key: ADA, person: 'p-bo', name: 'Bo' }, run: RUN }]);
  });

  it('is refused where the doer runs code for nobody, or only for its own person’s devices', async () => {
    const no = pairOf({ forWhom: 'nobody' });
    expect(await no.asking.ask(no.toDoer, RUN)).toEqual({ ok: false, why: 'This device does not run code for other devices.' });
    const own = pairOf({ forWhom: 'own' });
    expect(await own.asking.ask(own.toDoer, RUN)).toMatchObject({ ok: false, why: expect.stringMatching(/own person/) });
    // Its own person's other device: run.
    const mine = pairOf({ forWhom: 'own', askerPerson: 'p-ada' });
    expect(await mine.asking.ask(mine.toDoer, RUN)).toMatchObject({ ok: true });
    expect(no.ran.length + own.ran.length).toBe(0);
  });

  it('is refused for a device with no person (a server), for someone who may not read the document, and for one not known', async () => {
    const server = pairOf({ askerPerson: null });
    expect(await server.asking.ask(server.toDoer, RUN)).toMatchObject({ ok: false, why: expect.stringMatching(/only for people/) });
    const unread = pairOf({ mayRead: () => false });
    expect(await unread.asking.ask(unread.toDoer, RUN)).toEqual({ ok: false, why: 'You may not read that document.' });
    const stranger = pairOf({ asker: async () => null });
    expect(await stranger.asking.ask(stranger.toDoer, RUN)).toMatchObject({ ok: false });
    expect(server.ran.length + unread.ran.length + stranger.ran.length).toBe(0);
  });

  it('is refused when what is asked is not a run of the right shape', async () => {
    const { asking, toDoer, ran } = pairOf();
    for (const bad of [{ ...RUN, path: '' }, { ...RUN, language: 'r; rm' }, { ...RUN, chunk: { ...RUN.chunk, index: -1 } }, { ...RUN, code: 5 }]) {
      expect(await asking.ask(toDoer, bad as WorkRun)).toEqual({ ok: false, why: 'That is not work this device understands.' });
    }
    expect(ran).toEqual([]);
    // A colour that is not one left out; the language read as lower case.
    expect(readWorkRun({ ...RUN, language: 'R', color: 'red' })).toEqual({ path: RUN.path, language: 'r', code: RUN.code, chunk: RUN.chunk });
  });

  it('takes no more than eight runs from one device at once', async () => {
    const waiting: (() => void)[] = [];
    const { asking, toDoer } = pairOf({ run: () => new Promise<WorkAnswer>((r) => waiting.push(() => r({ ok: true, record: {} }))) });
    const asked = Array.from({ length: 9 }, () => asking.ask(toDoer, RUN));
    expect(await asked[8]).toMatchObject({ ok: false, why: expect.stringMatching(/enough of your runs/) });
    for (const go of waiting) go();
    expect((await Promise.all(asked.slice(0, 8))).every((a) => a.ok)).toBe(true);
    // Answered: taken again.
    const again = asking.ask(toDoer, RUN);
    await new Promise((r) => setTimeout(r, 0));
    waiting.at(-1)!();
    expect(await again).toMatchObject({ ok: true });
  });

  it('is answered as not done where the device goes, or does not answer in time', async () => {
    const silent = { key: BO, send: () => undefined } as unknown as PeerLink;
    const asking = new Work({ runFor: () => 'nobody', myPerson: () => null, asker: async () => null, mayRead: () => true, run: async () => ({ ok: true, record: {} }), stop: () => undefined, log: () => undefined });
    const gone = asking.ask(silent, RUN);
    asking.gone(BO);
    expect(await gone).toEqual({ ok: false, why: 'The other device went offline.' });
    expect(await asking.ask(silent, RUN, 20)).toEqual({ ok: false, why: 'The other device did not answer in time.' });
  });

  it('is answered only by the device asked', async () => {
    const { asking, toDoer } = pairOf({ run: () => new Promise(() => undefined) });
    const answer = asking.ask(toDoer, RUN, 200);
    await new Promise((r) => setTimeout(r, 0));
    // Another device (its key not the one asked) says it is done: not taken.
    const other = { key: 'c'.repeat(64), send: () => undefined } as unknown as PeerLink;
    const asked = (asking as unknown as { asked: Map<string, unknown> }).asked;
    const [askedId] = [...asked.keys()];
    asking.received(other, { type: 'worked', id: askedId, ok: true, record: { forged: true } } as never);
    expect(await answer).toEqual({ ok: false, why: 'The other device did not answer in time.' });
  });

  it('is stopped on the devices asked to run some of a document, by one that may read it', async () => {
    const { asking, toDoer, stopped } = pairOf();
    await asking.ask(toDoer, RUN);
    asking.stopAsked('notes.Rmd', (key) => (key === BO ? toDoer : undefined));
    asking.stopAsked('other.Rmd', (key) => (key === BO ? toDoer : undefined));
    await new Promise((r) => setTimeout(r, 0));
    expect(stopped).toEqual(['notes.Rmd']);
    const unread = pairOf({ mayRead: () => false });
    await unread.asking.ask(unread.toDoer, RUN);
    unread.asking.stopAsked('notes.Rmd', () => unread.toDoer);
    await new Promise((r) => setTimeout(r, 0));
    expect(unread.stopped).toEqual([]);
  });
});
