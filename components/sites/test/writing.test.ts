// What a site's document becomes here (0873): its images found and shown from beside it, file names made safe, its
// header written as JSON values YAML reads, and read back.
import { describe, expect, it } from 'vitest';
import { documentText, fileName, fileNameOf, headerValue, imagesIn, rawHtml, withImagesHere } from '../src/writing.js';

describe('a site’s document written here (0873)', () => {
  const html = '<figure><img src="https://s.org/content/images/a.jpg" srcset="https://s.org/content/images/size/w600/a.jpg 600w" sizes="(min-width: 720px) 720px"></figure>'
    + '<p><img alt="b" src=\'https://s.org/content/images/b.png?x=1&amp;y=2\'><img src="data:image/png;base64,AAAA"><img src="https://s.org/content/images/a.jpg"></p>';

  it('finds each image once, its address as written, and none inline', () => {
    expect(imagesIn(html)).toEqual(['https://s.org/content/images/a.jpg', 'https://s.org/content/images/b.png?x=1&y=2']);
  });

  it('shows those kept here from beside the document, the site’s other sizes of them taken off', () => {
    const here = new Map([['https://s.org/content/images/a.jpg', 'post.md.files/a.jpg']]);
    const out = withImagesHere(html, here);
    expect(out).toContain('<img src="post.md.files/a.jpg">');
    expect(out).not.toContain('srcset');
    // One not kept is left as the site shows it.
    expect(out).toContain('https://s.org/content/images/b.png');
    expect(withImagesHere(html, new Map())).toBe(html);
  });

  it('names files as every computer can hold them, each once', () => {
    expect(fileName('../.hidden: post?')).toBe('hidden- post-');
    expect(fileName('')).toBe('untitled');
    const taken = new Set(['a.jpg', 'a-2.jpg']);
    expect(fileNameOf('https://s.org/content/images/2024/a.jpg', taken)).toBe('a-3.jpg');
    expect(fileNameOf('https://s.org/content/images/my%20photo.jpg', new Set())).toBe('my-photo.jpg');
    expect(fileNameOf('https://s.org/', new Set())).toBe('untitled');
    // An address that does not say what it is ends as the image does; one that says it is left so.
    expect(fileNameOf('https://images.unsplash.com/photo-1623705267758?fm=jpg&w=2000', new Set(), 'jpg')).toBe('photo-1623705267758.jpg');
    expect(fileNameOf('https://s.org/content/images/a.png', new Set(), 'png')).toBe('a.png');
  });

  it('writes a header people and YAML read, leaving out what is empty, and reads its fields back', () => {
    const text = documentText('A “title”: with colons', { status: 'Published', keywords: ['a', 'b'], synopsis: '', author: [], 'kuraa-ghost-document': 'p1', title: 'not twice' }, '\nBody.\n\n');
    expect(text).toBe('---\ntitle: "A “title”: with colons"\nstatus: "Published"\nkeywords: ["a","b"]\nkuraa-ghost-document: "p1"\n---\n\nBody.\n');
    expect(headerValue(text, 'kuraa-ghost-document')).toBe('p1');
    expect(headerValue(text, 'title')).toBe('A “title”: with colons');
    expect(headerValue(text, 'kuraa-ghost-site')).toBeNull();
    expect(headerValue('No header.', 'title')).toBeNull();
  });

  it('keeps HTML it cannot make Markdown as a raw block', () => {
    expect(rawHtml('<p>x</p>```')).toBe('```{=html}\n<p>x</p>`​``\n```\n');
  });
});
