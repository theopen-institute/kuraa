// Your own themes as your settings' store keeps them (0471, step 5): each read with the colours it waits on (0559), a
// draft beside it as draft.json, one that is not a draft passed over.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { readThemes } from '../src/your-themes.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function store(themes: Record<string, { theme: unknown; draft?: string }>): string {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-your-themes-'));
  dirs.push(dir);
  for (const [id, t] of Object.entries(themes)) {
    mkdirSync(join(dir, 'themes', id), { recursive: true });
    writeFileSync(join(dir, 'themes', id, 'theme.json'), JSON.stringify(t.theme));
    if (t.draft !== undefined) writeFileSync(join(dir, 'themes', id, 'draft.json'), t.draft);
  }
  return dir;
}

describe('your themes in the store', () => {
  it('are read with their drafts (0559), one that is not a draft passed over', async () => {
    const night = { label: 'Night', dark: { bg: '#101010', muted: '#a0a0a0' } };
    const dir = store({
      'own-a': { theme: night, draft: JSON.stringify({ dark: { bg: '#101010', muted: '#202020' } }) },
      'own-b': { theme: { label: 'Day', light: { bg: '#fafafa' } }, draft: JSON.stringify({ dark: { muted: 'grey' } }) },
      'own-c': { theme: { label: 'Plain', light: { bg: '#fafafa' } } },
    });
    expect(await readThemes(dir)).toEqual([
      { id: 'own-a', theme: night, draft: { dark: { bg: '#101010', muted: '#202020' } } },
      { id: 'own-b', theme: { label: 'Day', light: { bg: '#fafafa' } } },
      { id: 'own-c', theme: { label: 'Plain', light: { bg: '#fafafa' } } },
    ]);
  });
});
