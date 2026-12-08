// A workspace's folder put away (0544): to the system's Trash where the app gives one, else kept by the hub for thirty
// days, then deleted.
import { afterAll, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { KEPT_DAYS, putAway, sweepKept } from '../src/putAway.js';

const dirs: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
const temp = () => {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-put-away-'));
  dirs.push(d);
  return d;
};
const workspace = (root: string, name = 'Thesis') => {
  const dir = join(root, name);
  mkdirSync(join(dir, 'chapters'), { recursive: true });
  writeFileSync(join(dir, 'chapters', 'one.md'), '# One\n');
  return dir;
};
const log = () => undefined;

describe('a folder put away (0544)', () => {
  it('goes to the Trash where the app gives one', async () => {
    const root = temp();
    const dir = workspace(root);
    const given: string[] = [];
    const went = await putAway(dir, { trash: { put: async (p) => void given.push(p) }, kept: join(root, 'Deleted workspaces'), log });
    expect(went).toEqual({ trash: true });
    expect(given).toEqual([dir]);
    expect(existsSync(join(root, 'Deleted workspaces'))).toBe(false);
  });

  it('is kept by the hub, named by the day, where there is no Trash or it refuses; two of one name kept apart', async () => {
    const root = temp();
    const kept = join(root, 'Deleted workspaces');
    const now = new Date('2026-12-08T12:00:00Z');
    const said: string[] = [];
    const first = await putAway(workspace(root), { trash: { put: async () => Promise.reject(new Error('no trash here')) }, kept, now, log: (m) => said.push(m) });
    expect(first).toEqual({ kept: join(kept, 'Thesis (deleted 2026-12-08)') });
    expect(said.join()).toContain('no trash here');
    expect(readFileSync(join(kept, 'Thesis (deleted 2026-12-08)', 'chapters', 'one.md'), 'utf8')).toBe('# One\n');
    const second = await putAway(workspace(root), { kept, now, log });
    expect(second).toEqual({ kept: join(kept, 'Thesis (deleted 2026-12-08) 2') });
    expect(existsSync(join(root, 'Thesis'))).toBe(false);
    // Not there: nothing to put away.
    expect(await putAway(join(root, 'Thesis'), { kept, log })).toEqual({ gone: true });
  });

  it('kept thirty days, then deleted; anything else in the folder left alone', async () => {
    const root = temp();
    const kept = join(root, 'Deleted workspaces');
    await putAway(workspace(root, 'Old'), { kept, now: new Date('2026-11-01T09:00:00Z'), log });
    await putAway(workspace(root, 'New'), { kept, now: new Date('2026-12-01T09:00:00Z'), log });
    mkdirSync(join(kept, 'something of mine'));
    await sweepKept(kept, { now: new Date(Date.parse('2026-11-01T00:00:00Z') + KEPT_DAYS * 24 * 60 * 60 * 1000 + 1), log });
    expect(readdirSync(kept).sort()).toEqual(['New (deleted 2026-12-01)', 'something of mine']);
  });
});
