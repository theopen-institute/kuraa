// The table of what the host and the page share with components (packages/host/shared-modules.json, 0403 step 1; the
// host's since 0434), as the repository's builds read it: the host's list, the page's, the kits whose declarations are built, and
// each shared module of Kuraa's own as its source file (from its package's `exports`), so that a build that meets the
// file, imported from within its package, takes the shared module for it.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const ROOT = resolve(import.meta.dirname, '..');

/** @typedef {{ name: string; host?: boolean; page?: boolean; range?: string; published?: boolean; why?: string }} SharedModule */

const TABLE = JSON.parse(readFileSync(join(ROOT, 'packages/host/shared-modules.json'), 'utf8'));

/** @type {SharedModule[]} Every module shared, as the table has it. */
export const SHARED = TABLE.modules;

/** @type {string[]} Node's modules a host half may import under Bare (by their names without `node:`). */
export const BARE_BUILTINS = TABLE.bare;

/** The names the host shares with components' host halves. */
export const HOST_SHARED = SHARED.filter((m) => m.host).map((m) => m.name);

/** The names the page shares with components' page halves. */
export const PAGE_SHARED = SHARED.filter((m) => m.page).map((m) => m.name);

/** A module of Kuraa's own (`@kuraa-writer/…`): its package's name and the subpath after it ('.' for its main entry). */
export function kuraaModule(name) {
  const at = /^(@kuraa-writer\/[^/]+)(?:\/(.+))?$/.exec(name);
  return at ? { pkg: at[1], sub: at[2] ? `./${at[2]}` : '.' } : null;
}

/** A package of Kuraa's own's folder: packages/<its name without the scope>. */
export const packageDir = (pkg) => join(ROOT, 'packages', pkg.replace(/^@kuraa-writer\//, ''));

/** A shared module of Kuraa's own's source file, from its package's `exports` (absolute); null for one from elsewhere. */
export function sourceOf(name) {
  const m = kuraaModule(name);
  if (!m) return null;
  const exports = JSON.parse(readFileSync(join(packageDir(m.pkg), 'package.json'), 'utf8')).exports ?? {};
  const file = typeof exports[m.sub] === 'string' ? exports[m.sub] : null;
  if (!file) throw new Error(`${name} is shared, but ${m.pkg}'s package.json exports no "${m.sub}"`);
  const abs = join(packageDir(m.pkg), file);
  if (!existsSync(abs)) throw new Error(`${name} is shared, but its file ${abs} is not there`);
  return abs;
}

/**
 * The kits: each package of Kuraa's own with a module shared and published, and its modules as the kit's declarations
 * name them ('index' for its main entry, else the subpath: 'host', 'FileIcon.vue').
 */
export function kits() {
  /** @type {Map<string, string[]>} */
  const out = new Map();
  for (const s of SHARED) {
    const m = kuraaModule(s.name);
    if (!m || s.published === false) continue;
    const entries = out.get(m.pkg) ?? [];
    entries.push(m.sub === '.' ? 'index' : m.sub.slice(2));
    out.set(m.pkg, entries);
  }
  return out;
}
