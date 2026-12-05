// A phone's signed-out people's workspaces out of the Files app's sight (0402): moved out of Documents, and back.
import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { moveWorkspaces } from '../src/away.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('workspaces out of sight', () => {
  it('moves each under Documents away and back, the list following, one whose place is taken put beside it', () => {
    const base = mkdtempSync(join(tmpdir(), 'kuraa-away-'));
    dirs.push(base);
    const docs = join(base, 'Documents');
    const away = join(base, 'Library', 'Kuraa', 'away', 'first');
    const registry = join(base, 'host-workspaces.json');
    const notes = join(docs, 'Notes');
    const nested = join(docs, 'Grace', 'Thesis');
    const elsewhere = join(base, 'elsewhere', 'Other');
    for (const d of [notes, nested, elsewhere]) mkdirSync(d, { recursive: true });
    writeFileSync(join(notes, 'a.md'), 'A');
    writeFileSync(registry, JSON.stringify([{ id: 'n', dir: notes }, { id: 't', dir: nested }, { id: 'o', dir: elsewhere }, { id: 'gone', dir: join(docs, 'Gone') }]));
    const said: string[] = [];
    const list = () => (JSON.parse(readFileSync(registry, 'utf8')) as { id: string; dir: string }[]).map((e) => e.dir);

    expect(moveWorkspaces(registry, docs, away, (m) => said.push(m))).toBe(2);
    expect(list()).toEqual([join(away, 'Notes'), join(away, 'Grace', 'Thesis'), elsewhere, join(docs, 'Gone')]);
    expect(readFileSync(join(away, 'Notes', 'a.md'), 'utf8')).toBe('A');
    expect(existsSync(notes)).toBe(false);

    // Someone else made a Notes meanwhile: this one comes back beside it.
    mkdirSync(notes);
    expect(moveWorkspaces(registry, away, docs, (m) => said.push(m))).toBe(2);
    expect(list()).toEqual([join(docs, 'Notes 2'), nested, elsewhere, join(docs, 'Gone')]);
    expect(said).toEqual([]);
    // No list: nothing to move.
    expect(moveWorkspaces(join(base, 'none.json'), docs, away, () => undefined)).toBe(0);
  });
});
