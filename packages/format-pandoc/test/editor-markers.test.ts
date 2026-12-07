// A list item's number bold or italic where all its first line's words are, and only then.
import { describe, expect, it } from 'vitest';
import type { Node } from 'prosemirror-model';
import { pandocMarkdown as md } from '../src/index.js';
import { itemLook } from '../src/editor/markers.js';

function items(src: string): Node[] {
  const found: Node[] = [];
  md.parse(src).doc.descendants((node) => {
    if (node.type.name === 'list_item') found.push(node);
  });
  return found;
}

const looks = (src: string) => items(src).map(itemLook);

describe('a list item number’s look', () => {
  it('is bold where all the words are bold', () => {
    expect(looks('1. Like this\n2. **And this**\n')).toEqual([{ strong: false, em: false }, { strong: true, em: false }]);
  });

  it('is italic, or both, as the words are', () => {
    expect(looks('1. *And this*\n2. ***And this***\n3. **_And_ _this_**\n')).toEqual([
      { strong: false, em: true },
      { strong: true, em: true },
      { strong: true, em: true },
    ]);
  });

  it('takes no look from part of the words', () => {
    expect(looks('1. And **this**\n2. *And* this\n')).toEqual([{ strong: false, em: false }, { strong: false, em: false }]);
  });

  it('counts unmarked spaces between marked words as none', () => {
    expect(looks('- **And** **this**\n')).toEqual([{ strong: true, em: false }]);
  });

  it('follows the first line alone, and an empty item has none', () => {
    expect(looks('1.  **And this**\n\n    Then more.\n2.  Plain\n\n    **Bold later**\n')).toEqual([
      { strong: true, em: false },
      { strong: false, em: false },
    ]);
    expect(looks('1. \n')).toEqual([{ strong: false, em: false }]);
  });

  it('takes the look of a nested item’s own words, not its parent’s', () => {
    expect(looks('1. **Bold**\n    1. plain\n')).toEqual([{ strong: true, em: false }, { strong: false, em: false }]);
  });
});
