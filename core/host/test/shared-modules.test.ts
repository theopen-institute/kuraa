// The table of what the host and the page share with components (core/host/shared-modules.json, 0403 step
// 1; the host's since 0434) against what it stands for. A module of the contracts left out of the host's side works from source (the host
// resolves it through the workspace) and fails in a shipped app, whose host half has no copy of its own; a range
// apart from the app's own dependency says a version the app does not give; a list made from the table and not
// remade says what the table no longer does.
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import table from '@kuraa-writer/host/shared-modules.json' with { type: 'json' };
import { HOST_SHARED } from '../src/host-shared.js';
import { packageDir } from '../../../dev/scripts/package-folders.mjs';

type Module = { name: string; host?: boolean; page?: boolean; range?: string; published?: boolean };
const MODULES = (table as { modules: Module[] }).modules;
const ROOT = join(import.meta.dirname, '../../..');
type Package = { dependencies?: Record<string, string>; publishConfig?: { exports?: Record<string, unknown> } };
const json = (path: string) => JSON.parse(readFileSync(join(ROOT, path), 'utf8')) as Package;

const { kits, sourceOf } = (await import(join(ROOT, 'dev/scripts/shared-table.mjs'))) as {
  kits: () => Map<string, string[]>;
  sourceOf: (name: string) => string | null;
};
const { drift } = (await import(join(ROOT, 'dev/scripts/shared-lists.mjs'))) as { drift: () => string[] };

/** A kit's module as the table names it, from its package's subpath: '.' → the package, './storage' → '@kuraa-writer/feature-kit/storage'. */
const nameOf = (pkg: string, sub: string) => (sub === '.' ? pkg : `${pkg}/${sub.slice(2)}`);
/** What a kit publishes that is no module: its look's styles, the table itself. */
const NOT_MODULES = new Set(['./style.css', './shared-modules.json']);
/**
 * The page's alone: a host half never imports them. Of the components' contracts (0426, H3), those whose points and
 * services are the page's: the file tree's rows, the inspector's sections, the Library's
 * references, the Text view's seams, the page's chunk runner (Running code's, 1000 M2), the codebook (Coding's, 0570 step 2), the graph's groups (0572 §1d). And the editor's side of a format (0428 step 3): ProseMirror's, and Pandoc's
 * editor module.
 */
const PAGE_ONLY = new Set([
  '@kuraa-writer/page-kit',
  '@kuraa-writer/prosemirror-kit',
  '@kuraa-writer/format-pandoc/editor-contract',
  '@kuraa-writer/editor/contract',
  ...['files', 'inspector', 'library', 'onetext', 'code', 'coding', 'graph'].map((c) => `@kuraa-writer/${c}/contract`),
]);
/** The host's alone: Search's point, on the host (0218); the brokers' points their providers' person parts give to (0427: References' sources, read aloud's voices); which folders are templates folders (0211). */
const HOST_ONLY = new Set(['@kuraa-writer/read-aloud/contract', '@kuraa-writer/references/contract', '@kuraa-writer/search/contract', '@kuraa-writer/templates/contract']);

describe('the table of what is shared', () => {
  it("names each kit's published modules, and no other", () => {
    for (const [pkg, entries] of kits()) {
      const exports = json(join(relative(ROOT, packageDir(pkg)), 'package.json')).publishConfig?.exports ?? { '.': null };
      const published = Object.keys(exports).filter((s) => !NOT_MODULES.has(s)).map((s) => nameOf(pkg, s));
      expect(entries.map((e) => (e === 'index' ? pkg : `${pkg}/${e}`)).sort(), pkg).toEqual(published.sort());
    }
  });

  it('shares with the host every module of the contracts a host half may import', () => {
    const kitsModules = [...kits()].flatMap(([pkg, entries]) => (pkg === '@kuraa-writer/feature-ui' ? [] : entries.map((e) => (e === 'index' ? pkg : `${pkg}/${e}`))));
    expect(kitsModules.filter((m) => !PAGE_ONLY.has(m) && !HOST_SHARED.includes(m))).toEqual([]);
    expect(HOST_SHARED.filter((m) => PAGE_ONLY.has(m))).toEqual([]);
  });

  it('shares each contract with the page, but those whose points are the host’s alone (0426, H3)', () => {
    const contracts = MODULES.filter((m) => /^@kuraa-writer\/[^/]+\/contract$/.test(m.name));
    expect(contracts.filter((m) => !m.page).map((m) => m.name)).toEqual([...HOST_ONLY]);
  });

  it('gives each module of Kuraa’s its source file', () => {
    for (const m of MODULES) if (m.name.startsWith('@kuraa-writer/')) expect(() => sourceOf(m.name), m.name).not.toThrow();
  });

  // TRANSITION(1000, until 0.39): a component built before the shapes' language was Shapes' contract's (Khaani 0.1.1).
  it('serves the shapes’ language by the name it had, the contract’s one copy', async () => {
    const before = '@kuraa-writer/format-kit/shapes';
    expect(MODULES.find((m) => m.name === before)).toMatchObject({ host: true, page: true, published: false });
    const [was, now] = (await Promise.all([import('@kuraa-writer/format-kit/shapes'), import('@kuraa-writer/shapes/contract')])) as [Record<string, unknown>, Record<string, unknown>];
    expect(Object.keys(was).length).toBe(15);
    for (const [name, value] of Object.entries(was)) expect(now[name], name).toBe(value);
  });

  it('says each module from elsewhere at the range the app depends on it by', () => {
    const deps = ['core/client', 'core/session', 'core/session-prosemirror', 'core/host'].map((p) => ({ ...json(`${p}/package.json`).dependencies } as Record<string, string>));
    for (const m of MODULES) {
      if (m.name.startsWith('@kuraa-writer/')) continue;
      expect(m.range, m.name).toBeTruthy();
      const at = deps.find((d) => d[m.name]);
      expect(at?.[m.name], m.name).toBe(m.range);
    }
  });

  it('is what the lists made from it say (typedoc.json, build:contracts, component-test’s copy)', () => {
    expect(drift()).toEqual([]);
  });

  it('carries every package component-test asks a contract’s version of', () => {
    // Its kits (src/kits.ts, 0434), and the packages a point's kit may be besides (KIT_OF in src/index.ts).
    const kitsText = readFileSync(join(ROOT, 'dev/tools/component-test/src/kits.ts'), 'utf8');
    const indexText = readFileSync(join(ROOT, 'dev/tools/component-test/src/index.ts'), 'utf8');
    const block = (/export const KIT_POINTS[\s\S]*?\};/.exec(kitsText)?.[0] ?? '') + (/const KIT_OF[\s\S]*?\n\);/.exec(indexText)?.[0] ?? '');
    const named = [...new Set([...block.matchAll(/'(@kuraa-writer\/[^']+)'/g)].map((m) => m[1]!))];
    expect(named.length).toBeGreaterThan(0);
    for (const n of named) expect(kits().has(n), n).toBe(true);
  });
});
