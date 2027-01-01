// What reading a text gave, kept by the text (0983): for a reading that depends on its text alone and is asked for
// again and again with the same one (a header's YAML, read by everything that looks at every document as a host
// starts). The most kept at once is bounded, the oldest let go of first; what is kept is handed out as it is, so a
// reading whose result could be changed by who gets it hands out copies.

/** How many texts' readings are kept: a workspace's documents, and room to spare; a header is short. */
const MOST = 4000;

/** `read`, its result kept for each of the last `most` texts it was given; `take`: one made before, kept as if read now. */
export function remembered<T>(read: (text: string) => T, most = MOST): { (text: string): T; take(text: string, made: T): void } {
  const kept = new Map<string, T>();
  const take = (text: string, made: T) => {
    kept.set(text, made);
    if (kept.size > most) kept.delete(kept.keys().next().value as string);
  };
  const ask = (text: string): T => {
    if (kept.has(text)) return kept.get(text) as T;
    const made = read(text);
    take(text, made);
    return made;
  };
  return Object.assign(ask, { take });
}
