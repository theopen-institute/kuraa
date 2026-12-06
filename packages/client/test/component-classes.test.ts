// The client styles no component's classes (0426 §3): every class a component draws starts with its id and `-`, and is
// styled by its own `styles` alone, so the client's style.css names no class with a component's prefix. Components'
// ids are read from their manifests (each package's `kuraa`), so a new one is kept apart from its first commit.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import selectorParser from 'postcss-selector-parser';

const PACKAGES = join(import.meta.dirname, '../..');

/**
 * What the client still styles of components not yet sealed (`"unsealed": "0426"` in their package.json), each with its
 * component: each goes from here, and from style.css into the component's own styles.css, as that component is sealed.
 */
const STILL_THE_CLIENTS: readonly { component: string; classes: readonly string[] }[] = [
  { component: 'code', classes: ['code-drawing', 'code-node', 'code-node-attr', 'code-node-header', 'code-node-tools'] },
  { component: 'composition', classes: ['composition-current', 'composition-fading', 'composition-typewriter'] },
  { component: 'files', classes: ['files-list', 'files-list-folder'] },
  { component: 'inspector', classes: ['inspector-open', 'inspector-panel'] },
  { component: 'read-aloud', classes: ['read-aloud-sentence', 'read-aloud-word'] },
];

const packages = readdirSync(PACKAGES).flatMap((dir) => {
  try {
    const p = JSON.parse(readFileSync(join(PACKAGES, dir, 'package.json'), 'utf8')) as { kuraa?: { id?: string }; unsealed?: string };
    return p.kuraa?.id ? [{ id: p.kuraa.id, unsealed: 'unsealed' in p }] : [];
  } catch {
    return [];
  }
});

/** Each class style.css names (in any selector, a pseudo-class's argument too), with the component whose prefix it has. */
function prefixed(): Map<string, string> {
  const out = new Map<string, string>();
  postcss.parse(readFileSync(join(import.meta.dirname, '../src/style.css'), 'utf8')).walkRules((rule) => {
    for (let at = rule.parent as postcss.Node | undefined; at; at = at.parent as postcss.Node | undefined) if (at.type === 'atrule' && /keyframes$/i.test((at as postcss.AtRule).name)) return;
    selectorParser((root) => root.walkClasses((c) => {
      const owner = packages.find((p) => c.value.startsWith(`${p.id.replace(/\./g, '-')}-`));
      if (owner) out.set(c.value, owner.id);
    })).processSync(rule.selector);
  });
  return out;
}

describe('the client’s stylesheet and components’ classes (0426 §3)', () => {
  it('styles no class with a component’s prefix, but those still the client’s while their component is unsealed', () => {
    const allowed = new Map(STILL_THE_CLIENTS.flatMap((e) => e.classes.map((c) => [c, e.component] as const)));
    const found = prefixed();
    expect([...found].filter(([c]) => !allowed.has(c)).map(([c, id]) => `.${c} (${id})`)).toEqual([]);
    // Each exception is its component's, and still in style.css: one gone from it goes from the list too.
    expect([...allowed].filter(([c, id]) => found.get(c) !== id).map(([c]) => c)).toEqual([]);
  });

  it('keeps exceptions only for components not yet sealed', () => {
    const sealed = new Set(packages.filter((p) => !p.unsealed).map((p) => p.id));
    expect(STILL_THE_CLIENTS.filter((e) => sealed.has(e.component)).map((e) => e.component)).toEqual([]);
  });
});
