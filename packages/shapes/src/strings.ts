// Shapes' words (0586).
const list = (names: readonly string[]) => (names.length <= 1 ? (names[0] ?? 'document') : `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`);
const a = (name: string) => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;

export const S = {
  line: 'What this kind of document holds',
  empty: 'Empty',
  wanted: 'Needed',
  notFound: 'This document is not found',
  choose: (names: readonly string[]) => `Choose ${names.length ? list(names.map(a)) : 'a document'}…`,
  chooseMore: '＋',
  chooseLink: 'Choose…',
  unlink: (words: string) => `Take ${words} away`,
  noneToLink: (names: readonly string[]) => `There is no ${names.length ? list(names) : 'document'} to link to yet`,
  findings: (n: number) => `${n} to put right`,
  addSection: (heading: string) => `Add ${heading}`,
  putBack: 'Put it back',
  // In the text (0586 §7).
  keepsPart: (part: string, kind: string) => `${part} belongs to every ${kind}`,
  keepsWords: (kind: string) => `These words belong to every ${kind}`,
  keepsAnswer: (part: string, kind: string) => `${part} must be answered in every ${kind}`,
  keepsOut: (kind: string) => `${a(kind).replace(/^a/, 'A')} takes nothing more here`,
  belongsHere: (heading: string) => `${heading} belongs here`,
  fixed: 'These words are the shape’s',
};
