// The client styles and draws no component's classes (0426 §3): every class a component draws starts with its id and
// `-`, and is styled by its own `styles` alone, so the client's style.css names no class with a component's prefix, and
// the client's own templates draw none (a class the client draws is the core's: a component's styles would reach it).
// Components' ids are read from their manifests (each package's `kuraa`), so a new one is kept apart from its first
// commit.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import selectorParser from 'postcss-selector-parser';
import { parse } from 'vue/compiler-sfc';

const PACKAGES = join(import.meta.dirname, '../..');
const SRC = join(import.meta.dirname, '../src');

/** Classes still the client's while their component is not yet sealed (`"unsealed": "0426"` in its package.json). */
type Exceptions = readonly { component: string; classes: readonly string[] }[];

/**
 * What the client still styles of components not yet sealed, each with its component: each goes from here, and from
 * style.css into the component's own styles.css, as that component is sealed.
 */
const STILL_THE_CLIENTS: Exceptions = [
  { component: 'code', classes: ['code-drawing', 'code-node', 'code-node-attr', 'code-node-header', 'code-node-tools'] },
  // The editor's look stays here until it is sealed (0423 step 5): its pane, its scroll, the preview, embedded and compact.
  { component: 'editor', classes: ['editor-compact', 'editor-embedded', 'editor-mount', 'editor-mount-lines', 'editor-pane', 'editor-preview', 'editor-scroll'] },
  { component: 'read-aloud', classes: ['read-aloud-sentence', 'read-aloud-word'] },
];

/**
 * What the client's templates still draw of components not yet sealed: none since the files list's (FilesList.vue, the
 * core's dialog) became the core's `file-list…` as the file tree was sealed.
 */
const STILL_DRAWN_BY_THE_CLIENT: Exceptions = [];

const packages = readdirSync(PACKAGES).flatMap((dir) => {
  try {
    const p = JSON.parse(readFileSync(join(PACKAGES, dir, 'package.json'), 'utf8')) as { kuraa?: { id?: string }; unsealed?: string };
    return p.kuraa?.id ? [{ id: p.kuraa.id, unsealed: 'unsealed' in p }] : [];
  } catch {
    return [];
  }
});

/** The component whose prefix a class has, if any. */
const ownerOf = (name: string) => packages.find((p) => name.startsWith(`${p.id.replace(/\./g, '-')}-`))?.id;

/** Each class style.css names (in any selector, a pseudo-class's argument too), with the component whose prefix it has. */
function styled(): Map<string, string> {
  const out = new Map<string, string>();
  postcss.parse(readFileSync(join(SRC, 'style.css'), 'utf8')).walkRules((rule) => {
    for (let at = rule.parent as postcss.Node | undefined; at; at = at.parent as postcss.Node | undefined) if (at.type === 'atrule' && /keyframes$/i.test((at as postcss.AtRule).name)) return;
    selectorParser((root) => root.walkClasses((c) => {
      const owner = ownerOf(c.value);
      if (owner) out.set(c.value, owner);
    })).processSync(rule.selector);
  });
  return out;
}

/** A node of a template's tree, as Vue's compiler gives it: an element (1) with its attributes (6). */
interface TemplateNode { type: number; props?: { type: number; name: string; value?: { content: string } }[]; children?: TemplateNode[] }

/** The static classes a single-file component's template draws (`class="…"`), read with Vue's own compiler. */
function staticClasses(text: string, file: string): string[] {
  const out: string[] = [];
  const walk = (n: TemplateNode) => {
    for (const p of n.props ?? []) if (p.type === 6 && p.name === 'class' && p.value) out.push(...p.value.content.split(/\s+/).filter(Boolean));
    (n.children ?? []).forEach(walk);
  };
  const ast = parse(text, { filename: file }).descriptor.template?.ast;
  if (ast) walk(ast as unknown as TemplateNode);
  return out;
}

/** Each static class the client's .vue templates draw with the component whose prefix it has, and where. */
function drawn(): Map<string, { owner: string; file: string }> {
  const out = new Map<string, { owner: string; file: string }>();
  for (const file of readdirSync(SRC, { recursive: true }).map(String).filter((f) => f.endsWith('.vue'))) {
    for (const c of staticClasses(readFileSync(join(SRC, file), 'utf8'), file)) {
      const owner = ownerOf(c);
      if (owner && !out.has(c)) out.set(c, { owner, file });
    }
  }
  return out;
}

/** What is found beyond the exceptions, and the exceptions no longer found (so that a list only shrinks). */
function beyond(found: Map<string, string>, exceptions: Exceptions) {
  const allowed = new Map(exceptions.flatMap((e) => e.classes.map((c) => [c, e.component] as const)));
  return {
    unexcepted: [...found].filter(([c]) => !allowed.has(c)).map(([c, id]) => `.${c} (${id})`),
    stale: [...allowed].filter(([c, id]) => found.get(c) !== id).map(([c]) => c),
  };
}

describe('the client’s stylesheet and templates, and components’ classes (0426 §3)', () => {
  it('styles no class with a component’s prefix, but those still the client’s while their component is unsealed', () => {
    expect(beyond(styled(), STILL_THE_CLIENTS)).toEqual({ unexcepted: [], stale: [] });
  });

  it('draws no class with a component’s prefix in its templates, but those still the client’s while their component is unsealed', () => {
    const found = drawn();
    const r = beyond(new Map([...found].map(([c, { owner }]) => [c, owner])), STILL_DRAWN_BY_THE_CLIENT);
    expect({ ...r, unexcepted: r.unexcepted.map((c) => `${c} in ${found.get(c.slice(1, c.indexOf(' ')))?.file}`) }).toEqual({ unexcepted: [], stale: [] });
  });

  it('reads a template’s static classes, each by the component whose prefix it has', () => {
    // The theme editor's frame was drawn as `theme-editor-mount`, in theme-editor's prefix: now the core's `theme-panel-mount`.
    const classes = staticClasses('<template><div class="theme-editor-mount pane"><span :class="x" class="theme-panel-mount" /></div></template>', 'T.vue');
    expect(classes).toEqual(['theme-editor-mount', 'pane', 'theme-panel-mount']);
    expect(classes.map(ownerOf)).toEqual(['theme-editor', undefined, undefined]);
  });

  it('keeps exceptions only for components not yet sealed', () => {
    const sealed = new Set(packages.filter((p) => !p.unsealed).map((p) => p.id));
    expect([...STILL_THE_CLIENTS, ...STILL_DRAWN_BY_THE_CLIENT].filter((e) => sealed.has(e.component)).map((e) => e.component)).toEqual([]);
  });
});
