// Your own themes kept with your settings where the hub keeps them (0471, step 5): those this browser kept sent once to
// your settings' store, under an id of their own where it has another by theirs; the browser's copy made the store's
// as it changes; the theme chosen followed as it is now there; one made or removed here kept there.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NamedTheme, Theme, ThemeDraft } from '@kuraa-writer/theme-kit';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  key: (n: number) => [...store.keys()][n] ?? null,
  get length() {
    return store.size;
  },
});
// The page's root, as a theme is shown on it: its properties and data; and an element made, as Vue makes one as it loads.
vi.stubGlobal('document', { documentElement: { style: { setProperty: () => undefined, removeProperty: () => undefined }, dataset: {} }, createElement: () => ({}) });

const { chooseTheme, chosenTheme, onThemeChosen, ownDraft, ownThemes, refreshOwnThemes, removeOwnTheme, saveOwnTheme, takeChosenTheme, useThemeKeeper } = await import('../src/theme.js');

/** Your settings' store, as the hub keeps your themes. */
function fakeKeeper(start: NamedTheme[] = []) {
  let themes: (NamedTheme & { draft?: ThemeDraft })[] = [...start];
  const saved: { id: string; theme: Theme; fonts: number | null; draft: ThemeDraft | null }[] = [];
  return {
    saved,
    set: (t: NamedTheme[]) => void (themes = t),
    keeper: {
      list: async () => themes,
      save: async (id: string, theme: Theme, fonts: ArrayBuffer[] | null, draft: ThemeDraft | null = null) => {
        saved.push({ id, theme, fonts: fonts ? fonts.length : null, draft });
        const t = { id, theme, ...(draft ? { draft } : {}) };
        themes = themes.some((x) => x.id === id) ? themes.map((x) => (x.id === id ? t : x)) : [...themes, t];
        return themes;
      },
      remove: async (id: string) => (themes = themes.filter((t) => t.id !== id)),
      font: async () => new ArrayBuffer(4),
    },
  };
}

describe('your own themes with your settings (0471, step 5)', () => {
  beforeEach(async () => {
    store.clear();
    await useThemeKeeper(null);
  });

  it('sends those this browser kept to the store once, under an id of their own where it has another by theirs', async () => {
    const night = { label: 'Night', dark: { bg: '#101010' } };
    store.set('kuraa:themes', JSON.stringify([{ id: 'own-1', theme: night }, { id: 'own-2', theme: { label: 'Day', dark: { bg: '#101010' } } }]));
    store.set('kuraa:theme', JSON.stringify({ from: 'own', id: 'own-1', theme: night }));
    const f = fakeKeeper([{ id: 'own-1', theme: { label: 'Elsewhere', dark: { bg: '#101010' } } }, { id: 'own-2', theme: { label: 'Day', dark: { bg: '#101010' } } }]);
    await useThemeKeeper(f.keeper);
    // own-1 is another theme there: sent as one of its own, and still the one chosen; own-2 is there as it is.
    expect(f.saved).toHaveLength(1);
    expect(f.saved[0]!.id).toMatch(/^own-[a-z0-9]+$/);
    expect(f.saved[0]!.id).not.toBe('own-1');
    expect(ownThemes().map((t) => t.theme.label)).toEqual(['Elsewhere', 'Day', 'Night']);
    expect(chosenTheme()).toEqual({ from: 'own', id: f.saved[0]!.id, theme: night });
    // Once: a page opened again sends nothing.
    await useThemeKeeper(f.keeper);
    expect(f.saved).toHaveLength(1);
  });

  it('takes the store’s themes as they change, the one chosen shown as it is there, the app’s own where it is gone', async () => {
    const f = fakeKeeper([{ id: 'own-a', theme: { label: 'A', dark: { bg: '#101010' } } }]);
    await useThemeKeeper(f.keeper);
    takeChosenTheme({ from: 'own', id: 'own-a', theme: { label: 'A', dark: { bg: '#101010' } } });
    f.set([{ id: 'own-a', theme: { label: 'A, changed', dark: { bg: '#101010' } } }]);
    await refreshOwnThemes();
    expect(chosenTheme()?.theme.label).toBe('A, changed');
    f.set([]);
    await refreshOwnThemes();
    expect(chosenTheme()).toBeNull();
    expect(ownThemes()).toEqual([]);
  });

  it('keeps a theme made or removed here in the store, and tells your settings of a theme chosen here alone', async () => {
    const f = fakeKeeper();
    await useThemeKeeper(f.keeper);
    const told: unknown[] = [];
    const stop = onThemeChosen((c) => told.push(c));
    const made = await saveOwnTheme({ label: 'Made', dark: { bg: '#101010' } }, null);
    expect('id' in made && made.id).toMatch(/^own-/);
    expect(f.saved.at(-1)).toMatchObject({ theme: { label: 'Made', dark: { bg: '#101010' } }, fonts: 0 });
    expect(told).toHaveLength(1);
    // Edited without its fonts given: the store keeps those it has.
    await saveOwnTheme({ label: 'Made 2', dark: { bg: '#101010' } }, (made as NamedTheme).id, [], true);
    expect(f.saved.at(-1)).toMatchObject({ id: (made as NamedTheme).id, fonts: null });
    // A choice from another computer is taken, not told back.
    takeChosenTheme({ from: 'app' });
    expect(chosenTheme()).toBeNull();
    expect(told).toHaveLength(2);
    chooseTheme(null);
    expect(told).toHaveLength(3);
    removeOwnTheme((made as NamedTheme).id);
    await vi.waitFor(async () => expect(await f.keeper.list()).toEqual([]));
    stop();
  });

  it('keeps the theme editor’s colours that cannot be read as a draft, the theme in use without them; a file’s, refused (0559)', async () => {
    const f = fakeKeeper();
    await useThemeKeeper(f.keeper);
    const made = (await saveOwnTheme({ label: 'Night', dark: { bg: '#101010', muted: '#a0a0a0' } }, null, [], false, true)) as NamedTheme & { held?: string };
    expect(made.held).toBeUndefined();
    const unreadable = { label: 'Night', dark: { bg: '#101010', muted: '#202020' }, sizes: { 'doc-text': 20 } };
    const r = await saveOwnTheme(unreadable, made.id, [], true, true);
    expect('held' in r && r.held).toMatch(/its dark "muted" \(#202020\) is too close to "bg"/);
    expect(f.saved.at(-1)).toMatchObject({ id: made.id, theme: { dark: { bg: '#101010', muted: '#a0a0a0' }, sizes: { 'doc-text': 20 } }, draft: { dark: { muted: '#202020' } } });
    expect(chosenTheme()?.theme).toEqual({ label: 'Night', dark: { bg: '#101010', muted: '#a0a0a0' }, sizes: { 'doc-text': 20 } });
    expect(ownDraft(made.id)).toEqual({ dark: { bg: '#101010', muted: '#202020' } });
    // Made readable: in use, the draft gone.
    await saveOwnTheme({ ...unreadable, dark: { bg: '#101010', muted: '#b0b0b0' } }, made.id, [], true, true);
    expect(f.saved.at(-1)!.draft).toBeNull();
    expect(ownDraft(made.id)).toBeNull();
    expect(chosenTheme()?.theme.dark?.muted).toBe('#b0b0b0');
    // Not from the editor (a file): refused, as before.
    expect(await saveOwnTheme(unreadable, null)).toMatchObject({ problem: expect.stringMatching(/too close/) });
  });
});
