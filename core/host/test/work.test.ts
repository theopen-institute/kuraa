// Work sent to a device that can do it (0368): a chunk run asked of another device, and answered there, as the work
// module says, with two Works joined by links that hand each message across.
import { duplexPair } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import type { ControlMessage, PeerLink } from '../src/peers/link.js';
import type { OfferedFor } from '../src/peers/offers.js';
import { WorkElsewhere, type OfferingDevice } from '../src/peers/workElsewhere.js';
import { DeviceWork } from '../src/device-work.js';
import { answerReader, Work, type Asker, type WorkAnswer, type WorkContext, type WorkMade } from '../src/peers/work.js';
import { readRenderAsk, renderKind, type RendersHere } from '../src/render-work.js';
import { readWorkRun, runKind, type WorkRun } from '../src/run-work.js';

const ADA = 'a'.repeat(64);
const BO = 'b'.repeat(64);
const RUN: WorkRun = { path: 'notes.Rmd', language: 'r', code: 'x + 1', chunk: { label: 'count', index: 0, codeHash: 'h' }, color: '#33d' };

/** What a device's Work is given in these tests: chunk runs (run-work.ts) and renders (render-work.ts). */
interface Doer extends Partial<Omit<WorkContext, 'kinds'>> {
  forWhom?: OfferedFor;
  run?: (asker: Asker, run: WorkRun, anyPart: boolean, signal: AbortSignal) => Promise<WorkAnswer>;
  stop?: (path: string) => void;
  renderFor?: OfferedFor;
  render?: RendersHere['render'];
}

function workOf({ forWhom = 'nobody', run = async () => ({ ok: false, why: 'no' }), stop = () => undefined, renderFor = 'nobody', render = async () => ({ refused: 'no' }), ...ctx }: Doer = {}, o?: { backWithinMs?: number }): Work {
  const runner = { enabled: true, runFor: forWhom, renderFor, interrupt: stop, describe: () => Promise.reject(new Error('not asked')), standaloneRenderers: [], engineRenderers: [] };
  return new Work({
    kinds: [renderKind({ runner: () => runner, render }), runKind({ runner: () => runner, run })],
    myPerson: () => null, asker: async () => null, mayRead: () => true, mayWrite: () => true,
    log: () => undefined,
    ...ctx,
  }, o);
}

/**
 * Ada's device, which asks, and the doer's, which answers: `doer` what the doer works by. Each Work's
 * messages reach the other through a fake link; `sent` is what each said.
 */
function pairOf({ askerPerson = 'p-bo', doerPerson = 'p-ada', ...doer }: Doer & { askerPerson?: string | null; doerPerson?: string | null } = {}) {
  const sent: { from: string; m: ControlMessage }[] = [];
  const ran: { asker: Asker; run: WorkRun }[] = [];
  const anyParts: boolean[] = [];
  const stopped: string[] = [];
  const asking = workOf();
  const doing = workOf({
    forWhom: 'members',
    myPerson: () => doerPerson,
    asker: async (key) => (key === ADA ? { key, person: askerPerson, name: 'Bo' } : null),
    run: async (asker, run, anyPart) => {
      ran.push({ asker, run });
      anyParts.push(anyPart);
      return { ok: true, record: { id: 'r1', state: 'queued' } };
    },
    stop: (path) => stopped.push(path),
    ...doer,
  });
  // The link the asker holds reaches the doer (its key the doer's); the doer's answers reach the asker.
  const toDoer = { key: BO, send: (m: ControlMessage) => (sent.push({ from: ADA, m }), queueMicrotask(() => doing.received(toAsker, m as never))) } as unknown as PeerLink;
  const toAsker = { key: ADA, send: (m: ControlMessage) => (sent.push({ from: BO, m }), queueMicrotask(() => asking.received(toDoer, m as never))) } as unknown as PeerLink;
  return { asking, doing, toDoer, toAsker, sent, ran, anyParts, stopped };
}

describe('a run asked of another device', () => {
  it('is run there for a person in the workspace, the run as it was queued given back', async () => {
    const { asking, toDoer, ran } = pairOf();
    expect(await asking.ask(toDoer, 'run', RUN)).toEqual({ ok: true, record: { id: 'r1', state: 'queued' } });
    expect(ran).toEqual([{ asker: { key: ADA, person: 'p-bo', name: 'Bo' }, run: RUN }]);
  });

  it('is refused where the doer runs code for nobody, or only for its own person’s devices', async () => {
    const no = pairOf({ forWhom: 'nobody' });
    expect(await no.asking.ask(no.toDoer, 'run', RUN)).toEqual({ ok: false, why: 'This device does not run code for other devices.' });
    const own = pairOf({ forWhom: 'own' });
    expect(await own.asking.ask(own.toDoer, 'run', RUN)).toMatchObject({ ok: false, why: expect.stringMatching(/own person/) });
    // Its own person's other device: run.
    const mine = pairOf({ forWhom: 'own', askerPerson: 'p-ada' });
    expect(await mine.asking.ask(mine.toDoer, 'run', RUN)).toMatchObject({ ok: true });
    expect(no.ran.length + own.ran.length).toBe(0);
  });

  it('is refused for a device with no person (a server), for someone who may not read the document, and for one not known', async () => {
    const server = pairOf({ askerPerson: null });
    expect(await server.asking.ask(server.toDoer, 'run', RUN)).toMatchObject({ ok: false, why: expect.stringMatching(/only for people/) });
    const unread = pairOf({ mayRead: () => false });
    expect(await unread.asking.ask(unread.toDoer, 'run', RUN)).toEqual({ ok: false, why: 'You may not read that document.' });
    const stranger = pairOf({ asker: async () => null });
    expect(await stranger.asking.ask(stranger.toDoer, 'run', RUN)).toMatchObject({ ok: false });
    expect(server.ran.length + unread.ran.length + stranger.ran.length).toBe(0);
  });

  it('is run in part as any piece of a chunk only for someone who may change the document, else as whole lines (security audit of 2026-12-20, PA-4)', async () => {
    const part = { ...RUN, chunk: { ...RUN.chunk, partial: true } };
    const writer = pairOf();
    await writer.asking.ask(writer.toDoer, 'run', part);
    const reader = pairOf({ mayWrite: () => false });
    await reader.asking.ask(reader.toDoer, 'run', part);
    // A whole chunk is the document's code whoever asks.
    await reader.asking.ask(reader.toDoer, 'run', RUN);
    expect([...writer.anyParts, ...reader.anyParts]).toEqual([true, false, false]);
  });

  it('goes as it always has: what is asked under `run`, answered with the run’s record (1000 M4)', async () => {
    const { asking, toDoer, sent } = pairOf();
    await asking.ask(toDoer, 'run', RUN);
    asking.stopAsked('notes.Rmd', () => toDoer);
    const id = expect.stringMatching(/^[0-9a-f]{24}$/);
    expect(sent).toEqual([
      { from: ADA, m: { type: 'work', id, run: RUN } },
      { from: BO, m: { type: 'worked', id, ok: true, record: { id: 'r1', state: 'queued' } } },
      { from: ADA, m: { type: 'work-stop', path: 'notes.Rmd' } },
    ]);
  });

  it('is refused where it is of a kind the device does not know', async () => {
    const { asking, toDoer } = pairOf();
    expect(await asking.ask(toDoer, 'transcribe', { path: 'notes.Rmd' })).toEqual({ ok: false, why: 'That is not work this device understands.' });
  });

  it('is refused when what is asked is not a run of the right shape', async () => {
    const { asking, toDoer, ran } = pairOf();
    for (const bad of [{ ...RUN, path: '' }, { ...RUN, language: 'r; rm' }, { ...RUN, chunk: { ...RUN.chunk, index: -1 } }, { ...RUN, code: 5 }]) {
      expect(await asking.ask(toDoer, 'run', bad as WorkRun)).toEqual({ ok: false, why: 'That is not work this device understands.' });
    }
    expect(ran).toEqual([]);
    // A colour that is not one left out; the language read as lower case.
    expect(readWorkRun({ ...RUN, language: 'R', color: 'red' })).toEqual({ path: RUN.path, language: 'r', code: RUN.code, chunk: RUN.chunk });
  });

  it('takes no more than eight runs from one device at once', async () => {
    const waiting: (() => void)[] = [];
    const { asking, toDoer } = pairOf({ run: () => new Promise<WorkAnswer>((r) => waiting.push(() => r({ ok: true, record: {} }))) });
    const asked = Array.from({ length: 9 }, () => asking.ask(toDoer, 'run', RUN));
    expect(await asked[8]).toMatchObject({ ok: false, why: expect.stringMatching(/enough of your runs/) });
    for (const go of waiting) go();
    expect((await Promise.all(asked.slice(0, 8))).every((a) => a.ok)).toBe(true);
    // Answered: taken again.
    const again = asking.ask(toDoer, 'run', RUN);
    await new Promise((r) => setTimeout(r, 0));
    waiting.at(-1)!();
    expect(await again).toMatchObject({ ok: true });
  });

  it('is answered as not done where the device goes, or does not answer in time', async () => {
    const silent = { key: BO, send: () => undefined } as unknown as PeerLink;
    const asking = workOf();
    const gone = asking.ask(silent, 'run', RUN);
    asking.gone(BO);
    expect(await gone).toEqual({ ok: false, why: 'The other device went offline.' });
    expect(await asking.ask(silent, 'run', RUN, 20)).toEqual({ ok: false, why: 'The other device did not answer in time.' });
  });

  it('is asked again of a device whose link was replaced while it ran it, and run there once (1000 A11)', async () => {
    let finish!: () => void;
    const ran: WorkRun[] = [];
    const doing = workOf({
      forWhom: 'members', myPerson: () => 'p-ada', asker: async (key) => ({ key, person: 'p-bo', name: 'Bo' }),
      run: async (_asker, run) => {
        ran.push(run);
        await new Promise<void>((r) => (finish = r));
        return { ok: true, record: { id: run.id, state: 'queued' } };
      },
    });
    const asking = workOf();
    // A link between the two, each end's messages handed across while it is open.
    const linkPair = () => {
      const ends = { open: true, toDoer: null as unknown as PeerLink, toAsker: null as unknown as PeerLink };
      ends.toDoer = { key: BO, send: (m: ControlMessage) => ends.open && queueMicrotask(() => doing.received(ends.toAsker, m as never)) } as unknown as PeerLink;
      ends.toAsker = { key: ADA, send: (m: ControlMessage) => ends.open && queueMicrotask(() => asking.received(ends.toDoer, m as never)) } as unknown as PeerLink;
      return ends;
    };
    const first = linkPair();
    const run = { ...RUN, id: 'mj1x2k-a1b2c3' };
    const answer = asking.ask(first.toDoer, 'run', run);
    await vi.waitFor(() => expect(ran).toHaveLength(1));
    // The link replaced (node.ts, linkUp): the old one closed first, then the device let in on the new one.
    first.open = false;
    asking.lost(BO);
    const second = linkPair();
    asking.back(second.toDoer);
    await new Promise((r) => setTimeout(r, 0));
    finish();
    expect(await answer).toEqual({ ok: true, record: { id: 'mj1x2k-a1b2c3', state: 'queued' } });
    expect(ran).toHaveLength(1);
  });

  it('is answered as not done where the device whose link closed is not back in a while', async () => {
    const silent = { key: BO, send: () => undefined } as unknown as PeerLink;
    const asking = workOf({}, { backWithinMs: 20 });
    const answer = asking.ask(silent, 'run', RUN);
    asking.lost(BO);
    expect(await answer).toEqual({ ok: false, why: 'The other device went offline.' });
  });

  it('is run again where asked again under its id after it was refused', async () => {
    const ran: WorkRun[] = [];
    const { asking, toDoer } = pairOf({ run: async (_asker, run) => (ran.push(run), ran.length === 1 ? { ok: false, why: 'not synced yet' } : { ok: true, record: { id: run.id } }) });
    const run = { ...RUN, id: 'mj1x2k-a1b2c3' };
    expect(await asking.ask(toDoer, 'run', run)).toEqual({ ok: false, why: 'not synced yet' });
    expect(await asking.ask(toDoer, 'run', run)).toEqual({ ok: true, record: { id: 'mj1x2k-a1b2c3' } });
    expect(ran).toHaveLength(2);
  });

  it('is answered only by the device asked', async () => {
    const { asking, toDoer } = pairOf({ run: () => new Promise(() => undefined) });
    const answer = asking.ask(toDoer, 'run', RUN, 200);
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
    await asking.ask(toDoer, 'run', RUN);
    asking.stopAsked('notes.Rmd', (key) => (key === BO ? toDoer : undefined));
    asking.stopAsked('other.Rmd', (key) => (key === BO ? toDoer : undefined));
    await new Promise((r) => setTimeout(r, 0));
    expect(stopped).toEqual(['notes.Rmd']);
    const unread = pairOf({ mayRead: () => false });
    await unread.asking.ask(unread.toDoer, 'run', RUN);
    unread.asking.stopAsked('notes.Rmd', () => unread.toDoer);
    await new Promise((r) => setTimeout(r, 0));
    expect(unread.stopped).toEqual([]);
  });
});

describe('a run its asker gave up waiting for (1000 A11)', () => {
  const ID = 'mj1x2k-a1b2c3';

  /** A doer whose runs are taken when the test says, and a link to it as often as the test makes one: `open` false, nothing goes over it. */
  function slow() {
    const taking: { run: WorkRun; signal: AbortSignal; take: (a?: WorkAnswer) => void }[] = [];
    const sent: ControlMessage[] = [];
    const doing = workOf({
      forWhom: 'members', myPerson: () => 'p-ada', asker: async (key) => ({ key, person: 'p-bo', name: 'Bo' }),
      run: (_asker, run, _any, signal) => new Promise((r) => taking.push({ run, signal, take: (a = { ok: true, record: { id: run.id } }) => r(a) })),
    });
    const asking = workOf({}, { backWithinMs: 20 });
    const connect = (from = ADA) => {
      const ends = { toDoer: { key: BO, closed: false }, toAsker: { key: from, closed: false } } as unknown as Record<'toDoer' | 'toAsker', { key: string; closed: boolean; send: (m: ControlMessage) => void }>;
      const link = (l: object) => l as unknown as PeerLink;
      ends.toDoer.send = (m) => !ends.toDoer.closed && (sent.push(m), queueMicrotask(() => doing.received(link(ends.toAsker), m as never)));
      ends.toAsker.send = (m) => !ends.toAsker.closed && queueMicrotask(() => asking.received(link(ends.toDoer), m as never));
      return { link: link(ends.toDoer), close: () => (ends.toDoer.closed = ends.toAsker.closed = true), send: (m: ControlMessage) => ends.toDoer.send(m) };
    };
    return { asking, taking, sent, connect };
  }
  const settled = () => new Promise((r) => setTimeout(r, 5));

  it('is told so under the ask’s id, and stops as it is taken, its answer never given', async () => {
    const { asking, taking, sent, connect } = slow();
    const to = connect();
    expect(await asking.ask(to.link, 'run', { ...RUN, id: ID }, 20)).toEqual({ ok: false, why: 'The other device did not answer in time.' });
    await settled();
    expect(sent).toEqual([{ type: 'work', id: expect.any(String), run: { ...RUN, id: ID } }, { type: 'work-unwanted', id: (sent[0] as { id: string }).id }]);
    expect(taking[0]!.signal.aborted).toBe(true);
    // Asked again under the run's own id: done anew, not joined to the one that stops.
    const again = asking.ask(to.link, 'run', { ...RUN, id: ID });
    await settled();
    expect(taking).toHaveLength(2);
    expect(taking[1]!.signal.aborted).toBe(false);
    taking[0]!.take({ ok: true, record: { id: 'the first' } });
    taking[1]!.take();
    expect(await again).toEqual({ ok: true, record: { id: ID } });
  });

  it('goes on where the two crossed: its answer went on the same link; and is stopped by no one else', async () => {
    const { asking, taking, sent, connect } = slow();
    const to = connect();
    const answer = asking.ask(to.link, 'run', { ...RUN, id: ID });
    await settled();
    const { id } = sent[0] as { id: string };
    // Another device saying it no longer wants it: it never asked.
    connect('c'.repeat(64)).send({ type: 'work-unwanted', id });
    await settled();
    expect(taking[0]!.signal.aborted).toBe(false);
    taking[0]!.take();
    expect(await answer).toMatchObject({ ok: true });
    to.send({ type: 'work-unwanted', id });
    await settled();
    expect(taking[0]!.signal.aborted).toBe(false);
  });

  it('is told as it connects again, where it was gone when given up; stopped though it had taken it, its answer lost with the link', async () => {
    const { asking, taking, sent, connect } = slow();
    const first = connect();
    const answer = asking.ask(first.link, 'run', { ...RUN, id: ID });
    await settled();
    first.close();
    taking[0]!.take();
    asking.lost(BO);
    expect(await answer).toEqual({ ok: false, why: 'The other device went offline.' });
    expect(sent.map((m) => m.type)).toEqual(['work']);
    expect(taking[0]!.signal.aborted).toBe(false);
    asking.back(connect().link);
    await settled();
    expect(sent.map((m) => m.type)).toEqual(['work', 'work-unwanted']);
    expect(taking[0]!.signal.aborted).toBe(true);
  });

  it('is told again on the next link, where the one it was told on went soon after', async () => {
    const { asking, taking, sent, connect } = slow();
    const first = connect();
    const given = asking.ask(first.link, 'run', { ...RUN, id: ID }, 30);
    await settled();
    // The connection is gone, not yet known to be: nothing sent on it comes.
    (first.link as unknown as { send: () => void }).send = () => undefined;
    expect(await given).toMatchObject({ ok: false });
    asking.back(connect().link);
    await settled();
    expect(sent.map((m) => m.type)).toEqual(['work', 'work-unwanted']);
    expect(taking[0]!.signal.aborted).toBe(true);
  });

  it('asked again under another ask’s id (its asker started again), is that ask’s to stop', async () => {
    const { asking, taking, sent, connect } = slow();
    const to = connect();
    void asking.ask(to.link, 'run', { ...RUN, id: ID });
    await settled();
    const again = asking.ask(to.link, 'run', { ...RUN, id: ID }, 30);
    await settled();
    expect(taking).toHaveLength(1);
    const [first] = sent as { id: string }[];
    to.send({ type: 'work-unwanted', id: first!.id });
    await settled();
    expect(taking[0]!.signal.aborted).toBe(false);
    expect(await again).toMatchObject({ ok: false });
    await settled();
    expect(taking[0]!.signal.aborted).toBe(true);
  });

  it('a person’s Stop reaches what no device has taken yet, and no other is asked; one not connected is told as it comes back', async () => {
    const { asking, taking, sent, connect } = slow();
    const to = connect();
    const elsewhere = new WorkElsewhere({ log: () => undefined, spaceOf: () => null } as never, { links: new Map<string, object>([[BO, Object.assign(to.link, { accepted: true })], ['c'.repeat(64), { accepted: true, closed: false }]]) } as never, '', { closed: () => false, savingBattery: () => false }, null);
    Object.assign(elsewhere, { work: asking, offeredForMe: async () => [{ key: BO, name: 'Mac', online: true }, { key: 'c'.repeat(64), name: 'PC', online: true }] as OfferingDevice[] });
    const asked = elsewhere.ask('run', { ...RUN, id: ID } as never, () => true);
    await settled();
    elsewhere.stopAsked(RUN.path);
    expect(await asked).toEqual({ why: 'It was stopped.', stopped: true });
    await settled();
    expect(taking[0]!.signal.aborted).toBe(true);
    expect(sent.map((m) => m.type)).toEqual(['work', 'work-unwanted', 'work-stop']);

    const taken = asking.ask(to.link, 'run', { ...RUN, id: 'mj1x2k-a1b2c4' });
    await settled();
    taking[1]!.take();
    expect(await taken).toMatchObject({ ok: true });
    to.close();
    elsewhere.stopAsked(RUN.path);
    asking.back(connect().link);
    await settled();
    expect(taking[1]!.signal.aborted).toBe(true);
  });

  it('is said to be cancelled, as a run stopped before its turn is, and not run here instead', async () => {
    const work = new DeviceWork({ peers: { elsewhere: { ask: async () => ({ why: 'It was stopped.', stopped: true }) } }, log: () => undefined } as never, { writeForRender: async () => undefined, broadcastPath: () => undefined });
    expect(await work.runElsewhere({ ...RUN, id: ID })).toMatchObject({ record: { id: ID, path: RUN.path, state: 'cancelled', outputs: [] } });
    expect(work.askedOf(RUN.path)).toEqual([]);
  });
});

describe('a render asked of another device', () => {
  const ASK = { kind: 'render', path: 'notes.Rmd', format: 'pdf', hash: 'c'.repeat(64) };

  it('is read bounded: a document (not a folder), a format, the content’s hash', () => {
    expect(readRenderAsk(ASK)).toEqual({ path: 'notes.Rmd', format: 'pdf', hash: 'c'.repeat(64) });
    expect(readRenderAsk({ ...ASK, comments: [{ by: 'Bo' }] })).toMatchObject({ comments: [{ by: 'Bo' }] });
    expect(readRenderAsk({ ...ASK, author: 'Bo' })).toMatchObject({ author: 'Bo' });
    for (const bad of [{ ...ASK, kind: 'run' }, { ...ASK, author: 7 }, { ...ASK, author: 'x'.repeat(401) }, { ...ASK, path: 'book/' }, { ...ASK, format: 'PDF!' }, { ...ASK, hash: 'abc' }, { ...ASK, comments: 'x' }]) expect(readRenderAsk(bad)).toBeNull();
  });

  it('has its answer read as it comes, in any pieces: progress, then what was made', () => {
    const told: string[] = [];
    let answer: WorkMade | null = null;
    const r = answerReader((m) => told.push(m), (a) => (answer = a));
    const file = Buffer.from('%PDF-1.7 made');
    const all = Buffer.concat([Buffer.from(`${JSON.stringify({ progress: 'Building…' })}\n${JSON.stringify({ done: true, ok: true, message: 'Rendered.', log: 'ok', size: file.length })}\n`), file]);
    for (let i = 0; i < all.length; i += 7) r.take(all.subarray(i, i + 7));
    expect(told).toEqual(['Building…']);
    expect(answer).toEqual({ ok: true, message: 'Rendered.', log: 'ok', output: file });
  });

  it('is refused, or lost, as the doer says or stops', () => {
    let answer: WorkMade | null = null;
    answerReader(() => undefined, (a) => (answer = a)).take(Buffer.from(`${JSON.stringify({ refused: 'Not yet synced.' })}\n`));
    expect(answer).toEqual({ refused: 'Not yet synced.' });
    // A file shorter than said: the stream ended first.
    const r = answerReader(() => undefined, () => undefined);
    r.take(Buffer.from(`${JSON.stringify({ done: true, ok: true, message: '', log: '', size: 100 })}\nshort`));
    expect(r.ended()).toEqual({ refused: 'The other device stopped answering.' });
    // Too large, or not JSON.
    const big = answerReader(() => undefined, (a) => (answer = a));
    big.take(Buffer.from(`${JSON.stringify({ done: true, ok: true, size: 1e12 })}\n`));
    expect(answer).toEqual({ refused: 'The other device stopped answering.' });
    answer = null;
    answerReader(() => undefined, (a) => (answer = a)).take(Buffer.from('nonsense\n'));
    expect(answer).toEqual({ refused: 'The other device stopped answering.' });
  });

  it('is rendered plainly for its own person’s devices by default, with code only for those it runs code for', async () => {
    const asked: boolean[] = [];
    const serve = async (o: { renderFor: 'nobody' | 'own' | 'members'; runFor: 'nobody' | 'own' | 'members'; person: string }) => {
      const work = workOf({
        forWhom: o.runFor, renderFor: o.renderFor, myPerson: () => 'p-ada', asker: async (key) => ({ key, person: o.person, name: 'Bo' }),
        render: async (_a, _ask, mayRunCode) => (asked.push(mayRunCode), { ok: true, message: 'Rendered.', log: '', output: Buffer.from('x') }),
      });
      return (work as unknown as { serveStream: (l: PeerLink, v: object, p: () => void, s: AbortSignal) => Promise<WorkMade> }).serveStream({ key: ADA } as PeerLink, ASK, () => undefined, new AbortController().signal);
    };
    expect(await serve({ renderFor: 'own', runFor: 'nobody', person: 'p-ada' })).toMatchObject({ ok: true });
    expect(await serve({ renderFor: 'own', runFor: 'nobody', person: 'p-bo' })).toEqual({ refused: 'This device does not render for other devices.' });
    expect(await serve({ renderFor: 'own', runFor: 'members', person: 'p-bo' })).toMatchObject({ ok: true });
    expect(asked).toEqual([false, true]);
  });

  it('goes as it always has: the ask with its kind, the doer’s lines, then the file (1000 M4)', async () => {
    const doing = workOf({
      renderFor: 'members', asker: async (key) => ({ key, person: 'p-bo', name: 'Bo' }),
      render: async (_a, ask, _code, progress) => (progress('Building…'), { ok: true, message: `Rendered ${ask.path}.`, log: 'ok', output: Buffer.from('%PDF') }),
    });
    const opened: object[] = [];
    let wire = '';
    const link = { key: BO, openWork: (ask: Record<string, unknown>) => {
      opened.push(ask);
      const [here, there] = duplexPair();
      here.on('data', (b: Buffer) => (wire += b.toString()));
      doing.receivedStream({ key: ADA } as PeerLink, ask, there);
      return here;
    } } as unknown as PeerLink;
    const told: string[] = [];
    const { kind: _kind, ...ask } = ASK;
    expect(await workOf().askStream(link, 'render', ask, (m) => told.push(m), new AbortController().signal)).toEqual({ ok: true, message: 'Rendered notes.Rmd.', log: 'ok', output: Buffer.from('%PDF') });
    expect(told).toEqual(['Building…']);
    expect(opened).toEqual([ASK]);
    expect(wire).toBe('{"progress":"Building…"}\n{"done":true,"ok":true,"message":"Rendered notes.Rmd.","log":"ok","size":4}\n%PDF');
    // Of a kind the device does not know: refused.
    expect(await workOf().askStream(link, 'transcribe', ask, () => undefined, new AbortController().signal)).toEqual({ refused: 'That is not work this device understands.' });
  });
});
