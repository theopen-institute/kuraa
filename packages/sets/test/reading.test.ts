import { describe, expect, it } from 'vitest';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { IMAGE_SIGN, readerStart, shorten } from '../src/reading.js';

const start = (text: string, chars = 400) => readerStart(pandocMarkdown, text, chars);

describe('a document’s start, as a reader reads it', () => {
  it('has none of the marks Markdown is written with', () => {
    const text = [
      '---',
      'title: A day',
      'status: draft',
      '---',
      '',
      '# The *morning*',
      '',
      'It was **bold\nand** _brave_, a line\\',
      'broken, with \\*stars\\* and ~~struck~~ words.',
      '',
      '* * *',
      '',
      '- one',
      '    - two, nested',
      '        * three',
      '',
      '> a quote with `code`',
      '',
      '::: aside',
      'In a div.',
      ':::',
      '',
      '| a | b |',
      '|---|---|',
      '| c | d |',
      '',
      '```js',
      'let x = 1;',
      '```',
      '',
      'A [link](https://example.com) and a note.[^1]',
      '',
      '[^1]: The note.',
    ].join('\n');
    expect(start(text)).toBe(
      'The morning It was bold and brave, a line broken, with *stars* and struck words. one two, nested three a quote with code In a div. a b c d A link and a note.',
    );
  });

  it('reads an image by its description, or by a sign where it has none', () => {
    expect(start('---\ntitle: T\n---\n\n![](shot.png)\n')).toBe(IMAGE_SIGN);
    expect(start('See ![a red door](door.jpg) here.\n\n![](b.png)')).toBe(`See a red door here. ${IMAGE_SIGN}`);
  });

  it('is cut at a word, with an ellipsis', () => {
    expect(start('One *two* three four', 12)).toBe('One two…');
    expect(shorten('  a\n b  ', 10)).toBe('a b');
  });

  it('is read from the start of a long document only', () => {
    const long = `---\ntitle: T\n---\n\nFirst **words**.\n\n${'More words here. '.repeat(2000)}`;
    expect(start(long, 20)).toBe('First words. More…');
  });
});
