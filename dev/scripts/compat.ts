// The release-time compatibility check of the kits (0434 §7): each kit's declarations and points compared with the last
// release's, so that an old consumer's view still fits and an old provider's contribution still satisfies the contract.
//
//   pnpm compat                        the kits' declarations now against the last release's: what breaks an old
//                                      component is said, and refused (below); and contracts/compat/declarations/ must be the
//                                      kits' now (refused where it is not: `--write`)
//   pnpm compat --write                contracts/compat/declarations/ written from the kits now: every change to a kit's
//                                      declarations or points commits it, as `pnpm schemas` does the schemas
//   pnpm compat --against <rev>        against that commit's (a tag's) declarations, not the last release's
//   pnpm compat --release <rev> <rev>  pnpm release's: the first's contracts/compat/declarations/ against the second's, both as
//                                      git has them, nothing built (CI has checked the second is its kits' own)
//   --strict                           an unpublished kit's breaks refused too (they are told, not refused: below)
//
// What it holds (0434 §7):
// - a point a kit offered (its newest, or an older major it served) is still served: a component naming it still runs;
// - for each type a kit exports, in each direction its point's kind asks: what the host gives (contexts, services,
//   events: `@given`, the default) the new type assignable to the old, so an old consumer's view still fits; what
//   components give (contributions, provider contracts: `@contributed`, and every type an exported `ContributionPoint<…>`
//   carries or a `define…` takes) the old assignable to the new, so a new member a provider must give is optional or a
//   major. Both tags: both ways. A function's or a constant's type, which components call, is given;
// - no exported type or run-time export is gone (0434 §4: run-time exports stay backward compatible across majors).
// A break is let through only where its kit's major went up and its declaration names (`@since <point> <major>.n`) a point
// whose major is served still, through its translation (0434 §2: the old declarations leave a kit only at its major).
// And, whatever a kit's being published, each `@since <point> <major>.<minor>` in its declarations is held to its point's
// table (1000 K10): a member marked newer than its point's version (C3's `policyWaits`, `@since kuraa.sync-state 1.2`
// with the table at 1.1) is asked for by `kuraa-component check` where no Kuraa serves it, and is refused.
//
// The baseline is the declarations committed in contracts/compat/declarations/ at the last release (the newest tag `v*` that has
// them), each kit's bundled declarations as its build writes them (dev/scripts/contract-types.mjs), their imports of other
// kits made relative, and kits.json, each kit's points (POINTS, SERVED). Until a release carries them, the first commit
// that has them is the baseline (0434 step 2: the kits' declarations as they were first committed). Each kit's version
// and whether it is published are its package.json's at each side (so that a release commit, which sets versions alone,
// leaves the declarations as they are). A kit not yet published (`"private": true` in the baseline's package.json) may
// break freely ("merit over compatibility", 0434 §4): its breaks are told, not refused, unless --strict.
//
// Not the kits alone (0792 R7): every contract shared with components and published, as the table of what is shared
// says (core/host/shared-modules.json, the same list the contracts' declarations are built from): the type of
// lines, the editor's `/contract`, feature-ui (its Vue components' declarations among it), and each component's
// `/contract` others import, each declared and compared as a kit is, its points those its manifest provides (the
// editor's, its contract's `POINTS`). The kernel is not among them: it is published in none of them but built into each
// (its types into each one's declarations, compared there), and a component built carries its own copy.
//
// A component's own point (a component's `/contract`, the editor's), unlike a kit's, never takes a new major, published or
// not (1000): it has one version served and no translation; what breaks it is a new point, the old one served while its
// owner cares to. Dropping it is let through (the owner, 2026-12-21): told, not refused, with what of its contract names
// it (`@since`) gone.
//
// And the manifest a component's author writes (1000 K10): its JSON Schema, the authors' (`pnpm schemas`), kept beside
// the declarations, still takes every manifest the last release's took (manifestNarrowed): no name `may` took gone, no
// field gone, required or narrowed; a break told or refused as feature-kit's, what every component is written against.
//
// The comparison is TypeScript's: both sets of declarations side by side in a generated file, one assignment for each
// type and direction (`function given(n: New.PageContext): Old.PageContext { return n; }`), read by tsc; its errors say
// the type and the member. Each method is compared as a property of its function's type (`notify: (text: string) => void`), so that its
// parameters are held in the direction asked, where TypeScript lets a method's through either way (1000 K10): a parameter narrowed
// in what the host gives (`kind: 'info' | 'warn'` to `'info'`), or what a contribution's method is given made smaller, is
// a break.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { servedBy, versionParts, type PointVersion, type ServedPoints } from '../../contracts/feature-kit/src/index.js';
import { packageDir } from './package-folders.mjs';

export const ROOT = resolve(import.meta.dirname, '../..');
/** Where the declarations are committed (0885; `compat/declarations` at the root before it, read from there). */
export const DECLARATIONS = 'contracts/compat/declarations';
const DECLARATIONS_BEFORE = 'compat/declarations';
/** Where a rev has its declarations: where they are now, else where they were before 0885; null where it has none. */
function declarationsFolder(rev: string, git: (...args: string[]) => string): string | null {
  for (const folder of [DECLARATIONS, DECLARATIONS_BEFORE]) {
    try {
      git('cat-file', '-e', `${rev}:${folder}/kits.json`);
      return folder;
    } catch {
      // Not there.
    }
  }
  return null;
}
/**
 * The authors' manifest's JSON Schema (made from the host's by `pnpm schemas`), kept beside the declarations as
 * `manifest.schema.json`, so that a manifest a release took is still taken (1000 K10).
 */
const MANIFEST_SCHEMA = 'dev/tools/component-test/schemas/component-manifest.schema.json';
const MANIFEST_KEPT = 'manifest.schema.json';
/** The kit whose being published says whether a manifest's break is refused: what every component is written against. */
const MANIFEST_KIT = 'feature-kit';
/** The kits with points (0434 §1), and feature-kit: their points read from their entries' `POINTS` and `SERVED`. */
export const POINT_KITS = ['feature-kit', 'host-kit', 'page-kit', 'theme-kit', 'language-kit', 'platform-kit', 'prosemirror-kit', 'format-kit', 'run-kit'] as const;
/**
 * Every package compared: the kits, then each other package with a module shared with components and published (0792
 * R7: the type of lines, the editor's contract, the components' contracts, feature-ui), as the table of what is shared
 * lists them.
 */
export const KITS: readonly string[] = (() => {
  const table = JSON.parse(readFileSync(join(ROOT, 'core/host/shared-modules.json'), 'utf8')) as { modules: { name: string; published?: boolean }[] };
  const shared = table.modules.flatMap((m) => {
    const at = /^@kuraa-writer\/([^/]+)/.exec(m.name);
    return at && m.published !== false ? [at[1]!] : [];
  });
  return [...new Set<string>([...POINT_KITS, ...shared])];
})();

/** What kits.json says of a kit: its points. */
export interface KitRecord {
  points: { [point: string]: PointVersion };
  served: ServedPoints;
}
export type KitsRecord = { [kit: string]: KitRecord };

/** What a kit's package.json says at one side: its version, and whether it is not yet published (free to break, 0434 §4). */
export type KitPackages = { [kit: string]: { version: string; private: boolean } };

/** Each kit's package as the working tree has it. */
export function packagesNow(): KitPackages {
  return Object.fromEntries(KITS.map((kit) => {
    const pkg = JSON.parse(readFileSync(join(packageDir(kit), 'package.json'), 'utf8')) as { version: string; private?: boolean };
    return [kit, { version: pkg.version, private: pkg.private === true }];
  }));
}

/** Each kit's package as a rev has it (one it lacks left out). */
export function packagesAt(rev: string, git: (...args: string[]) => string = gitHere): KitPackages {
  return Object.fromEntries(KITS.flatMap((kit) => {
    try {
      // Where it is now, or before 0844 (packages/).
      const at = relative(ROOT, packageDir(kit));
      const text = (() => { try { return git('show', `${rev}:${at}/package.json`); } catch { return git('show', `${rev}:packages/${kit}/package.json`); } })();
      const pkg = JSON.parse(text) as { version: string; private?: boolean };
      return [[kit, { version: pkg.version, private: pkg.private === true }]];
    } catch {
      return [];
    }
  }));
}

/** A break found: its kit, the entry and the name (or the point), and why, in words. */
export interface Break {
  kit: string;
  what: string;
  why: string;
}

/** What the comparison says: the breaks refused, and those told (an unpublished kit's, or one let through). */
export interface Compared {
  refused: Break[];
  told: Break[];
}

/** An import of a published module of Kuraa's own: its package, and its subpath (`header-form`, `FileIcon.vue`). */
const PUBLISHED_IMPORT = /^@kuraa-writer\/([a-z-]+)(?:\/([\w./-]+))?$/;

/** The declarations file an import of a package's module is bundled as, in a folder of them (`feature-ui/header-form/index.d.ts`); null where there is none. */
function bundledFile(dir: string, pkg: string, sub: string | undefined): string | null {
  const candidates = sub ? [`${pkg}/${sub}.d.ts`, `${pkg}/${sub}/index.d.ts`] : [`${pkg}/index.d.ts`];
  return candidates.find((c) => existsSync(join(dir, c))) ?? null;
}

/** Each kit's bundled declarations and kits.json, written into `dir` from the kits now. */
export async function writeDeclarations(dir: string): Promise<void> {
  // Plain JavaScript, its types said here.
  const script = './contract-types.mjs';
  const { bundleDeclarations } = (await import(script)) as { bundleDeclarations: (kits: readonly string[], outDirOf: (kit: string) => string, o?: { chunkFileNames?: string }) => Promise<void> };
  rmSync(dir, { recursive: true, force: true });
  await bundleDeclarations(KITS, (kit) => join(dir, kit), { chunkFileNames: 'shared-[name].d.ts' });
  // Each import of another kit made relative, so that the declarations read each other as they were.
  for (const kit of KITS) {
    for (const name of filesOf(join(dir, kit)).keys()) {
      const path = join(dir, kit, name);
      const text = readFileSync(path, 'utf8').replace(/(from\s+|import\s*\(\s*)'(@kuraa-writer\/[a-z-]+(?:\/[\w./-]+)?)'/g, (all, lead: string, spec: string) => {
        const at = PUBLISHED_IMPORT.exec(spec);
        const to = at && KITS.includes(at[1]!) ? bundledFile(dir, at[1]!, at[2]) : null;
        if (!to) return all;
        const rel = relative(dirname(path), join(dir, to)).replace(/\.d\.ts$/, '.js');
        return `${lead}'${rel.startsWith('.') ? rel : `./${rel}`}'`;
      });
      writeFileSync(path, text);
    }
  }
  const record: KitsRecord = {};
  for (const kit of KITS) record[kit] = await pointsOf(kit);
  writeFileSync(join(dir, 'kits.json'), `${JSON.stringify(record, null, 2)}\n`);
  cpSync(join(ROOT, MANIFEST_SCHEMA), join(dir, MANIFEST_KEPT));
}

/**
 * A package's points and the older majors it serves: a kit's, its entry's `POINTS` and `SERVED`; another's, the points
 * its manifest provides (a component's: `kuraa.provides`), or its contract's `POINTS` where it has no manifest (the
 * editor's, provided by the text editor's).
 */
async function pointsOf(pkg: string): Promise<KitRecord> {
  if ((POINT_KITS as readonly string[]).includes(pkg)) {
    const mod = (await import(pathToFileURL(join(packageDir(pkg), 'src/index.ts')).href)) as { POINTS?: { [point: string]: PointVersion }; SERVED?: ServedPoints };
    return { points: { ...mod.POINTS }, served: { ...mod.SERVED } };
  }
  const manifest = JSON.parse(readFileSync(join(packageDir(pkg), 'package.json'), 'utf8')) as { exports?: { [sub: string]: unknown }; kuraa?: { provides?: { [point: string]: PointVersion } } };
  if (manifest.kuraa) return { points: { ...manifest.kuraa.provides }, served: {} };
  if (typeof manifest.exports?.['./contract'] !== 'string') return { points: {}, served: {} };
  const mod = (await import(pathToFileURL(join(packageDir(pkg), manifest.exports['./contract'])).href)) as { POINTS?: { [point: string]: PointVersion } };
  return { points: { ...mod.POINTS }, served: {} };
}

/** Every file under a folder, by its path in it, with its text. */
function filesOf(dir: string): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out.set(relative(dir, p), readFileSync(p, 'utf8'));
    }
  };
  if (existsSync(dir)) walk(dir);
  return out;
}

/** Where two folders of declarations differ, by file; none where they are the same. */
export function differences(a: string, b: string): string[] {
  const fa = filesOf(a);
  const fb = filesOf(b);
  return [...new Set([...fa.keys(), ...fb.keys()])].sort().filter((f) => fa.get(f) !== fb.get(f));
}

/** A rev's declarations written into `dir`, as git has it (wherever that rev kept them); false where it has none. */
export function declarationsAt(rev: string, dir: string, git: (...args: string[]) => string = gitHere): boolean {
  const folder = declarationsFolder(rev, git);
  if (!folder) return false;
  const names = git('ls-tree', '-r', '--name-only', rev, '--', folder).split('\n').filter(Boolean);
  for (const name of names) {
    const to = join(dir, relative(folder, name));
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, git('show', `${rev}:${name}`));
  }
  // TRANSITION(1000, until 0.38): a release from before the manifest's schema was kept beside the declarations, its
  // schema where `pnpm schemas` wrote it.
  if (!existsSync(join(dir, MANIFEST_KEPT))) {
    try {
      writeFileSync(join(dir, MANIFEST_KEPT), git('show', `${rev}:${MANIFEST_SCHEMA}`));
    } catch {
      // None then.
    }
  }
  return true;
}

function gitHere(...args: string[]): string {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}

/**
 * The baseline's rev: the newest release (a tag `v*` reachable from HEAD) whose tree has the declarations; else the
 * first commit that has them (0434 step 2); null where none has.
 */
export function baselineRev(git: (...args: string[]) => string = gitHere): string | null {
  const tags = git('tag', '--merged', 'HEAD', '--sort=-creatordate', '--list', 'v*').split('\n').filter(Boolean);
  for (const tag of tags) {
    if (declarationsFolder(tag, git)) return tag;
  }
  const first = git('log', '--diff-filter=A', '--format=%H', '--', `${DECLARATIONS}/kits.json`, `${DECLARATIONS_BEFORE}/kits.json`).split('\n').filter(Boolean).at(-1);
  return first ?? null;
}

/** A module's own exports, declared in its kit's files (re-exports of another kit's are that kit's to check). */
interface Declared {
  name: string;
  type: boolean;
  value: boolean;
  /** The count of type parameters, filled with `any` where it is compared. */
  params: number;
  given: boolean;
  contributed: boolean;
  /** Its `@since` tags, `point major.minor`. */
  since: { point: string; major: number }[];
  /** A unique symbol's constant, which only another declaration of itself is assignable to: compared by its being there. */
  unique: boolean;
  /**
   * A contribution point's token (`ContributionPoint<Tab>`): what components give through it, so compared as they give
   * it (the old assignable to the new), never as what the host gives (1000 K10); not at all where the type it carries is
   * a type of the kit's by its name (`named`), compared as contributed already, under that name.
   */
  token: false | 'named' | 'inline';
}

/** JSDoc tags of a declaration, by name. */
const tagsOf = (d: ts.Declaration) => ts.getJSDocTags(d).map((t) => ({ name: t.tagName.text, text: typeof t.comment === 'string' ? t.comment : ts.getTextOfJSDocComment(t.comment) ?? '' }));

/** Whether a declaration is a contribution point's token: `declare const SHELL_TABS: ContributionPoint<Tab>` (or `ExtensionPoint<…>`, its old name). */
const isContributionToken = (n: ts.Node): n is ts.VariableDeclaration & { type: ts.TypeReferenceNode } =>
  ts.isVariableDeclaration(n) && !!n.type && ts.isTypeReferenceNode(n.type) && ts.isIdentifier(n.type.typeName) && (n.type.typeName.text === 'ContributionPoint' || n.type.typeName.text === 'ExtensionPoint');

/** The names a kit's declarations say are contributed by components: what an exported `ContributionPoint<…>` (or `ExtensionPoint<…>`, its old name) carries, what a `define…` takes. */
function contributedNames(sf: ts.SourceFile): Set<string> {
  const out = new Set<string>();
  const nameOf = (t: ts.TypeNode | undefined) => (t && ts.isTypeReferenceNode(t) && ts.isIdentifier(t.typeName) ? t.typeName.text : null);
  const visit = (n: ts.Node) => {
    if (isContributionToken(n)) {
      const carried = nameOf(n.type.typeArguments?.[0]);
      if (carried) out.add(carried);
    }
    if (ts.isFunctionDeclaration(n) && n.name && /^define[A-Z]/.test(n.name.text)) {
      for (const p of n.parameters) {
        const taken = nameOf(p.type);
        if (taken) out.add(taken);
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** A module's exports declared in its kit's own folder. */
function declaredIn(program: ts.Program, file: string, kitDir: string): Map<string, Declared> {
  const checker = program.getTypeChecker();
  const sf = program.getSourceFile(file);
  const out = new Map<string, Declared>();
  if (!sf) return out;
  const module = checker.getSymbolAtLocation(sf);
  if (!module) return out;
  const contributed = new Set<string>();
  for (const f of program.getSourceFiles()) if (resolve(f.fileName).startsWith(`${kitDir}/`)) for (const n of contributedNames(f)) contributed.add(n);
  for (const exported of checker.getExportsOfModule(module)) {
    const symbol = exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
    const decls = symbol.declarations ?? [];
    if (!decls.length || !decls.every((d) => resolve(d.getSourceFile().fileName).startsWith(`${kitDir}/`))) continue;
    const tags = decls.flatMap(tagsOf);
    const typeDecl = decls.find((d) => ts.isInterfaceDeclaration(d) || ts.isTypeAliasDeclaration(d) || ts.isClassDeclaration(d)) as ts.InterfaceDeclaration | ts.TypeAliasDeclaration | ts.ClassDeclaration | undefined;
    const isType = !!(symbol.flags & (ts.SymbolFlags.Interface | ts.SymbolFlags.TypeAlias | ts.SymbolFlags.Class));
    const isValue = !!(symbol.flags & (ts.SymbolFlags.Variable | ts.SymbolFlags.Function | ts.SymbolFlags.Class | ts.SymbolFlags.Enum));
    const saidGiven = tags.some((t) => t.name === 'given');
    const saidContributed = tags.some((t) => t.name === 'contributed') || contributed.has(exported.name) || contributed.has(symbol.name);
    const valueType = isValue ? checker.getTypeOfSymbol(symbol) : null;
    const tokenDecl = decls.find(isContributionToken);
    const carried = tokenDecl?.type.typeArguments?.[0];
    out.set(exported.name, {
      name: exported.name,
      type: isType,
      value: isValue,
      params: typeDecl?.typeParameters?.length ?? 0,
      given: saidGiven || !saidContributed,
      contributed: saidContributed,
      since: tags.filter((t) => t.name === 'since').flatMap((t) => {
        const at = /^\s*([A-Za-z][\w.-]*)\s+(\d+)\.\d+/.exec(t.text);
        return at ? [{ point: at[1]!.includes('.') ? at[1]! : `kuraa.${at[1]}`, major: Number(at[2]) }] : [];
      }),
      unique: !!valueType && !!(valueType.flags & ts.TypeFlags.UniqueESSymbol),
      token: !tokenDecl ? false : carried && ts.isTypeReferenceNode(carried) && ts.isIdentifier(carried.typeName) ? 'named' : 'inline',
    });
  }
  return out;
}

/** The modules a folder of declarations has: each kit's entries (not its shared chunks), by `kit/entry` (`feature-ui/header-form/index`). */
function entriesOf(dir: string): string[] {
  return KITS.flatMap((kit) => [...filesOf(join(dir, kit)).keys()].filter((f) => f.endsWith('.d.ts') && !basename(f).startsWith('shared-')).sort().map((f) => `${kit}/${f.slice(0, -'.d.ts'.length)}`));
}

/** The compiler's options for declarations side by side: each module they import from elsewhere found where the kits find it. */
function optionsFor(dirs: string[]): ts.CompilerOptions {
  const externals = new Set<string>();
  for (const dir of dirs) for (const [, text] of filesOf(dir)) for (const m of text.matchAll(/from\s+'([^'.][^']*)'/g)) if (!m[1]!.startsWith('node:') && !m[1]!.startsWith('@kuraa-writer/')) externals.add(m[1]!);
  const paths: { [name: string]: string[] } = {};
  for (const name of externals) {
    for (const from of KITS) {
      try {
        const pkgFile = createRequire(join(packageDir(from), 'package.json')).resolve(`${name}/package.json`);
        paths[name] = [dirname(pkgFile)];
        break;
      } catch {
        // Not this kit's.
      }
    }
  }
  return {
    target: ts.ScriptTarget.ES2023,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    types: ['node'],
    typeRoots: [join(ROOT, 'node_modules/@types')],
    paths,
  };
}

/**
 * A unique symbol both sides declare alike (language-kit's `TEMPLATE`), made one: only a declaration of itself is
 * assignable to a unique symbol, so the old and the new copies of one, and every type keyed by it, would never fit
 * each other, though nothing changed. Each declared in a file both import it from.
 */
function shareUniqueSymbols(work: string): void {
  const shared: string[] = [];
  const declared = /^(export )?declare const (\w+): unique symbol;$/gm;
  for (const [file, oldText] of filesOf(join(work, 'old'))) {
    const newPath = join(work, 'new', file);
    if (!existsSync(newPath)) continue;
    const newText = readFileSync(newPath, 'utf8');
    for (const m of [...oldText.matchAll(declared)]) {
      if (!newText.includes(m[0])) continue;
      const name = `${file.replace(/[^\w]/g, '_')}__${m[2]}`;
      shared.push(`export declare const ${name}: unique symbol;`);
      const from = relative(dirname(join(work, 'old', file)), join(work, 'symbols.js'));
      const made = `import { ${name} as ${m[2]} } from './${from}';${m[1] ? ` export { ${m[2]} };` : ''}`;
      writeFileSync(join(work, 'old', file), readFileSync(join(work, 'old', file), 'utf8').replace(m[0], made));
      writeFileSync(newPath, readFileSync(newPath, 'utf8').replace(m[0], made));
    }
  }
  writeFileSync(join(work, 'symbols.d.ts'), `${shared.join('\n')}\n`);
}

/**
 * Each method of an interface or an object type in a folder of declarations written as a property of a function type
 * (`notify(text: string, kind?: 'info' | 'warn'): void` as `notify: (text: string, kind?: 'info' | 'warn') => void`),
 * an overloaded one as the intersection of its signatures in their order, so that the comparison holds a method's
 * parameters each way it asks (1000 K10): TypeScript compares a method's parameters both ways whatever `strict` says, so
 * a parameter narrowed (`'info'` alone, where an old component passes `'warn'`) would fit. Done to both sides alike, after
 * their exports are read, so that what is compared is the same declarations, held more strictly.
 */
export function methodsAsProperties(dir: string): void {
  const printer = ts.createPrinter({ removeComments: true });
  const asProperties = (members: readonly ts.TypeElement[], f: ts.NodeFactory): ts.TypeElement[] | null => {
    if (!members.some(ts.isMethodSignature)) return null;
    const nameOf = (m: ts.MethodSignature) => (ts.isIdentifier(m.name) || ts.isStringLiteral(m.name) || ts.isNumericLiteral(m.name) ? m.name.text : m.name.getText());
    const groups = new Map<string, ts.MethodSignature[]>();
    for (const m of members) if (ts.isMethodSignature(m)) groups.set(nameOf(m), [...(groups.get(nameOf(m)) ?? []), m]);
    return members.flatMap((m): ts.TypeElement[] => {
      if (!ts.isMethodSignature(m)) return [m];
      const group = groups.get(nameOf(m))!;
      if (group[0] !== m) return [];
      const fns = group.map((g) => f.createFunctionTypeNode(g.typeParameters, g.parameters, g.type ?? f.createKeywordTypeNode(ts.SyntaxKind.AnyKeyword)));
      return [f.createPropertySignature(m.modifiers, m.name, m.questionToken, fns.length === 1 ? fns[0] : f.createIntersectionTypeNode(fns.map((t) => f.createParenthesizedType(t))))];
    });
  };
  const transformer: ts.TransformerFactory<ts.SourceFile> = (context) => (root) => {
    const f = context.factory;
    const visit = (node: ts.Node): ts.Node => {
      const n = ts.visitEachChild(node, visit, context);
      if (ts.isInterfaceDeclaration(n)) {
        const members = asProperties(n.members, f);
        return members ? f.updateInterfaceDeclaration(n, n.modifiers, n.name, n.typeParameters, n.heritageClauses, members) : n;
      }
      if (ts.isTypeLiteralNode(n)) {
        const members = asProperties(n.members, f);
        return members ? f.updateTypeLiteralNode(n, f.createNodeArray(members)) : n;
      }
      return n;
    };
    return ts.visitNode(root, visit) as ts.SourceFile;
  };
  for (const [file, text] of filesOf(dir)) {
    if (!file.endsWith('.d.ts')) continue;
    const path = join(dir, file);
    const source = ts.createSourceFile(path, text, ts.ScriptTarget.ES2023, true, ts.ScriptKind.TS);
    const made = ts.transform(source, [transformer]);
    writeFileSync(path, printer.printFile(made.transformed[0]!));
    made.dispose();
  }
}

/**
 * A kit's tables of its points and of the older majors it serves (`POINTS`, `SERVED`; the editor contract's `POINTS`):
 * compared as points, through kits.json (each one offered still served), not by their types, whose versions are literal
 * ('6.4'), so that a point's minor going up is no break (0808). That they are still there is held, as for any export.
 */
const POINT_TABLES = new Set(['POINTS', 'SERVED']);

/** What a kit's record serves of a point asked for: its newest, or an older major (0434 §2). */
const servedIn = (record: KitsRecord, point: string, version: string): boolean =>
  Object.values(record).some((k) => servedBy(k.points[point], k.served[point], version) !== null);

/**
 * The kits' declarations and points in `oldDir` (the last release's) against `newDir`'s (now): each break, refused
 * where its kit was published in the old (or `strict`), told where not, or where it is let through (its kit's major
 * went up, and the point its declaration names is served still in its old major).
 */
export function compare(oldDir: string, newDir: string, o: { strict?: boolean; packages: { old: KitPackages; new: KitPackages } }): Compared {
  const out: Compared = { refused: [], told: [] };
  const oldKits = JSON.parse(readFileSync(join(oldDir, 'kits.json'), 'utf8')) as KitsRecord;
  const newKits = JSON.parse(readFileSync(join(newDir, 'kits.json'), 'utf8')) as KitsRecord;
  const add = (b: Break, letThrough: string | null = null) => {
    const free = o.packages.old[b.kit]?.private === true && !o.strict;
    (free || letThrough ? out.told : out.refused).push(letThrough ? { ...b, why: `${b.why} (let through: ${letThrough})` } : free ? { ...b, why: `${b.why} (told, not refused: ${b.kit} is not published yet)` } : b);
  };
  // Each `@since` no newer than its point's table, published or not.
  out.refused.push(...sinceAhead(newDir, newKits));
  // A manifest a release took, still taken: the names `may` takes, then the rest of its schema.
  for (const b of manifestNarrowed(oldDir, newDir)) add(b);
  /** A component's own point (not a kit's) offered in the old and by none now: its owner's to drop. */
  const ownDropped = (kit: string, point: string): boolean =>
    !(POINT_KITS as readonly string[]).includes(kit) && oldKits[kit]?.points[point] !== undefined && !Object.values(newKits).some((k) => k.points[point] !== undefined || k.served[point] !== undefined);
  const DROPPED = 'a component\'s own point is its owner\'s to drop';
  // Every point offered, newest or older, still served: a component naming it still runs.
  for (const [kit, record] of Object.entries(oldKits)) {
    for (const [point, version] of [...Object.entries(record.points), ...Object.entries(record.served).flatMap(([p, vs]) => vs.map((v): [string, string] => [p, v]))]) {
      // A component's own point (not a kit's) never takes a new major, published or not (1000, Not decided 4): it has
      // one version served and no translation, so a major turns off every component naming the one before.
      const now = newKits[kit]?.points[point];
      if (!(POINT_KITS as readonly string[]).includes(kit) && now && versionParts(now).major > versionParts(version as PointVersion).major) {
        out.refused.push({ kit, what: `${kit}: ${point} ${version} to ${now}`, why: `a component's point never takes a new major, as every component naming ${point} ${versionParts(version as PointVersion).major}.x would be turned off: what breaks it is a new point, the old one served while its owner cares to (1000)` });
        continue;
      }
      if (!servedIn(newKits, point, version)) add({ kit, what: `${kit}: ${point} ${version}`, why: `a component naming ${point} ${version} would be refused: no kit offers or serves it now (a point's major is served on, through its translation: SERVED)` }, ownDropped(kit, point) ? DROPPED : null);
    }
  }
  // Why a break of a declaration is let through, where it is: its kit's major went up, and a point its declaration names
  // is served still in the major it names, newer now; or every point it names is its component's own, dropped.
  const letThrough = (kit: string, d: Declared): string | null => {
    if (d.since.length && d.since.every((s) => ownDropped(kit, s.point))) return DROPPED;
    const was = o.packages.old[kit];
    const now = o.packages.new[kit];
    if (!was || !now || Number(now.version.split('.')[0]) <= Number(was.version.split('.')[0])) return null;
    const served = d.since.some((s) => {
      const newest = Object.values(newKits).find((k) => k.points[s.point])?.points[s.point];
      return !!newest && versionParts(newest).major > s.major && servedIn(newKits, s.point, `${s.major}.0`);
    });
    return served ? 'its kit\'s major went up, and its point\'s old major is served through its translation' : null;
  };
  // The declarations side by side, in a folder of their own beside the generated file.
  const work = mkdtempSync(join(tmpdir(), 'kuraa-compat-'));
  try {
    cpSync(oldDir, join(work, 'old'), { recursive: true });
    cpSync(newDir, join(work, 'new'), { recursive: true });
    shareUniqueSymbols(work);
    const entries = entriesOf(join(work, 'old'));
    const options = optionsFor([join(work, 'old'), join(work, 'new')]);
    const files = entries.flatMap((e) => [join(work, 'old', `${e}.d.ts`), join(work, 'new', `${e}.d.ts`)]).filter((f) => existsSync(f));
    const program = ts.createProgram({ rootNames: files, options });
    const lines: string[] = ['// Generated by dev/scripts/compat.ts: the kits\' declarations, the last release\'s (O) and now (N), side by side.'];
    const asserted: { line: number; kit: string; what: string; why: string; d: Declared }[] = [];
    entries.forEach((entry, i) => {
      const kit = entry.split('/')[0]!;
      const oldFile = join(work, 'old', `${entry}.d.ts`);
      const newFile = join(work, 'new', `${entry}.d.ts`);
      const olds = declaredIn(program, oldFile, join(work, 'old', kit));
      if (!existsSync(newFile)) {
        add({ kit, what: entry, why: `the module ${entry} is gone` });
        return;
      }
      const news = declaredIn(program, newFile, join(work, 'new', kit));
      lines.push(`import type * as O${i} from './old/${entry}.js';`, `import type * as N${i} from './new/${entry}.js';`);
      for (const d of olds.values()) {
        const now = news.get(d.name);
        const where = `${entry}: ${d.name}`;
        if (!now || (d.value && !now.value) || (d.type && !now.type)) {
          add({ kit, what: where, why: !now ? 'it is gone' : d.value && !now.value ? 'it is no longer a run-time export (0434 §4: run-time exports stay)' : 'it is no longer a type' }, letThrough(kit, d));
          continue;
        }
        const args = d.params ? `<${Array(d.params).fill('any').join(', ')}>` : '';
        const assert = (from: string, to: string, why: string) => {
          lines.push(`export function a${asserted.length}(x: ${from}): ${to} { return x; }`);
          asserted.push({ line: lines.length, kit, what: where, why, d });
        };
        if (d.type) {
          if (d.given) assert(`N${i}.${d.name}${args}`, `O${i}.${d.name}${args}`, 'an old consumer\'s view of it no longer fits (what the host gives: the new type is not assignable to the old)');
          if (d.contributed) assert(`O${i}.${d.name}${args}`, `N${i}.${d.name}${args}`, 'an old provider\'s contribution no longer satisfies it (what components give: the old type is not assignable to the new; a member a provider must give is optional, or a major)');
        }
        if (d.value && !d.unique && !POINT_TABLES.has(d.name)) {
          if (d.token === 'inline') assert(`typeof O${i}.${d.name}`, `typeof N${i}.${d.name}`, 'what an old provider contributes through it no longer fits (the old token is not assignable to the new)');
          else if (!d.token) assert(`typeof N${i}.${d.name}`, `typeof O${i}.${d.name}`, 'what an old component calls or reads of it no longer fits (the new is not assignable to the old)');
        }
      }
    });
    const check = join(work, 'check.ts');
    writeFileSync(check, `${lines.join('\n')}\n`);
    // Their exports read, each side's methods held as properties, so that a parameter narrowed is said.
    methodsAsProperties(join(work, 'old'));
    methodsAsProperties(join(work, 'new'));
    const withCheck = ts.createProgram({ rootNames: [check], options });
    const diagnostics = ts.getPreEmitDiagnostics(withCheck, withCheck.getSourceFile(check));
    const failed = new Map<number, string>();
    for (const diag of diagnostics) {
      if (!diag.file || diag.start === undefined) {
        throw new Error(`compat: ${ts.flattenDiagnosticMessageText(diag.messageText, '\n')}`);
      }
      if (resolve(diag.file.fileName) !== resolve(check)) continue;
      const line = diag.file.getLineAndCharacterOfPosition(diag.start).line + 1;
      const at = asserted.find((a) => a.line === line);
      if (!at) throw new Error(`compat: the generated file does not compile (line ${line}): ${ts.flattenDiagnosticMessageText(diag.messageText, ' ')}`);
      // Each module by its side and name (`new:page-kit/index`), not the folder it was compared in.
      const text = ts.flattenDiagnosticMessageText(diag.messageText, '\n').replace(/import\("[^"]*\/(old|new)\/([^"]+)"\)/g, '$1:$2');
      failed.set(line, text.split('\n').slice(0, 4).map((l) => l.trim()).join(' / '));
    }
    for (const a of asserted) {
      const said = failed.get(a.line);
      if (!said) continue;
      add({ kit: a.kit, what: a.what, why: `${a.why}: ${said}` }, letThrough(a.kit, a.d));
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  return out;
}

/** A JSON Schema, as the authors' manifest's is written (draft 2020-12). */
type JsonSchema = boolean | { [keyword: string]: unknown };

/** What a JSON Schema's keyword says of no value: words for people and editors. */
const SCHEMA_WORDS = new Set(['$schema', '$id', '$comment', '$defs', 'definitions', 'title', 'description', 'examples', 'default', 'deprecated', 'readOnly', 'writeOnly']);
/** The keywords narrowedFrom reads; another one, changed, is said to be compared by hand. */
const SCHEMA_READ = new Set(['$ref', 'type', 'enum', 'const', 'pattern', 'format', 'minLength', 'maxLength', 'minItems', 'maxItems', 'minProperties', 'maxProperties', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf', 'uniqueItems', 'required', 'properties', 'additionalProperties', 'propertyNames', 'items', 'anyOf', 'oneOf', 'allOf', 'not']);

/**
 * Where a JSON Schema now (`now`) takes less than it did (`was`): a value the old one took that the new may refuse,
 * each by where in the schema (a JSON pointer) and why, in words; none where every value the old took the new takes
 * too. Read as the keywords the authors' manifest's schema is made of (zod's: types, enums, patterns, bounds, objects'
 * properties, required and additional, arrays' items, anyOf and not), each compared alone and on the safe side: a
 * pattern changed is said (two patterns cannot be compared), and a keyword it does not read, changed, is said too.
 */
export function narrowedFrom(was: JsonSchema, now: JsonSchema): { at: string; why: string }[] {
  const out: { at: string; why: string }[] = [];
  const said = (v: unknown) => JSON.stringify(v);
  const deref = (root: JsonSchema, s: unknown): JsonSchema => {
    for (let i = 0; i < 20 && s && typeof s === 'object' && typeof (s as { $ref?: unknown }).$ref === 'string'; i++) {
      const ref = (s as { $ref: string }).$ref;
      s = ref.startsWith('#/') ? ref.slice(2).split('/').reduce<unknown>((x, k) => (x && typeof x === 'object' ? (x as Record<string, unknown>)[k.replace(/~1/g, '/').replace(/~0/g, '~')] : undefined), root) : true;
    }
    return s === undefined ? true : (s as JsonSchema);
  };
  const walk = (o0: unknown, n0: unknown, at: string, into: { at: string; why: string }[], depth: number): void => {
    const n = deref(now, n0);
    const o = deref(was, o0);
    const say = (why: string): void => {
      into.push({ at: at || '/', why });
    };
    if (depth > 60 || n === true || o === false) return;
    if (n === false) return say('nothing is taken there now');
    const os: Record<string, unknown> = o === true ? {} : o;
    const ns = n;
    // Where any value was taken, one line for all the new one asks (a field new to a schema that let any be).
    const constrains = (x: Record<string, unknown>) => Object.keys(x).some((k) => !SCHEMA_WORDS.has(k));
    if (!constrains(os) && constrains(ns)) return say('any value was taken there, and only what its schema says is now (a field new to it, where the old let any be)');
    // Its types.
    const types = (s: Record<string, unknown>) => (s.type === undefined ? null : new Set<string>(([] as string[]).concat(s.type as string | string[])));
    const ot = types(os);
    const nt = types(ns);
    const values = (s: Record<string, unknown>) => (s.const !== undefined ? [s.const] : Array.isArray(s.enum) ? (s.enum as unknown[]) : null);
    const ov = values(os);
    const nv = values(ns);
    if (nt) {
      if (!ot && !ov) say(`only ${[...nt].join(' or ')} taken now, where any value was`);
      for (const t of ot ?? []) if (!nt.has(t) && !(t === 'integer' && nt.has('number'))) say(`a ${t} is no longer taken`);
    }
    // Its values.
    if (nv) {
      if (!ov) say(`only ${nv.map(said).join(', ')} taken now`);
      else {
        const gone = ov.filter((v) => !nv.some((w) => said(w) === said(v)));
        if (gone.length) say(`${gone.map(said).join(', ')} no longer taken`);
      }
    }
    for (const k of ['pattern', 'format']) {
      if (ns[k] !== undefined && ns[k] !== os[k]) say(os[k] === undefined ? `a ${k} asked now (${said(ns[k])})` : `its ${k} changed, from ${said(os[k])} to ${said(ns[k])}: compare them by hand`);
    }
    for (const k of ['minLength', 'minItems', 'minProperties', 'minimum', 'exclusiveMinimum']) {
      if (typeof ns[k] === 'number' && !(typeof os[k] === 'number' && os[k] >= ns[k])) say(`its ${k} raised to ${ns[k]}${typeof os[k] === 'number' ? ` from ${os[k]}` : ''}`);
    }
    for (const k of ['maxLength', 'maxItems', 'maxProperties', 'maximum', 'exclusiveMaximum']) {
      if (typeof ns[k] === 'number' && !(typeof os[k] === 'number' && os[k] <= ns[k])) say(`its ${k} lowered to ${ns[k]}${typeof os[k] === 'number' ? ` from ${os[k]}` : ''}`);
    }
    if (ns.multipleOf !== undefined && ns.multipleOf !== os.multipleOf) say(`its multipleOf is ${said(ns.multipleOf)} now`);
    if (ns.uniqueItems === true && os.uniqueItems !== true) say('its items must differ now');
    // An object's properties.
    const required = new Set((os.required as string[] | undefined) ?? []);
    for (const r of (ns.required as string[] | undefined) ?? []) if (!required.has(r)) say(`"${r}" is required now`);
    const op = (os.properties ?? {}) as Record<string, unknown>;
    const np = (ns.properties ?? {}) as Record<string, unknown>;
    const oAdd = os.additionalProperties ?? true;
    const nAdd = ns.additionalProperties ?? true;
    for (const [k, s] of Object.entries(np)) walk(k in op ? op[k] : oAdd, s, `${at}/properties/${k}`, into, depth + 1);
    for (const [k, s] of Object.entries(op)) if (!(k in np)) walk(s, nAdd, `${at}/properties/${k}`, into, depth + 1);
    if (ns.additionalProperties !== undefined) walk(oAdd, nAdd, `${at}/additionalProperties`, into, depth + 1);
    // A property's name is a string whatever its schema says.
    if (ns.propertyNames !== undefined) walk(os.propertyNames ?? { type: 'string' }, ns.propertyNames, `${at}/propertyNames`, into, depth + 1);
    if (ns.items !== undefined) walk(os.items ?? true, ns.items, `${at}/items`, into, depth + 1);
    // Its ways of being taken: each of the old's taken by one of the new's.
    for (const k of ['anyOf', 'oneOf'] as const) {
      const branches = ns[k];
      if (!Array.isArray(branches)) continue;
      const olds = Array.isArray(os[k]) ? (os[k] as unknown[]) : [Object.fromEntries(Object.entries(os).filter(([key]) => key !== 'anyOf' && key !== 'oneOf'))];
      olds.forEach((ob, i) => {
        if (!branches.some((nb) => { const found: { at: string; why: string }[] = []; walk(ob, nb, '', found, depth + 1); return !found.length; })) say(`its ${k}'s ${Array.isArray(os[k]) ? `way ${i + 1} (${said(ob)})` : 'old value'} is no longer taken by any of the new's`);
      });
    }
    if (Array.isArray(ns.allOf)) (ns.allOf as unknown[]).forEach((s, i) => walk(os, s, `${at}/allOf/${i}`, into, depth + 1));
    // What it refuses: each of the new's refusals one the old made too.
    if (ns.not !== undefined && said(ns.not) !== said(os.not)) {
      const refusals = (s: unknown) => (s && typeof s === 'object' && Array.isArray((s as { anyOf?: unknown }).anyOf) ? ((s as { anyOf: unknown[] }).anyOf) : s === undefined ? [] : [s]);
      const before = refusals(os.not).map(said);
      for (const r of refusals(ns.not)) if (!before.includes(said(r))) say(`it refuses ${said(r)} now`);
    }
    for (const k of Object.keys(ns)) if (!SCHEMA_WORDS.has(k) && !SCHEMA_READ.has(k) && said(ns[k]) !== said(os[k])) say(`its "${k}" changed, which this check does not read: compare it by hand`);
  };
  walk(was, now, '', out, 0);
  return out;
}

/**
 * Where the manifest's schema in `newDir` refuses what the one in `oldDir` took (1000 K10): each name `may` took and
 * takes no more, then the rest of its schema (narrowedFrom); none where either has no schema kept.
 */
export function manifestNarrowed(oldDir: string, newDir: string): Break[] {
  const [was, now] = [oldDir, newDir].map((d) => (existsSync(join(d, MANIFEST_KEPT)) ? (JSON.parse(readFileSync(join(d, MANIFEST_KEPT), 'utf8')) as JsonSchema) : null));
  if (!was || !now) return [];
  const mayOf = (s: JsonSchema) => {
    const items = typeof s === 'object' ? ((s.properties as { may?: { items?: { enum?: unknown[] } } } | undefined)?.may?.items) : undefined;
    return Array.isArray(items?.enum) ? (items.enum.filter((e) => typeof e === 'string') as string[]) : null;
  };
  const [mayWas, mayNow] = [mayOf(was), mayOf(now)];
  const gone = mayWas && mayNow ? mayWas.filter((m) => !mayNow.includes(m)) : [];
  const out: Break[] = gone.map((m) => ({ kit: MANIFEST_KIT, what: `manifest: may "${m}"`, why: `a manifest whose "may" says "${m}" would be refused: a name "may" took stays (what it allowed may be allowed by a newer name too)` }));
  for (const n of narrowedFrom(was, now)) {
    if (gone.length && n.at === '/properties/may/items') continue;
    out.push({ kit: MANIFEST_KIT, what: `manifest: ${n.at}`, why: `a manifest the last release took may be refused: ${n.why}` });
  }
  return out;
}

/** A `@since` as the kits write it: a point (or a kit's bare tag), then its version (`@since page 5.1`, `@since 4.5`). */
const SINCE = /@since\s+(?:([A-Za-z][\w.-]*)\s+)?(\d+)\.(\d+)/g;
/** The point a kit's bare `@since <major>.<minor>` names, as kuraa-component check reads it (its sources.ts' BARE_SINCE). */
const BARE_SINCE: { readonly [kit: string]: string } = { 'format-kit': 'kuraa.format' };

/**
 * Each `@since` in a folder of declarations whose point's table (kits.json) is older than it (1000 K10): a member said
 * to come at a version its point does not have yet, which `kuraa-component check` then asks a component to name, and
 * no Kuraa serves. A tag naming a point by its whole id or its core name (`page` for `kuraa.page`), or a kit's bare
 * one; one naming no point of the tables (a package's version, `@since feature-kit 5.0`) is not a point's, and is let be.
 */
export function sinceAhead(dir: string, kits: KitsRecord): Break[] {
  const newest: { [point: string]: PointVersion } = {};
  for (const record of Object.values(kits)) Object.assign(newest, record.points);
  const known = (name: string) => newest[name] !== undefined || Object.values(kits).some((k) => k.served[name]);
  const out: Break[] = [];
  for (const kit of KITS) {
    for (const [file, text] of filesOf(join(dir, kit))) {
      if (!file.endsWith('.d.ts')) continue;
      for (const m of text.matchAll(SINCE)) {
        const point = m[1] ? (known(m[1]) ? m[1] : known(`kuraa.${m[1]}`) ? `kuraa.${m[1]}` : null) : BARE_SINCE[kit] ?? null;
        const table = point ? newest[point] : undefined;
        if (!point || !table) continue;
        const said = { major: Number(m[2]), minor: Number(m[3]) };
        const now = versionParts(table);
        if (said.major < now.major || (said.major === now.major && said.minor <= now.minor)) continue;
        const line = text.slice(0, m.index).split('\n').length;
        out.push({ kit, what: `${kit}/${file}:${line}: @since ${point} ${said.major}.${said.minor}`, why: `its point's table says ${point} ${table}: a member marked newer than its point is asked for by kuraa-component check where no Kuraa serves it (raise the point's minor in its points.ts with it, or mend the tag)` });
      }
    }
  }
  return out;
}

/** The breaks said in lines for people. */
export const said = (breaks: Break[]): string => breaks.map((b) => `  ${b.what}: ${b.why}`).join('\n');

async function main(args: string[]): Promise<number> {
  const strict = args.includes('--strict');
  const committed = join(ROOT, DECLARATIONS);
  const work = mkdtempSync(join(tmpdir(), 'kuraa-compat-run-'));
  try {
    if (args.includes('--write')) {
      await writeDeclarations(committed);
      console.log(`compat: ${DECLARATIONS}/ written from the kits now`);
      return 0;
    }
    let oldDir: string;
    let newDir: string;
    let against: string;
    let packages: { old: KitPackages; new: KitPackages };
    const release = args.indexOf('--release');
    if (release >= 0) {
      // pnpm release's: both as git has them.
      const [last, commit] = [args[release + 1], args[release + 2]];
      if (!last || !commit) throw new Error('--release <the last release> <the commit to release>');
      newDir = join(work, 'new');
      if (!declarationsAt(commit, newDir)) {
        console.log(`compat: ${commit} has no ${DECLARATIONS}/: nothing to compare`);
        return 0;
      }
      oldDir = join(work, 'old');
      against = declarationsAt(last, oldDir) ? last : baselineRev() ?? commit;
      if (against !== last && !declarationsAt(against, oldDir)) return 0;
      packages = { old: packagesAt(against), new: packagesAt(commit) };
    } else {
      // The kits now, and the committed declarations the same as them.
      newDir = join(work, 'new');
      await writeDeclarations(newDir);
      const stale = differences(committed, newDir);
      if (stale.length) {
        console.error(`compat: ${DECLARATIONS}/ is not the kits' declarations now (${stale.slice(0, 5).join(', ')}${stale.length > 5 ? ', …' : ''}): run pnpm compat --write, and commit it`);
        return 1;
      }
      const given = args.indexOf('--against');
      against = given >= 0 ? args[given + 1]! : baselineRev() ?? '';
      oldDir = join(work, 'old');
      if (!against || !declarationsAt(against, oldDir)) {
        console.log(`compat: no baseline yet (no release, nor any commit, has ${DECLARATIONS}/): the kits' declarations now are the first`);
        return 0;
      }
      packages = { old: packagesAt(against), new: packagesNow() };
    }
    const { refused, told } = compare(oldDir, newDir, { strict, packages });
    if (told.length) console.log(`compat: against ${against}, told (${told.length}):\n${said(told)}`);
    if (refused.length) {
      console.error(`compat: against ${against}, these break an old component (0434 §7): a point's change that breaks is a major, with its old declarations kept beside the new and a translation (0434 §2, §4):\n${said(refused)}`);
      return 1;
    }
    console.log(`compat: the kits' declarations fit ${/^[0-9a-f]{40}$/.test(against) ? against.slice(0, 8) : against}'s`);
    return 0;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await main(process.argv.slice(2));
