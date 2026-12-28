// Which live edits a device takes from another, by the rule the gate judges history by (1000 R1): with the space a file
// is in and what lies beside it, so a room never takes what a commit of it would be refused; and rooms once a rule has
// changed: a device that hears of it later than another leaves no one looking at another text, unsaid. Real devices
// syncing on a local DHT, a rule held back on one of them, as where it is slow to come.
import { describe, expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { HeadlessClient } from '@kuraa-writer/session-prosemirror/testing';
import { documentHistory } from '../src/history.js';
import type { RunningHost } from './kuraa-host.js';
import { ADA, BO, SLOW, connect, dirs, file, follow, git, insertAt, inviteFrom, joinWorkspace, pair, personFor, start, testnet, together, until } from './peers-setup.js';

const CY = { name: 'Cy', email: 'cy@example.org', color: '#3d3' };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const keyOf = (h: RunningHost) => h.host.peers!.node.myKey;
const roomText = (h: RunningHost) => {
  const r = h.host.liveRooms()[0];
  return (r && h.host.roomText(r.name)) ?? '';
};
/** Whether a device takes another's edits to the notes, as it knows the rules. */
const takes = (h: RunningHost, from: RunningHost) => h.host.peers!.node.mayWrite(keyOf(from), 'notes.md', null);

/** A device that takes no records (a rule changed among them) until let: all else comes. */
function holdRecords(h: RunningHost): () => Promise<void> {
  const node = h.host.peers!.node as unknown as { takeRecords(link: unknown, records: unknown[]): Promise<void> };
  const real = node.takeRecords.bind(node);
  const held: [unknown, unknown[]][] = [];
  node.takeRecords = async (link, records) => void held.push([link, records]);
  return async () => {
    node.takeRecords = real;
    for (const [link, records] of held.splice(0)) await real(link, records);
  };
}

/** The word a page was given as its room was replaced. */
const told = (c: HeadlessClient) => c.messages.flatMap((m) => (m.type === 'reseeded' && m.why ? [m.why] : []));
const type = (c: HeadlessClient, anchor: string, text: string) => c.write(insertAt(c.read(), anchor, text));

/** Ada, Bo (and Cy) in one session of the notes, Ada first, so that her device leads it. */
async function inOne(a: RunningHost, b: RunningHost, c?: RunningHost): Promise<[HeadlessClient, HeadlessClient, HeadlessClient]> {
  const ada = await connect(a, ADA);
  await until(() => !!a.host.liveRooms()[0]?.session, 10_000, 'Ada’s session');
  expect(a.host.liveRooms()[0]!.leading).toBe(true);
  // Each once it has heard of her session: a room opened before that is one of its own, and the two would meet in either.
  const heard = async (h: RunningHost) => until(() => h.host.peerRooms!.devicesWith('notes.md').some((l) => l.key === keyOf(a)), 20_000, 'Ada’s session heard of');
  const all = [{ c: ada, h: a, user: ADA }];
  for (const [h, user] of [[b, BO], ...(c ? [[c, CY] as const] : [])] as const) {
    await heard(h);
    all.push({ c: await connect(h, user), h, user });
  }
  const clients = await together(...all);
  expect(a.host.liveRooms()[0]!.leading).toBe(true);
  return clients as [HeadlessClient, HeadlessClient, HeadlessClient];
}

describe('live edits, by the rule history is judged by (1000 R1)', () => {
  it('a person’s own file, and the format file, taken only from whom a commit of it would be', async () => {
    const { a, b, dirB } = await pair();
    const bo = await personFor(dirB);
    const [ada, bos] = [keyOf(a), keyOf(b)];
    const own = `notes.md.marks/@${bo.id}.json`;
    await until(() => a.host.peers!.node.personOfDevice(bos) === bo.id, 15_000, 'Bo known on Ada’s device');
    const node = a.host.peers!.node;
    // No rules: Bo's own file is his alone, beside a document that is there; any other may be anyone's.
    expect(node.mayWrite(bos, own, null, true)).toBe(true);
    expect(node.mayWrite(ada, own, null, true)).toBe(false);
    expect(node.mayWrite(ada, own, null, false)).toBe(true);
    // In a space, only as its reader.
    expect(node.mayWrite(bos, own, 'ab'.repeat(16), true)).toBe(false);
    // The format file, its admins' alone.
    expect(node.mayWrite(bos, '.kuraa/format.json', null)).toBe(false);
    expect(node.mayWrite(ada, '.kuraa/format.json', null)).toBe(true);
    expect(node.mayWrite(bos, 'notes.md', null)).toBe(true);
  }, 60_000 * SLOW);

  it('a right taken away: what its person wrote before their device heard of it is in no room once it has, and they are told', async () => {
    const { a, b, dirA, dirB } = await pair();
    const ada = await personFor(dirA);
    // Ada first, so that her device leads.
    const [adas, first] = await inOne(a, b);
    let bos = first;
    type(bos, 'It rained', 'Bo said hello. ');
    await until(() => adas.read().textContent.includes('Bo said hello'), 10_000, 'live between them');

    const release = holdRecords(b);
    await a.host.peers!.setRule('notes.md', [ada.id]);
    await until(() => !takes(a, b), 10_000, 'the rule on Ada’s device');
    // The rule said what her device held (1055): what it had taken stands on every device.
    expect((await a.host.peers!.node.policy()).policy.stands.commits.length).toBeGreaterThan(0);
    // Her rooms looked at again by it, before he types.
    await wait(1000);
    expect(takes(b, b)).toBe(true);
    type(bos, 'We counted', 'Bo was here. ');
    await until(() => roomText(b).includes('Bo was here'), 5000, 'Bo’s own room');
    await wait(1000);
    expect(roomText(a)).not.toContain('Bo was here');

    await release();
    await until(() => !takes(b, b), 10_000, 'the rule on Bo’s device');
    await until(() => told(bos).length > 0, 15_000, 'Bo told');
    expect(told(bos)).toEqual([expect.stringMatching(/may no longer change/)]);
    // His page goes to the room as it is now, as the app does.
    bos = await follow(bos, b, BO);
    expect(roomText(b)).not.toContain('Bo was here');
    // Not lost: among his changes not kept, on his device alone.
    const [kept] = (await b.host.peers!.access('notes.md')).notKept;
    expect(git(dirB, 'show', `${kept!.commit}:notes.md`)).toContain('Bo was here');
    expect((await documentHistory(b.host, 'notes.md')).find((c) => c.hash === kept!.commit)).toMatchObject({ kind: 'not-kept', path: 'notes.md' });
    expect(await a.host.notKept('notes.md')).toEqual([]);
    expect(git(dirA, 'for-each-ref', 'refs/kuraa/not-taken')).toBe('');
    await until(() => bos.read().textContent === adas.read().textContent, 10_000, 'one text');
    expect(bos.read().textContent).toContain('Bo said hello');
    // He reads on as Ada writes.
    type(adas, 'The tide', 'Ada goes on. ');
    await until(() => bos.read().textContent.includes('Ada goes on'), 10_000, 'Ada’s words at Bo’s');
    await until(() => file(dirA).includes('Ada goes on') && file(dirB).includes('Ada goes on'), 30_000, 'committed on both');
    for (const dir of [dirA, dirB]) expect(git(dir, 'log', '-p', '--format=%s')).not.toContain('Bo was here');
  }, 120_000 * SLOW);

  it('they are told though the others’ first answers never come: it is asked again', async () => {
    const { a, b, dirA, dirB } = await pair();
    const ada = await personFor(dirA);
    const [adas, first] = await inOne(a, b);
    let bos = first;
    type(bos, 'It rained', 'Bo said hello. ');
    await until(() => adas.read().textContent.includes('Bo said hello'), 10_000, 'live between them');
    // Ada's device answers nothing, twice, as one too busy to in time.
    const rooms = b.host.peerRooms as unknown as { ask(link: unknown, m: { op: string }, device?: string): Promise<unknown> };
    const ask = rooms.ask.bind(rooms);
    let unanswered = 0;
    rooms.ask = (link, m, device) => (m.op === 'want' && unanswered < 2 ? (unanswered++, Promise.resolve(null)) : ask(link, m, device));

    const release = holdRecords(b);
    await a.host.peers!.setRule('notes.md', [ada.id]);
    await until(() => !takes(a, b), 10_000, 'the rule on Ada’s device');
    await wait(1000);
    type(bos, 'We counted', 'Bo was here. ');
    await until(() => roomText(b).includes('Bo was here'), 5000, 'Bo’s own room');
    await release();
    await until(() => told(bos).length > 0, 30_000, 'Bo told');
    expect(unanswered).toBe(2);
    bos = await follow(bos, b, BO);
    expect(roomText(b)).not.toContain('Bo was here');
    const [kept] = (await b.host.peers!.access('notes.md')).notKept;
    expect(git(dirB, 'show', `${kept!.commit}:notes.md`)).toContain('Bo was here');
  }, 120_000 * SLOW);

  it('a right taken from the one whose device leads: the others go on without it, and it goes to them; its change is said to be not kept', async () => {
    const quick = { timings: { rejoinMs: 600 } };
    const { a, b, dirA, dirB } = await pair(quick, quick);
    const ada = await personFor(dirA);
    // Bo first, so that his device leads.
    const c = await connect(b, BO);
    await until(() => !!b.host.liveRooms()[0]?.session, 10_000, 'Bo’s session');
    expect(b.host.liveRooms()[0]!.leading).toBe(true);
    const [adas, first] = await together({ c: await connect(a, ADA), h: a, user: ADA }, { c, h: b, user: BO }) as [HeadlessClient, HeadlessClient];
    let bos = first;
    const release = holdRecords(b);
    await a.host.peers!.setRule('notes.md', [ada.id]);
    await until(() => !takes(a, b), 10_000, 'the rule on Ada’s device');
    // At once: his room may go to the session hers goes on in, before he hears of the rule (on a slow computer, before he
    // types). His page follows it there, as the app does. While his device leads, what he types is committed on it; in a
    // session hers leads, it is in his room alone, as hers does not take it.
    await until(async () => {
      bos = await follow(bos, b, BO);
      if (!bos.read().textContent.includes('Bo was here')) type(bos, 'We counted', 'Bo was here. ');
      if (b.host.liveRooms()[0]?.leading === false && a.host.liveRooms()[0]?.leading) return roomText(b).includes('Bo was here');
      return file(dirB).includes('Bo was here') && git(dirB, 'status', '--porcelain') === '';
    }, 15_000, 'Bo’s words on his device');
    expect(roomText(a)).not.toContain('Bo was here');

    await release();
    await until(async () => {
      bos = await follow(bos, b, BO);
      return !bos.read().textContent.includes('Bo was here') && bos.read().textContent === adas.read().textContent;
    }, 30_000, 'Bo’s page as Ada’s');
    type(adas, 'The tide', 'Ada goes on. ');
    await until(() => bos.read().textContent.includes('Ada goes on'), 10_000, 'Ada’s words at Bo’s');
    await until(() => [dirA, dirB].every((d) => file(d).includes('Ada goes on') && !file(d).includes('Bo was here')), 30_000, 'one file on both');
    await until(async () => (await b.host.notKept('notes.md')).length > 0, 15_000, 'Bo’s change said to be not kept');
  }, 120_000 * SLOW);

  it('a right given: what its person wrote before another device heard of it comes there once it has', async () => {
    const { a, b, dirA, dirB } = await pair();
    const [ada, bo] = [await personFor(dirA), await personFor(dirB)];
    await a.host.peers!.setRole(bo.id, 'admin');
    await a.host.peers!.setRule('notes.md', [ada.id]);
    await until(async () => !takes(b, b) && (await b.host.peers!.node.policy()).policy.isAdmin(bo.id), 15_000, 'the rule on Bo’s device');
    const [adas, bos] = await inOne(a, b);

    const release = holdRecords(a);
    await b.host.peers!.setRule('notes.md', [ada.id, bo.id]);
    await until(() => takes(b, b), 10_000, 'the rule on Bo’s device');
    type(bos, 'We counted', 'Bo was here. ');
    await until(() => roomText(b).includes('Bo was here'), 5000, 'Bo’s own room');
    await wait(1000);
    expect(roomText(a)).not.toContain('Bo was here');

    await release();
    await until(() => adas.read().textContent.includes('Bo was here'), 15_000, 'Bo’s words at Ada’s');
    expect(told(bos)).toEqual([]);
    await until(() => file(dirA).includes('Bo was here') && file(dirB).includes('Bo was here'), 30_000, 'committed on both');
  }, 120_000 * SLOW);

  it('a third device that took the words before it heard: all three see one text once every device has', async () => {
    const { a, b, dirA } = await pair();
    const ada = await personFor(dirA);
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-c-'));
    dirs.push(parent);
    const dirC = join(parent, 'notes');
    await joinWorkspace({ dir: dirC, invitation: await inviteFrom(a), name: 'cee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    git(dirC, 'config', 'user.name', 'Cy');
    git(dirC, 'config', 'user.email', 'cy@example.org');
    const c = await start(dirC);
    const cy = await personFor(dirC);
    await until(async () => (await Promise.all([a, b, c].map(async (h) => (await h.host.peers!.status()).devices.filter((d) => d.online).length))).every((n) => n >= 2), 30_000, 'all connected');
    const [adas, bos, cys] = await inOne(a, b, c);

    const [toB, toC] = [holdRecords(b), holdRecords(c)];
    await a.host.peers!.setRule('notes.md', [ada.id, cy.id]);
    await until(() => !takes(a, b), 10_000, 'the rule on Ada’s device');
    // Her rooms looked at again by it, before he types.
    await wait(1000);
    type(bos, 'We counted', 'Bo was here. ');
    await until(() => cys.read().textContent.includes('Bo was here'), 10_000, 'Bo’s words at Cy’s');
    await wait(1000);
    expect(roomText(a)).not.toContain('Bo was here');

    await toC();
    await until(() => !takes(c, b), 10_000, 'the rule on Cy’s device');
    await until(() => adas.read().textContent.includes('Bo was here'), 15_000, 'the words Cy’s device took, at Ada’s');
    await toB();
    await until(() => !takes(b, b), 10_000, 'the rule on Bo’s device');
    await wait(2500);
    // They are in the text: nothing of Bo's is taken from him, nor is he told so.
    expect(told(bos)).toEqual([]);
    expect(new Set([a, b, c].map(roomText)).size).toBe(1);
  }, 150_000 * SLOW);
});
