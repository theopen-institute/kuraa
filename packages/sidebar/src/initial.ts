// The workspace's tile, the sidebar put away (0187): the first character of its name, as one sees it (a grapheme: an
// accented letter, an emoji, a syllable of a script written in clusters), in capitals where its script has them. The
// first letter or digit where the name has one, past a leading mark ("_drafts", "(old) thesis"); else its first
// character; with none, nothing.

const segmenter = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;

export function workspaceInitial(name: string): string {
  const chars = segmenter ? [...segmenter.segment(name.trim())].map((s) => s.segment) : [...name.trim()];
  const first = chars.find((c) => /[\p{L}\p{N}]/u.test(c)) ?? chars[0] ?? '';
  return first.toLocaleUpperCase();
}
