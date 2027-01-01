import { describe, expect, it } from 'vitest';
import { routeError } from '@kuraa-writer/feature-kit';
import { EVERY_LIBRARY, libraryKey, libraryOptions, outsideLibrary } from '../src/libraries.js';

const labels = { every: 'Every library of yours', unreached: (name: string) => `${name} (not reached)` };
const zotero = {
  id: 'zotero',
  label: 'Zotero',
  libraries: [
    { id: 'groups/3', name: 'seminar readings' },
    { id: 'users/1', name: 'My Library' },
    { id: 'groups/2', name: 'Aging Project' },
    { id: 'groups/4', name: 'Zebra group' },
  ],
};

describe('a project’s library offered (0600)', () => {
  it('every library first, then My Library, then the rest by name, whatever their case', () => {
    expect(libraryOptions([zotero], null, labels).map((o) => o.label)).toEqual(['Every library of yours', 'My Library', 'Aging Project', 'seminar readings', 'Zebra group']);
    const every = libraryOptions([zotero], null, labels)[0];
    expect(every).toMatchObject({ key: EVERY_LIBRARY, library: null });
  });

  it('with several sources, each named with its source; each one’s own library at the top', () => {
    const other = { id: 'refs', label: 'Refs', libraries: [{ id: 'lib/9', name: 'Alpha' }, { id: 'users/7', name: 'My Library' }] };
    expect(libraryOptions([zotero, other], null, labels).map((o) => o.label).slice(1, 4)).toEqual(['My Library (Refs)', 'My Library (Zotero)', 'Aging Project (Zotero)']);
  });

  it('the project’s library kept where this writer’s key does not reach it, said so, after every library', () => {
    const now = { source: 'zotero', id: 'groups/99', name: 'Lost group' };
    const options = libraryOptions([zotero], now, labels);
    expect(options[1]).toEqual({ key: libraryKey(now), label: 'Lost group (not reached)', library: now, unreached: true });
    expect(libraryOptions([zotero], { source: 'zotero', id: 'groups/2', name: 'Aging Project' }, labels).some((o) => o.unreached)).toBe(false);
  });
});

describe('a source typed by hand (1152)', () => {
  const at = 'https://www.zotero.org/groups/2/items/ABCD';
  const refs = (item: () => Promise<{ source: { id: string }; library: { id: string } }>) => ({ sources: async () => [zotero], item });
  const project = { source: 'zotero', id: 'groups/2' };

  it('is outside the project’s library where it is an item of another, or no item at all', async () => {
    expect(await outsideLibrary(refs(async () => ({ source: { id: 'zotero' }, library: { id: 'groups/2' } })), project, at)).toBe(false);
    expect(await outsideLibrary(refs(async () => ({ source: { id: 'zotero' }, library: { id: 'groups/3' } })), project, at)).toBe(true);
    expect(await outsideLibrary(refs(async () => { throw routeError('not-found', 'None has it.'); }), project, at)).toBe(true);
    expect(await outsideLibrary(refs(async () => { throw new Error('asked of no one'); }), project, 'Haraway 1988')).toBe(true);
  });

  it('is not said where the library is not reached, or could not be asked', async () => {
    expect(await outsideLibrary(refs(async () => { throw routeError('not-found', 'None has it.'); }), { source: 'zotero', id: 'groups/99' }, at)).toBe(false);
    await expect(outsideLibrary(refs(async () => { throw new Error('offline'); }), project, at)).rejects.toThrow('offline');
  });
});
