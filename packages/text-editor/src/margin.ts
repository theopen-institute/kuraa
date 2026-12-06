// Where what components put in the editor's margin goes (0082, the editor's own).

/**
 * Where margin marks go, top to bottom: each at its line, or just below the one
 * before it where they would overlap (`gap` apart at least).
 */
export function marginLayout<T extends { top: number }>(items: T[], gap = 22): (T & { at: number })[] {
  const sorted = [...items].sort((a, b) => a.top - b.top);
  let last = -Infinity;
  return sorted.map((item) => {
    const at = Math.max(item.top, last + gap);
    last = at;
    return { ...item, at };
  });
}
