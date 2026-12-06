// Runs waiting for a device that is offline (0368, step 5): kept on disk, sent when one would take them, failed when
// one refuses or their day is up, dropped when stopped.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RunRecord } from '@kuraa-writer/session/server';
import { WAIT_MS, WaitingRuns } from '../src/peers/waiting.js';
import type { WorkRun } from '../src/peers/work.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const run = (id: string, path = 'notes.Rmd'): WorkRun & { id: string } => ({ id, path, language: 'r', code: 'x + 1', chunk: { label: null, index: 0, codeHash: 'h' } });
const BO = { name: 'Bo', color: '#33d' };

function setup(answer: (run: WorkRun) => { record: RunRecord } | { why: string | null } = () => ({ why: null })) {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-waiting-'));
  dirs.push(dir);
  const told: RunRecord[] = [];
  const sent: string[] = [];
  let now = Date.UTC(2026, 11, 4);
  const make = () => new WaitingRuns(join(dir, 'waiting.json'), {
    send: async (r) => (sent.push(r.id!), answer(r)),
    tell: (_path, record) => told.push(record),
    log: () => undefined,
    now: () => now,
  });
  return { waiting: make(), make, told, sent, file: join(dir, 'waiting.json'), later: (ms: number) => (now += ms) };
}

describe('a run waiting for a device', () => {
  it('is shown as queued on that device and waiting, kept on disk, and waits on while none is online', async () => {
    const { waiting, make, told, sent, file } = setup();
    const record = await waiting.add(run('m1-aaaaaa'), BO, 'r', 'Mac mini');
    expect(record).toMatchObject({ id: 'm1-aaaaaa', state: 'queued', device: 'Mac mini', waiting: true, by: BO });
    expect(told).toEqual([record]);
    expect(await waiting.of('notes.Rmd')).toEqual([record]);
    expect(await waiting.of('other.Rmd')).toEqual([]);
    await waiting.tryAll();
    expect(sent).toEqual(['m1-aaaaaa']);
    expect(await waiting.of('notes.Rmd')).toEqual([record]);
    // Read back after a restart.
    expect(JSON.parse(readFileSync(file, 'utf8'))).toHaveLength(1);
    expect(await make().of('notes.Rmd')).toEqual([record]);
  });

  it('goes once a device takes it, under its id; fails, saying why, where one refuses', async () => {
    const { waiting, told } = setup((r) => (r.id === 'm1-aaaaaa' ? { record: { id: r.id, device: 'Mac mini' } as RunRecord } : { why: 'Mac mini: You may not read that document.' }));
    await waiting.add(run('m1-aaaaaa'), BO, 'r', 'Mac mini');
    await waiting.add(run('m2-bbbbbb'), BO, 'r', 'Mac mini');
    await waiting.tryAll();
    expect(await waiting.of('notes.Rmd')).toEqual([]);
    expect(told.at(-1)).toMatchObject({ id: 'm2-bbbbbb', state: 'failed', waiting: false, outputs: [{ type: 'error', text: 'Mac mini: You may not read that document.' }] });
  });

  it('is dropped once its day is up, saying so, or when the document’s runs are stopped', async () => {
    const { waiting, told, sent, later } = setup();
    await waiting.add(run('m1-aaaaaa'), BO, 'r', 'Mac mini');
    await waiting.add(run('m2-bbbbbb', 'other.Rmd'), BO, 'r', 'Mac mini');
    await waiting.drop('other.Rmd');
    expect(told.at(-1)).toMatchObject({ id: 'm2-bbbbbb', state: 'cancelled' });
    later(WAIT_MS + 1);
    await waiting.tryAll();
    expect(sent).toEqual([]);
    expect(told.at(-1)).toMatchObject({ id: 'm1-aaaaaa', state: 'failed', outputs: [{ type: 'error', text: expect.stringMatching(/^Waited a day for Mac mini/) }] });
    expect(await waiting.of('notes.Rmd')).toEqual([]);
  });
});
