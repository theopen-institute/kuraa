import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COMMON_CLASSES, COMMON_STYLES } from '../src/index.js';

/** Each rule's selectors in a stylesheet, its comments and at-rules' own lines left out. */
function selectors(css: string): string[] {
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return [...bare.matchAll(/([^{};]+)\{/g)]
    .map((m) => m[1]!.trim())
    .filter((s) => !s.startsWith('@'))
    .flatMap((s) => s.split(','))
    .map((s) => s.trim());
}
const classesOf = (selector: string) => [...selector.matchAll(/\.([a-zA-Z_][-\w]*)/g)].map((m) => m[1]!);

describe('the page’s common classes (0426 H1)', () => {
  it('are a closed list, each styled by COMMON_STYLES, which styles no class beyond it', () => {
    const styled = new Set(selectors(COMMON_STYLES).flatMap(classesOf));
    expect([...styled].sort()).toEqual([...COMMON_CLASSES].sort());
    expect(new Set(COMMON_CLASSES).size).toBe(COMMON_CLASSES.length);
    expect(Object.isFrozen(COMMON_CLASSES)).toBe(true);
  });

  it('are styled by feature-ui alone: the client’s stylesheet adds to them only within its own classes', () => {
    const css = readFileSync(join(import.meta.dirname, '../../../core/client/src/style.css'), 'utf8');
    const common = new Set(COMMON_CLASSES);
    const alone = selectors(css).filter((s) => {
      const classes = classesOf(s);
      return classes.length > 0 && classes.every((c) => common.has(c));
    });
    expect(alone).toEqual([]);
  });
});
