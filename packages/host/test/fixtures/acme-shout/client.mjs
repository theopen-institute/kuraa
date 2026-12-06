// A block renderer from a package (0196, step 12): a ```shout block drawn as its text in capitals, in a box of the
// theme's accent; a block saying "fail" is one it cannot draw.
import { defineBlockRenderer } from '@kuraa-writer/format-kit';

const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export default defineBlockRenderer({
  id: 'acme.shout',
  label: 'Shout',
  version: '1.0.0',
  languages: ['shout'],
  async render(text, o) {
    if (text.trim() === 'fail') return { error: 'Nothing to shout.' };
    const lines = text.split('\n');
    const body = lines.map((l, i) => `<text x="10" y="${24 + i * 22}">${escape(l.toUpperCase())}</text>`).join('');
    const height = 16 + lines.length * 22;
    return {
      svg: `<svg xmlns="http://www.w3.org/2000/svg" id="${o.id}" width="300" height="${height}"><style>#${o.id} rect{fill:none;stroke:${o.tokens.accent ?? '#000'}} #${o.id} text{font:16px sans-serif;fill:${o.tokens.text ?? '#000'}}</style><rect x="1" y="1" width="298" height="${height - 2}"/>${body}</svg>`,
    };
  },
});
