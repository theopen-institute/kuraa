// A hub's list of workspaces on its disk (0099): saved one save after another, each as the list is when its turn
// comes, so that an older save never lands after a newer one. A save is held once its list is written down, before it
// takes the list's place (files.ts's writeAtomic, stood in for here: it renames inside files.ts, out of a mock's
// reach), as a slow disk would hold it.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startHub, type RunningHub } from '../src/index.js';

const held = vi.hoisted(() => ({ next: null as null | { reached: () => void; release: Promise<void> } }));
vi.mock('../src/files.js', async (importOriginal) => {
  const files = await importOriginal<typeof import('../src/files.js')>();
  return {
    ...files,
    writeAtomic: async (to: string, text: string | Buffer, o?: { executable?: boolean; mode?: number }) => {
      const hold = held.next;
      if (hold && to.endsWith('.kuraa-workspaces.json')) {
        held.next = null;
        hold.reached();
        await hold.release;
      }
      return files.writeAtomic(to, text, o);
    },
  };
});

const running: RunningHub[] = [];
const dirs: string[] = [];
afterEach(async () => {
  for (const h of running.splice(0)) await h.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

type Entry = { id: string; name: string; dir: string; added: string };
const entry = (id: string): Entry => ({ id, name: id, dir: join(tmpdir(), id), added: new Date(0).toISOString() });

describe('a hub’s list of workspaces', () => {
  it('is saved one save after another: one asked for outside the list’s turn never lands last with what is older', async () => {
    const root = mkdtempSync(join(tmpdir(), 'kuraa-hub-list-'));
    dirs.push(root);
    const h = await startHub({ root });
    running.push(h);
    const hub = h.hub as unknown as { entries: Entry[]; save(): Promise<void> };
    let reached!: () => void;
    let release!: () => void;
    const atRename = new Promise<void>((r) => (reached = r));
    held.next = { reached, release: new Promise<void>((r) => (release = r)) };
    // A workspace renamed (named(), outside the list's turn): its save written, slow to take the list's place.
    hub.entries = [entry('thesis')];
    const first = hub.save();
    await atRename;
    // Meanwhile one added, and saved.
    hub.entries = [...hub.entries, entry('diary')];
    const second = hub.save();
    setTimeout(release, 300);
    await Promise.all([first, second]);
    const saved = JSON.parse(readFileSync(join(root, '.kuraa-workspaces.json'), 'utf8')) as Entry[];
    expect(saved.map((e) => e.id)).toEqual(['thesis', 'diary']);
  });
});
