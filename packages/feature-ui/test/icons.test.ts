import { describe, expect, it } from 'vitest';
import { iconNamed, kebab, loadIcons } from '../src/icons.js';

describe('the app’s icons (0413)', () => {
  it('names Lucide’s exports as its icons are named', () => {
    expect(kebab('BookOpen')).toBe('book-open');
    expect(kebab('Clock12')).toBe('clock-12');
    expect(kebab('ALargeSmall')).toBe('a-large-small');
    expect(kebab('Grid2x2')).toBe('grid-2x2');
  });

  it('finds an icon by its name, with or without dashes, and each once in the list', async () => {
    const set = await loadIcons();
    expect(iconNamed('book-open')).toBe(set.byKey.get('bookopen'));
    expect(iconNamed('bookopen')).not.toBeNull();
    expect(iconNamed('no-such-icon-here')).toBeNull();
    expect(new Set(set.list.map((i) => i.node)).size).toBe(set.list.length);
    expect(set.list.length).toBeGreaterThan(1000);
  });
});
