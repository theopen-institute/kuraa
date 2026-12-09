// Tags written in the text (0584): a paragraph of nothing but #tags (`#longing`, `#coping_strategy`, `#Rahar Presence
// #Gendered Obligation`), as notes kept elsewhere (Notion, Obsidian) code a page. Coding recognises them and offers to
// make them codes of the document as a whole; it never changes the text unasked. No DOM and no state: what a line's
// tags are, the code each names, and which code already is it.

/** A tag in a line: where its `#` begins and its last character ends, in the line's text, and the code it names. */
export interface Tag {
  from: number;
  to: number;
  label: string;
}

/** A `#` that begins a tag: at the line's start or after a space or comma, a letter or digit after it. */
const START = /(?<=^|[\s,])#(?=[\p{L}\p{N}])/gu;
/** What a tag's end leaves out: spaces, and the punctuation that closes a line (`#Helping each other out…..`, `#a, #b`). */
const TRAILING = /[\s,.;:…!?]+$/u;

/**
 * The tags of a line that is tags and nothing else, in order, or null for any other line. The first must be a letter
 * (`#1`, `#2b` begin a line of text, not a tag); a tag runs to the next `#` that begins one, so a tag may have spaces
 * in it (`#Beloved Locality & Home`), as several of a line, after commas, may (`#Social media, #ma pani famous`).
 */
export function tagsOfLine(text: string): Tag[] | null {
  const lead = text.length - text.trimStart().length;
  if (!/^#\p{L}/u.test(text.slice(lead))) return null;
  const starts = [...text.matchAll(START)].map((m) => m.index!);
  if (starts[0] !== lead) return null;
  const tags: Tag[] = [];
  for (const [i, from] of starts.entries()) {
    const raw = text.slice(from, starts[i + 1] ?? text.length).replace(TRAILING, '');
    const label = labelOf(raw.slice(1));
    if (label) tags.push({ from, to: from + raw.length, label });
  }
  return tags.length ? tags : null;
}

/** The code a tag names: its words, `_` read as the space a tag could not have, spaces made single. */
export function labelOf(tag: string): string {
  return tag.replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
}

/** What two names of one code share: case, and `_`, `-` or spaces between words, left aside. */
export function tagKey(label: string): string {
  return label.toLocaleLowerCase().replace(/[\s_-]+/g, ' ').trim();
}

/** The code among those given whose name is the tag's (`tagKey`), or undefined: the first, in the order given. */
export function codeForTag<C extends { label: string }>(codes: readonly C[], label: string): C | undefined {
  const key = tagKey(label);
  return codes.find((c) => tagKey(c.label) === key);
}

/** The codes several tags name, each once (`tagKey`), in the order first written, as first written. */
export function distinctLabels(tags: readonly Pick<Tag, 'label'>[]): string[] {
  const seen = new Map<string, string>();
  for (const t of tags) if (!seen.has(tagKey(t.label))) seen.set(tagKey(t.label), t.label);
  return [...seen.values()];
}
