// What a built component imports (0403, step 6), against what the host and the page give it: the table of what is
// shared (feature-kit's shared-modules.json), Node's modules (Bare's, where its `runtimes` names bare), and its own
// files and dependencies. A host half is given the host's copy of each shared module and finds anything else in its
// own folder; a page half has the page's import map and nothing else, so what it does not bundle must be shared.
import { existsSync, readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { dirname, relative, resolve } from 'node:path';
import semver from 'semver';
import table from '@kuraa-writer/feature-kit/shared-modules.json' with { type: 'json' };
import { importsOf } from './imports.js';

interface SharedModule {
  name: string;
  host?: boolean;
  page?: boolean;
  range?: string;
}

const SHARED = table.modules as SharedModule[];
const BARE = new Set<string>(table.bare);
const NODE = new Set(builtinModules);

/** A module's package: `@scope/name` or `name`, from what it is imported by. */
const packageName = (spec: string) => (spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]!);

/**
 * Every file of the component one of its halves reaches by relative imports (its chunks), with what each imports from
 * elsewhere (imports.ts: its ES module imports, and in a host half its `require`s by name too, as Node resolves them), or
 * why it could not be read.
 */
function reached(at: string, entry: string, half: 'host' | 'page'): { file: string; imports: string[]; unread?: string }[] {
  const out: { file: string; imports: string[]; unread?: string }[] = [];
  const seen = new Set<string>();
  const queue = [resolve(at, entry)];
  while (queue.length) {
    const file = queue.shift()!;
    if (seen.has(file) || !existsSync(file)) continue;
    seen.add(file);
    const imports: string[] = [];
    let specs: string[];
    try {
      specs = importsOf(readFileSync(file, 'utf8'), { require: half === 'host', file });
    } catch (e) {
      out.push({ file: relative(at, file), imports, unread: (e as Error).message });
      continue;
    }
    for (const spec of specs) {
      if (spec.startsWith('.') || spec.startsWith('/')) queue.push(resolve(dirname(file), spec));
      else imports.push(spec);
    }
    out.push({ file: relative(at, file), imports });
  }
  return out;
}

/** What a manifest says of its halves, as this check reads it. */
export interface BuiltParts {
  host?: string;
  page?: string;
  runtimes?: readonly string[];
}

/**
 * What is wrong with what a built component's halves import, each in words: a module neither shared nor its own (a
 * page half's, not bundled; a host half's, not among its dependencies, or its optional ones: a library it bundles may
 * ask for a package only where it is there, as pdf.js asks for `@napi-rs/canvas` in Node), one of Node's that a host half for Bare would
 * not be given, and a shared module whose package its `peerDependencies` do not name or name at versions this Kuraa
 * does not share (`told`: packages already said to be missing from them).
 */
export function importProblems(dir: string, m: BuiltParts, pkg: { dependencies?: object; optionalDependencies?: object; peerDependencies?: { [name: string]: string } }, told: ReadonlySet<string> = new Set()): string[] {
  const at = resolve(dir);
  const problems: string[] = [];
  const own = new Set([...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.optionalDependencies ?? {})]);
  const peers = pkg.peerDependencies ?? {};
  const sharedUsed = new Map<string, string>();
  const bare = (m.runtimes ?? ['node']).includes('bare');
  for (const half of ['host', 'page'] as const) {
    const entry = m[half];
    if (!entry) continue;
    const shared = new Set(SHARED.filter((s) => s[half]).map((s) => s.name));
    for (const { file, imports, unread } of reached(at, entry, half)) {
      if (unread) problems.push(`its ${half} half (${file}) cannot be read as a JavaScript module: ${unread}`);
      for (const spec of imports) {
        const said = `its ${half} half (${file}) imports ${spec}`;
        if (shared.has(spec)) {
          sharedUsed.set(packageName(spec), said);
          continue;
        }
        const otherHalf = SHARED.some((s) => s.name === spec);
        if (half === 'page') {
          problems.push(otherHalf ? `${said}, which the host shares but the page does not: not on a page` : `${said}, which the page does not share: bundle it`);
          continue;
        }
        const name = spec.replace(/^node:/, '');
        if (spec.startsWith('node:') || NODE.has(name)) {
          if (bare && !BARE.has(name)) problems.push(`${said}, which Bare's host does not give (its "runtimes" names bare): Node alone has it`);
          continue;
        }
        if (otherHalf || SHARED.some((s) => packageName(s.name) === packageName(spec))) {
          problems.push(`${said}, which the host does not share, though it shares ${packageName(spec)}'s ${SHARED.filter((s) => s.host && packageName(s.name) === packageName(spec)).map((s) => s.name).join(', ') || 'page modules'}: import one of those, or bundle it`);
          continue;
        }
        if (!own.has(packageName(spec))) problems.push(`${said}, neither shared nor among its "dependencies" (or "optionalDependencies"): bundle it, or depend on it`);
      }
    }
  }
  // Each shared module's package among its peers, at versions this Kuraa shares (the kits' majors are checked by points).
  for (const [name, said] of [...sharedUsed].sort(([a], [b]) => a.localeCompare(b))) {
    const range = peers[name];
    if (!range) {
      if (!told.has(name)) problems.push(`${said}, but its "peerDependencies" do not name ${name}`);
      continue;
    }
    const ours = SHARED.find((s) => packageName(s.name) === name && s.range)?.range;
    if (ours && semver.validRange(range) && !semver.intersects(range, ours)) problems.push(`its "peerDependencies" name ${name} "${range}", and this Kuraa shares ${name} ${ours}: none of those`);
  }
  return problems;
}
