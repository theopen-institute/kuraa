// Which forks a workspace knows of (1070): its own line, those made by people who said so as they left, and those someone
// in both told it of. Over the real Identity and Checkpointing, on copies that pass their records.
import { afterEach, describe, expect, it } from 'vitest';
import { founding } from '../src/peers/founding.js';
import { forksToTell } from '../src/peers/forksKnown.js';
import { overShares, PEOPLE_MOST } from '../src/peers/peopleQuota.js';
import { judge, readRecord, signRecord, type Standing } from '../src/peers/records.js';
import crypto from 'hypercore-crypto';
import { forkHere } from './forkHere.js';
import { another, clean, found, hex, letIn, meet, on, removeP, someone, type Dev } from './policySim.js';

afterEach(clean);

const forked = async (d: Dev): Promise<Dev> => on(d, (await forkHere(d.id, d.p.id, d.key)).id);
const wsOf = async (d: Dev) => (await d.id.workspace())!.id;
const known = async (d: Dev) => (await d.id.forksKnown()).map((f) => [f.fork, f.from, f.by]);

describe('the forks a workspace knows of (1070)', () => {
  it('are told by someone in both, once, to everyone in it: a fork, a fork of that, and one made of the first', async () => {
    const [ada, bo] = [someone('Ada'), someone('Bo')];
    const adas = await found(ada);
    const bos = (await letIn(adas, bo))!;
    // Bo's second device, which goes on in the fork; the first stays.
    const bos2 = await another(bos, 'Bo’s second');
    const first = await wsOf(adas);
    expect(await known(adas)).toEqual([]);
    const fork = await forked(bos2);
    const second = await wsOf(fork);
    expect(await known(fork)).toEqual([[second, first, bo.id]]);
    // Bo, in both, tells the first; everyone in it has it from there.
    expect(await bos.id.tellForks(await fork.id.forksKnown())).toBe(1);
    expect(await bos.id.tellForks(await fork.id.forksKnown())).toBe(0);
    await meet(bos, adas);
    expect(await known(adas)).toEqual([[second, first, bo.id]]);
    // Nothing but that it exists is said of it.
    const said = (await adas.id.records()).filter((r) => r.kind === 'fork');
    expect(said).toHaveLength(1);
    expect(Object.keys(said[0]!).sort()).toEqual(['at', 'by', 'from', 'kind', 'made', 'person', 'sig', 'subject', 'v', 'workspace']);
    // Forked in turn: its line says both, and the first is told of the one it lacks.
    const again = await forked(fork);
    const third = await wsOf(again);
    expect(await known(again)).toEqual([[second, first, bo.id], [third, second, bo.id]]);
    expect(await adas.id.tellForks(await again.id.forksKnown())).toBe(1);
    // One made of the first now begins knowing the others.
    const other = await forked(bos);
    const fourth = await wsOf(other);
    await meet(adas, bos);
    expect((await known(other)).map((f) => f[0])).toContain(second);
    expect((await known(other)).at(-1)).toEqual([fourth, first, bo.id]);
    // Never told of itself.
    expect(forksToTell(fourth, [], await other.id.forksKnown()).map((f) => f.fork)).not.toContain(fourth);
  });

  it('are told handed back, once, by someone in both (1152)', async () => {
    const [ada, bo] = [someone('Ada'), someone('Bo')];
    const adas = await found(ada);
    const bos = (await letIn(adas, bo))!;
    await meet(adas, bos);
    const fork = await forked(await another(bos, 'Bo’s second'));
    await bos.id.tellForks(await fork.id.forksKnown());
    const adaAgain = someone('Ada again').id;
    await fork.id.sayHanded(adaAgain);
    expect((await fork.id.forksKnown()).map((f) => f.handed)).toEqual([adaAgain]);
    expect(await bos.id.tellForks(await fork.id.forksKnown())).toBe(1);
    expect(await bos.id.tellForks(await fork.id.forksKnown())).toBe(0);
    await meet(bos, adas);
    expect((await adas.id.forksKnown()).map((f) => f.handed)).toEqual([adaAgain]);
    // One not handed back takes nothing away.
    expect(await adas.id.tellForks([{ fork: await wsOf(fork), from: await wsOf(adas), by: bo.id, at: 5 }])).toBe(0);
  });

  it('counts one its maker said as they left, and takes no word of someone taken out', async () => {
    const [ada, bo] = [someone('Ada'), someone('Bo')];
    const adas = await found(ada);
    const bos = (await letIn(adas, bo))!;
    await meet(adas, bos);
    const f = founding(await bos.id.policy(), bo.id);
    await bos.id.sayFounded(f, bos.key as never);
    await meet(bos, adas);
    expect(await known(adas)).toEqual([[f.workspace, await wsOf(adas), bo.id]]);
    await removeP(adas, bo);
    await adas.cp.writeNow();
    await bos.id.tellForks([{ fork: 'ab'.repeat(16), from: await wsOf(adas), by: bo.id, at: 5 }]);
    await adas.id.takeRecords(await bos.id.records());
    expect((await known(adas)).map((k) => k[0])).toEqual([f.workspace]);
  });

  it('is a record signed whole, taken from members alone; past a device’s share none is made', async () => {
    const key = crypto.keyPair();
    const ws = 'ef'.repeat(16);
    const r = signRecord({ kind: 'fork', workspace: ws, subject: 'ab'.repeat(16), from: ws, person: 'cd'.repeat(32), made: 7 }, key);
    expect(readRecord(JSON.parse(JSON.stringify(r)))).toEqual(r);
    for (const changed of [{ ...r, from: 'aa'.repeat(16) }, { ...r, made: 8 }, { ...r, person: 'ce'.repeat(32) }, { ...r, name: 'Ada' }]) expect(readRecord(changed)).toBeNull();
    const standing = (members: string[], removed: string[] = []): Standing => ({ workspace: ws, self: '00'.repeat(32), members: new Set(members), removed: new Set(removed), managers: new Set() });
    expect(judge(r, standing([hex(key)]))).toBe('take');
    expect(judge(r, standing([]))).toBe('wait');
    expect(judge(r, standing([], [hex(key)]))).toBe('refuse');

    const adas = await found(someone('Ada'));
    const many = Array.from({ length: PEOPLE_MOST.key + 5 }, (_, i) => ({ fork: i.toString(16).padStart(32, '0'), from: ws, by: 'cd'.repeat(32), at: i }));
    let told = 0;
    // As many as an hour allows, then no more; nothing told is past the share.
    told += await adas.id.tellForks(many).catch(() => 0);
    const records = await adas.id.records();
    expect(records.filter((x) => x.kind === 'fork').length).toBeLessThanOrEqual(PEOPLE_MOST.key);
    expect(told).toBeLessThanOrEqual(PEOPLE_MOST.key);
    expect(overShares(records).over.size).toBe(0);
  });
});
