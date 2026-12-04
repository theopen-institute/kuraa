// Settings › Acknowledgments (0267): the core's projects, and beside them each component's, in its own words.
import { describe, expect, it } from 'vitest';
import { acknowledgmentGroups } from '../src/acknowledgments.js';

describe('acknowledgments', () => {
  it('the core’s in their groups; a component’s in the place kept for it or else last, once, and not where the core names it', () => {
    const groups = acknowledgmentGroups([
      { name: 'Pandoc', licence: 'GPL-2.0-or-later', url: 'https://pandoc.org', about: 'Converting.', group: 'documents' },
      { name: 'Pandoc', licence: 'GPL-2.0-or-later', url: 'https://pandoc.org', about: 'Again.', group: 'documents' },
      { name: 'Vue', licence: 'MIT', url: 'https://vuejs.org', about: 'Mine too.', group: 'documents' },
      { name: 'Unheard', licence: 'MIT', url: 'https://example.org', about: 'Somewhere.', group: 'documents' },
      { name: 'R', licence: 'GPL-2.0 or GPL-3.0', url: 'https://www.r-project.org', about: 'Running R.', group: 'programs' },
    ]);
    const documents = groups.find((g) => g.group === 'documents')!.items;
    expect(documents.filter((a) => a.name === 'Pandoc')).toEqual([{ key: 'component-pandoc', name: 'Pandoc', licence: 'GPL-2.0-or-later', url: 'https://pandoc.org', about: 'Converting.' }]);
    // Pandoc in its place, first; one the core knows nothing of after the rest.
    expect(documents.map((a) => a.name)).toEqual(['Pandoc', 'micromark and mdast', 'franc', 'Unheard']);
    expect(groups.find((g) => g.group === 'programs')!.items.map((a) => a.name)).toEqual(['R', 'Git']);
    // Without components: the core's alone, each in the words strings.ts gives it.
    expect(acknowledgmentGroups([]).flatMap((g) => g.items).every((a) => a.about.length > 0)).toBe(true);
  });
});
