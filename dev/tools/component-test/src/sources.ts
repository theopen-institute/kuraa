// A component's versions from its sources (0403, step 6): which of Kuraa's points its code uses, and at which minor,
// read with TypeScript's own checker, so that its manifest need not be kept by hand.
//
// Each member a kit adds within a major is marked `@since`: `@since platform.notify 1.1`, `@since page 5.1`
// (a point named, `kuraa.` left out where it is the core's), or a bare `@since 4.13`, which is the kit's own point
// (format-kit's kuraa.format; every other kit's name their point, and run-kit's bare ones are its base's, no point). The
// editor's contract (@kuraa-writer/editor) marks its points' members so too, and so may a component's /contract, its
// own points' (`@since acme.shapes 1.0`), at the version its manifest provides. A tag of an
// older major than the point's is all there in its .0, and asks for nothing. The code's use of a member is any name
// that is the member (a function called, a type written, a property read) or that gives it (a property of an object
// written where a kit's type is asked for: a feature's `person`).
//
// Whether a component runs is said by these points alone, never by a kit's version (0434 §3): what it uses is checked
// against the versions its manifest names, whatever kit it came from.
//
// Besides, the services it asks for by name (`ctx.service(RUNS_SERVICE)`, `ctx.platform('menuBar')`), each a point
// (0403, step 3): the host refuses one its manifest does not name, and gives a platform service only at the version it
// names (step 5).
//
// Read from its .ts files and its .vue files' scripts (each read as a .ts file of its own, the rest of the file blank
// lines, with Vue's macros); what a .vue file's template does is not seen.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import ts from 'typescript';
import { namedAs, retiredInto, serves, versionParts, type AnyTranslation, type PointVersion, type ServedPoints } from '@kuraa-writer/feature-kit';
import { POINTS as EDITOR_OWN_POINTS } from '@kuraa-writer/editor/contract';
import { KITS, KITS_POINTS, KITS_SERVED, KITS_TRANSLATIONS } from './kits.js';

/**
 * Every point the kits describe, at the version this Kuraa has; and the editor component's own (0423 step 4:
 * `editor.plugins`, the bands, `editor.embed`), provided by its manifest, their versions in its contract's `POINTS`.
 */
const POINTS: { readonly [point: string]: PointVersion } = { ...KITS_POINTS, ...EDITOR_OWN_POINTS };

/** The older majors still served (0434 §2): a tag naming one is a member of that major's declarations. */
const SERVED: ServedPoints = KITS_SERVED;

/**
 * The tables these checks read points by: every point at its newest version, and the older majors still served. The
 * kits' (and the editor's), where unsaid; a test gives its own.
 */
export interface PointTables {
  points: { readonly [point: string]: PointVersion };
  served: ServedPoints;
  /** The translations, for the points an older major named left members to (0434 §5): none where unsaid. */
  translations?: readonly AnyTranslation[];
}
const TABLES: PointTables = { points: POINTS, served: SERVED, translations: KITS_TRANSLATIONS };

/**
 * The point a kit's bare `@since` is of, by the kit's package; null where its bare tags are of no point. Every kit's
 * tags name their point (`@since page 5.1`, `@since platform.notify 1.1`; a point's .0 members carry none), but
 * format-kit's, whose bare ones are `kuraa.format`'s.
 */
const BARE_SINCE: { readonly [kit: string]: string | null } = {
  ...Object.fromEntries(KITS.map((k) => [k, null])),
  '@kuraa-writer/format-kit': 'kuraa.format',
  // The editor's points (0417 §1): each tag names its point (`@since editor.plugins 1.0`); their versions in its
  // contract's `POINTS` (the editor component's own, 0423 step 4) and page-kit's (`editor.footer`, `shown.*`).
  '@kuraa-writer/editor': null,
};

/**
 * The kits whose contexts give services by name (`ctx.service`, `ctx.platform`): a host half's and a page half's; and a
 * format's page half's, its page members' (format-kit's `FormatPageContext`) and its editor module's (prosemirror-kit's
 * `EditorContext`), `service` alone (0426 step 6).
 */
const CONTEXT_KITS = new Set(['@kuraa-writer/host-kit', '@kuraa-writer/page-kit', '@kuraa-writer/format-kit', '@kuraa-writer/prosemirror-kit']);

/**
 * The points the file types of data describe (a theme's file, a style's, a language pack's): code that writes one uses
 * their types without the host giving it anything for them, so its manifest need not name them.
 */
const DATA_POINTS = new Set(['kuraa.theme', 'kuraa.style', 'kuraa.export-style', 'kuraa.language']);

/** What a component's code uses of Kuraa's points. */
export interface PointsUsed {
  /**
   * Each point whose members of its newest major it uses, at the newest minor among them, and one member that asks for
   * it (where).
   */
  since: { [point: string]: { version: PointVersion; member: string; at: string } };
  /**
   * Each point whose members of an older major still served it uses (0434 §2: the old declarations beside the new, each
   * member tagged with its major), by that major, at the newest minor among them.
   */
  older?: { [point: string]: { [major: string]: { version: PointVersion; member: string; at: string } } };
  /** The services it asks for by name, each as its point (`kuraa.runs`, `platform.menuBar`), and where. */
  asked: { [point: string]: string };
  /** Whether it asks for a service by a name that is not known as it is written (not a constant). */
  askedUnknown: boolean;
  /**
   * What it may do (0417 §9), by the kits' members it uses that say so (`@may`): each entry, and one use (where).
   * `network` too where it reaches the network past the host (`platform`): the platform's `fetch` (the global one, or
   * `globalThis.fetch`), or a module of Node's that opens connections (`node:http`, `node:net`, …).
   */
  may: { [entry: string]: { member: string; at: string; platform?: true } };
}

/** Node's modules that open connections, and the one library of fetch's: a component importing one reaches the network past the host. */
const NETWORK_MODULES = new Set(['http', 'https', 'http2', 'net', 'tls', 'dgram', 'undici'].flatMap((m) => [m, `node:${m}`]));
/** The platform's ways to the network, as globals. */
const NETWORK_GLOBALS = new Set(['fetch', 'WebSocket', 'EventSource', 'XMLHttpRequest']);

/** Whether a declaration is the platform's (TypeScript's own libraries, Node's types, undici's): not a component's or a kit's. */
const platformDeclared = (program: ts.Program, decl: ts.Declaration) => {
  const sf = decl.getSourceFile();
  return program.isSourceFileDefaultLibrary(sf) || /[\\/]node_modules[\\/](?:@types[\\/]node|undici-types)[\\/]/.test(sf.fileName);
};

/** Whether a node is inside a type (`typeof fetch`, `Parameters<typeof fetch>`): naming the platform's fetch there reaches nothing. */
const inType = (node: ts.Node) => {
  for (let at: ts.Node | undefined = node.parent; at && !ts.isStatement(at); at = at.parent) if (ts.isTypeNode(at)) return true;
  return false;
};

/**
 * What a kit's member says a component must be allowed to do (`@may workspace.edit`), and what instead where its
 * second argument is null (`@may workspace.edit; null: workspace.delete`: `write(path, null)` deletes).
 */
function mayOf(decl: ts.Declaration): { entry: string; withNull?: string } | null {
  for (const tag of ts.getJSDocTags(decl)) {
    if (tag.tagName.text !== 'may') continue;
    const text = typeof tag.comment === 'string' ? tag.comment : ts.getTextOfJSDocComment(tag.comment) ?? '';
    const said = /^\s*([a-z][\w.-]*)(?:\s*;\s*null:\s*([a-z][\w.-]*))?/.exec(text);
    if (said) return { entry: said[1]!, ...(said[2] ? { withNull: said[2] } : {}) };
  }
  return null;
}

/**
 * What a name is called with as its second argument: `null` (`ctx.write(path, null)`), what may be null (a text that
 * is null at times, as the checker types it: `ctx.write(path, settingsOrNone)`), or neither (or it is not called).
 */
function secondArgument(checker: ts.TypeChecker, node: ts.Node): 'null' | 'maybe' | 'not' {
  const access = node.parent;
  const callee = ts.isPropertyAccessExpression(access) && access.name === node ? access : node;
  const call = callee.parent;
  if (!ts.isCallExpression(call) || call.expression !== callee) return 'not';
  const arg = call.arguments[1];
  if (!arg) return 'not';
  if (arg.kind === ts.SyntaxKind.NullKeyword) return 'null';
  const type = checker.getTypeAtLocation(arg);
  const nullable = (t: ts.Type) => !!(t.flags & (ts.TypeFlags.Null | ts.TypeFlags.Any | ts.TypeFlags.Unknown));
  return nullable(type) || (type.isUnion() && type.types.some(nullable)) ? 'maybe' : 'not';
}

/** A point named by a tag, among those known (`points`): itself, or the core's (`run.engines` → `kuraa.run.engines`). */
function pointNamed(name: string, points: { readonly [point: string]: PointVersion }): string | null {
  if (points[name]) return name;
  if (points[`kuraa.${name}`]) return `kuraa.${name}`;
  return null;
}

/** A package as these checks read it: its name, and the points its manifest provides (a component's own). */
interface PackageRead {
  name: string | null;
  provides: { readonly [point: string]: PointVersion };
}

const NO_PACKAGE: PackageRead = { name: null, provides: {} };

/** The package a file is of (the nearest package.json), each folder read once. */
function packageOf(cache: Map<string, PackageRead>, file: string): PackageRead {
  const seen: string[] = [];
  let dir = dirname(file);
  let read: PackageRead | undefined;
  for (;;) {
    read = cache.get(dir);
    if (read !== undefined) break;
    seen.push(dir);
    const pkg = join(dir, 'package.json');
    if (existsSync(pkg)) {
      try {
        const json = JSON.parse(readFileSync(pkg, 'utf8')) as { name?: string; kuraa?: { provides?: { [point: string]: string } } };
        const provides = Object.fromEntries(Object.entries(json.kuraa?.provides ?? {}).filter(([, v]) => /^\d+\.\d+$/.test(v))) as { [point: string]: PointVersion };
        read = { name: json.name ?? null, provides };
      } catch {
        read = NO_PACKAGE;
      }
      break;
    }
    const up = dirname(dir);
    if (up === dir) {
      read = NO_PACKAGE;
      break;
    }
    dir = up;
  }
  for (const d of seen) cache.set(d, read);
  return read;
}

/**
 * The point and version a declaration's `@since` asks for, if it asks for one known in the same major or an older one
 * still served (`older`): a kit's (`kit`, for its bare tags), or one of `points` (the kits', and a component's own where
 * the declaration is its).
 */
function sinceOf(decl: ts.Declaration, kit: string | null, points: { readonly [point: string]: PointVersion }, served: ServedPoints): { point: string; version: PointVersion; older: boolean } | null {
  let found: { point: string; version: PointVersion; older: boolean } | null = null;
  for (const tag of ts.getJSDocTags(decl)) {
    if (tag.tagName.text !== 'since') continue;
    const text = typeof tag.comment === 'string' ? tag.comment : ts.getTextOfJSDocComment(tag.comment) ?? '';
    const said = /^\s*(?:([A-Za-z][\w.-]*)\s+)?(\d+)\.(\d+)/.exec(text);
    if (!said) continue;
    // A retired point (0434 §5), served alone, its members those of its last major's declarations.
    const point = said[1] ? pointNamed(said[1], points) ?? (served[said[1]] ? said[1] : null) : kit ? BARE_SINCE[kit] ?? null : null;
    if (!point) continue;
    const newest = points[point];
    // An older major still served (0434 §2): a member of its declarations, beside the newest's. Any other older major's
    // members are all in the point's .0.
    const older = newest === undefined || Number(said[2]) !== versionParts(newest).major;
    if (older && !(served[point] ?? []).some((v) => versionParts(v).major === Number(said[2]))) continue;
    const version = `${said[2]}.${said[3]}` as PointVersion;
    if (!found || (found.older && !older) || (found.older === older && versionParts(version).minor > versionParts(found.version).minor)) found = { point, version, older };
  }
  return found;
}

/** The member a name gives, where it is a property written where a type is asked for (an object's, given to a kit). */
function contextualMember(checker: ts.TypeChecker, node: ts.Identifier): ts.Symbol | undefined {
  const parent = node.parent;
  const named = (ts.isPropertyAssignment(parent) || ts.isShorthandPropertyAssignment(parent) || ts.isMethodDeclaration(parent)) && parent.name === node;
  if (!named || !ts.isObjectLiteralExpression(parent.parent)) return undefined;
  // An optional parameter's (`o?: { editor?: EditorView }`): its type without the undefined.
  const type = checker.getContextualType(parent.parent);
  return type ? checker.getPropertyOfType(checker.getNonNullableType(type), node.text) : undefined;
}

/** A service's point by the name it is asked for by: a feature's (`library.references`), else the core's. */
const servicePoint = (name: string) => (name.includes('.') ? name : `kuraa.${name}`);

/**
 * What the code of these files uses of Kuraa's points, read with this program's checker (made over them, with the
 * kits they import).
 */
export function pointsUsed(program: ts.Program, files: readonly string[], tables: PointTables = TABLES): PointsUsed {
  const checker = program.getTypeChecker();
  const packages = new Map<string, PackageRead>();
  const used: PointsUsed = { since: {}, asked: {}, askedUnknown: false, may: {} };
  const where = (node: ts.Node) => {
    const sf = node.getSourceFile();
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart());
    return `${relative(program.getCurrentDirectory(), sf.fileName.replace(VUE_SCRIPT, '.vue'))}:${line + 1}`;
  };
  /** A kit's declaration (its package's name), or null. */
  const kitOf = (decl: ts.Declaration): string | null => {
    const { name } = packageOf(packages, decl.getSourceFile().fileName);
    return name && name in BARE_SINCE ? name : null;
  };
  /** A component's own points, where a declaration is of a component's package that provides some (its /contract). */
  const ownPoints = (decl: ts.Declaration): { readonly [point: string]: PointVersion } | null => {
    const { provides } = packageOf(packages, decl.getSourceFile().fileName);
    return Object.keys(provides).length ? provides : null;
  };
  const note = (symbol: ts.Symbol | undefined, node: ts.Node) => {
    if (!symbol) return;
    if (symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
    for (const decl of symbol.declarations ?? []) {
      const kit = kitOf(decl);
      const own = kit ? null : ownPoints(decl);
      if (!kit && !own) continue;
      const may = kit ? mayOf(decl) : null;
      if (may) {
        // Null deletes; what may be null both writes and deletes.
        const second = may.withNull ? secondArgument(checker, node) : 'not';
        const entries = second === 'null' ? [may.withNull!] : second === 'maybe' ? [may.entry, may.withNull!] : [may.entry];
        for (const entry of entries) used.may[entry] ??= { member: symbol.name, at: where(node) };
      }
      const since = sinceOf(decl, kit, own ? { ...tables.points, ...own } : tables.points, tables.served);
      if (!since) continue;
      if (since.older) {
        const major = String(versionParts(since.version).major);
        const byMajor = ((used.older ??= {})[since.point] ??= {});
        const was = byMajor[major];
        if (!was || versionParts(since.version).minor > versionParts(was.version).minor) byMajor[major] = { version: since.version, member: symbol.name, at: where(node) };
        continue;
      }
      const had = used.since[since.point];
      if (!had || versionParts(since.version).minor > versionParts(had.version).minor) {
        used.since[since.point] = { version: since.version, member: symbol.name, at: where(node) };
      }
    }
  };
  /**
   * A member, and the types its declared type names (`GitSite.credential?: CredentialDeclaration`): what is written
   * or read through it is of those types too, so a point a type is tagged with is used where the member is, though its
   * code writes no name of it (sync-git's `credential: { label, check }` is a `CredentialDeclaration`).
   */
  const noteMember = (symbol: ts.Symbol | undefined, node: ts.Node) => {
    note(symbol, node);
    if (!symbol) return;
    if (symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
    for (const decl of symbol.declarations ?? []) {
      if (!(ts.isPropertySignature(decl) || ts.isPropertyDeclaration(decl)) || !decl.type || !(kitOf(decl) || ownPoints(decl))) continue;
      const types = (t: ts.Node): void => {
        if (ts.isTypeReferenceNode(t)) note(checker.getSymbolAtLocation(t.typeName), node);
        ts.forEachChild(t, types);
      };
      types(decl.type);
    }
  };
  /**
   * The point a service point's token names (0468), read from its declaration (`servicePoint<T>('kuraa.runs', 1)`, or
   * the page's `coreServicePoint`), where its source is at hand; null where it is not (a kit's built declarations alone).
   */
  const tokenPoint = (arg: ts.Expression): string | null => {
    const at = ts.isPropertyAccessExpression(arg) ? arg.name : arg;
    let symbol = checker.getSymbolAtLocation(at);
    if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
    const decl = symbol?.valueDeclaration;
    const made = decl && ts.isVariableDeclaration(decl) ? decl.initializer : undefined;
    if (!made || !ts.isCallExpression(made)) return null;
    const callee = made.expression;
    const fn = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : '';
    const id = made.arguments[0];
    return (fn === 'servicePoint' || fn === 'coreServicePoint' || fn === 'serviceToken') && id && ts.isStringLiteralLike(id) ? id.text : null;
  };
  /** A call of a context's `service` or `platform` (a kit's, CONTEXT_KITS): the point asked for, where its name is known. */
  const asks = (call: ts.CallExpression) => {
    const callee = call.expression;
    if (!ts.isPropertyAccessExpression(callee)) return;
    const method = callee.name.text;
    if (method !== 'service' && method !== 'platform') return;
    const symbol = checker.getSymbolAtLocation(callee.name);
    if (!symbol?.declarations?.some((d) => CONTEXT_KITS.has(kitOf(d) ?? ''))) return;
    const arg = call.arguments[0];
    if (!arg) return;
    const type = checker.getTypeAtLocation(arg);
    // By its point's token (0468): the point its declaration makes (`servicePoint<T>('references.libraries', 1)`).
    const token = method === 'service' && !type.isStringLiteral() ? tokenPoint(arg) : null;
    if (!type.isStringLiteral() && token === null) {
      used.askedUnknown = true;
      return;
    }
    const point = token ?? (method === 'platform' ? `platform.${(type as ts.StringLiteralType).value}` : servicePoint((type as ts.StringLiteralType).value));
    used.asked[point] ??= where(call);
  };
  /** The platform's way to the network named (0417 §9): `network`, which the host cannot check there. */
  const pastHost = (member: string, node: ts.Node) => {
    used.may['network'] ??= { member, at: where(node), platform: true };
  };
  const platformNetwork = (node: ts.Identifier) => {
    if (!NETWORK_GLOBALS.has(node.text) || inType(node)) return;
    let symbol = checker.getSymbolAtLocation(node);
    if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
    const decls = symbol?.declarations ?? [];
    if (decls.length && decls.every((d) => platformDeclared(program, d))) pastHost(`the platform's ${node.text}`, node);
  };
  const visit = (node: ts.Node) => {
    if (ts.isIdentifier(node)) {
      noteMember(checker.getSymbolAtLocation(node), node);
      noteMember(contextualMember(checker, node), node);
      platformNetwork(node);
    } else if (ts.isCallExpression(node)) {
      asks(node);
    } else if (ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly && ts.isStringLiteral(node.moduleSpecifier) && NETWORK_MODULES.has(node.moduleSpecifier.text)) {
      pastHost(node.moduleSpecifier.text, node);
    }
    ts.forEachChild(node, visit);
  };
  for (const file of files) {
    const sf = program.getSourceFile(file);
    if (sf) visit(sf);
  }
  return used;
}

/** What a manifest names of points, as these checks read it. */
export interface NamedPoints {
  requires?: { readonly [point: string]: string };
  uses?: { readonly [point: string]: string };
  provides?: { readonly [point: string]: string };
  /** What it may do (0417 §9). */
  may?: readonly string[];
}

/**
 * Where a manifest says less than its code uses, each in words: a point named at an older minor than a member its code
 * uses, a point it uses but does not name (not a data file's), a service asked for by name that it does not name, and
 * a service it names (a platform service, a core one) that its code never asks for.
 */
export function versionProblems(m: NamedPoints, used: PointsUsed, tables: PointTables = TABLES): string[] {
  const problems: string[] = [];
  // As the page reads it: an older major named names the points its members left for (0434 §5, `kuraa.page` 5 names
  // `kuraa.drag`), as the page gives them.
  const served = { offered: tables.points, served: tables.served, translations: tables.translations ?? [] };
  const implied = namedAs(served, { ...m.uses, ...m.requires });
  const named = (point: string) => m.requires?.[point] ?? m.uses?.[point] ?? m.provides?.[point] ?? implied[point];
  const majorOf = (version: string) => Number(/^(\d+)\./.exec(version)?.[1] ?? NaN);
  // What its code uses of each major: a member of a major its manifest does not name is no member of what the host
  // gives it (0434 §2: the old declarations beside the new, each served in its own major).
  const uses = [
    ...Object.entries(used.since),
    ...Object.entries(used.older ?? {}).flatMap(([point, byMajor]) => Object.values(byMajor).map((u): [string, typeof u] => [point, u])),
  ].sort(([a], [b]) => a.localeCompare(b));
  for (const [point, u] of uses) {
    const said = named(point);
    const field = m.requires?.[point] !== undefined ? 'requires' : 'uses';
    if (said === undefined) {
      if (!DATA_POINTS.has(point)) problems.push(`its code uses ${u.member} (${point} ${u.version}, ${u.at}), but its manifest names no ${point}: "requires" (or "uses", where it does without) { "${point}": "${u.version}" }`);
    } else if (/^\d+\.\d+$/.test(said) && majorOf(said) !== majorOf(u.version)) {
      problems.push(`its code uses ${u.member} (${point} ${u.version}, ${u.at}), a member of ${point} ${majorOf(u.version)}, but its manifest's "${field}" says ${point} ${said}: use ${point} ${majorOf(said)}'s members, or name the major it uses`);
    } else if (!(/^\d+\.\d+$/.test(said) && serves(said as PointVersion, u.version))) {
      problems.push(`its code uses ${u.member} (${point} ${u.version}, ${u.at}), but its manifest's "${field}" says ${point} ${said}: say "${u.version}"`);
    }
  }
  // A major the kits only serve (0434 §2): it runs, through a translation; the newest is what to build against.
  for (const [point, said] of Object.entries({ ...m.uses, ...m.requires }).sort(([a], [b]) => a.localeCompare(b))) {
    const newest = tables.points[point];
    if (newest && /^\d+\.\d+$/.test(said) && majorOf(said) < versionParts(newest).major && (tables.served[point] ?? []).some((v) => serves(v, said))) {
      problems.push(`its manifest names ${point} ${said}, a major this Kuraa serves only through a translation: build it against ${point} ${newest}, the newest`);
    }
    // A retired point (0434 §5): it runs, its contributions read as given to the points it went into.
    const into = newest === undefined ? retiredInto(served, point) : null;
    if (into && /^\d+\.\d+$/.test(said) && (tables.served[point] ?? []).some((v) => serves(v, said))) {
      problems.push(`its manifest names ${point} ${said}, a point this Kuraa serves only through a translation, split into ${into.join(', ')}: build it against those it gives to`);
    }
  }
  for (const [point, at] of Object.entries(used.asked).sort(([a], [b]) => a.localeCompare(b))) {
    if (named(point) === undefined) problems.push(`its code asks for the service ${point} (${at}), but its manifest names no ${point}: the host refuses it ("uses": { "${point}": "${POINTS[point] ?? '1.0'}" })`);
  }
  // What it may do (0417 §9): each entry its code needs, said; each it says that its code never needs, left out.
  const may = new Set(m.may ?? []);
  for (const [entry, u] of Object.entries(used.may).sort(([a], [b]) => a.localeCompare(b))) {
    if (may.has(entry)) continue;
    // The network past the host (0417 §9): said, though the host cannot refuse it there.
    if (u.platform) problems.push(`its code uses ${u.member} (${u.at}), which reaches the network: say "network" in its manifest's "may"; a feature's part reaches it through its context's fetch, which the host checks against its "hosts" (the platform's own it cannot see)`);
    else problems.push(`its code uses ${u.member} (${u.at}), which needs "${entry}" in its manifest's "may": the host refuses it otherwise`);
  }
  for (const entry of [...may].filter((e) => !(e in used.may)).sort()) problems.push(`its manifest's "may" says "${entry}", but its code never needs it: leave it out`);
  // A service named that the code never asks for: only where every service it asks for is known by name. One whose
  // newer members it uses on what another part handed it (a room the editor opened, 1000 M2) is named for them.
  if (!used.askedUnknown) {
    const services = (p: string) => p.startsWith('platform.') || HOST_SERVICES.has(p) || PAGE_SERVICES.has(p);
    for (const point of [...Object.keys(m.requires ?? {}), ...Object.keys(m.uses ?? {})].filter(services).sort()) {
      if (!(point in used.asked) && !(point in used.since)) problems.push(`its manifest names the service ${point}, but its code never asks for it: leave it out`);
    }
  }
  return problems;
}

/**
 * The core's services a host half asks for by name (`ctx.service`), so a manifest naming one its code never asks for
 * is told. Not the page's (`ctx.host`, CoreHost), which a page half reaches by a property, not a name. A document
 * type by its id is `kuraa.document-types` (0426 H6, apart from the page's `kuraa.formats` since 0434 §5).
 */
const HOST_SERVICES = new Set(['kuraa.linked-documents', 'kuraa.workspace-index', 'kuraa.runs', 'kuraa.rendered', 'kuraa.document-types', 'kuraa.workspaces']);

/**
 * The core's services a page half asks for by name (`ctx.service`), so a manifest naming one its code never asks for is
 * told: documents' rooms (0423 §4), whose `open` needs `workspace.live` in its `may` (read from its `@may`); what a
 * document's format does in an editor, and the blocks drawn in it (0423 step 2).
 */
const PAGE_SERVICES = new Set(['kuraa.rooms', 'kuraa.formats', 'kuraa.blocks']);

/**
 * A component's own sources: the .ts and .vue files under its folder's `src` (or the folder), not its tests or what it
 * built; a .vue file by the name its script is read as (`Panel.vue.ts`).
 */
export function sourceFiles(dir: string): string[] {
  const root = existsSync(join(dir, 'src')) ? join(dir, 'src') : dir;
  const out: string[] = [];
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === 'dist' || e.name === 'test' || e.name.startsWith('.')) continue;
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(m?ts|tsx)$/.test(e.name) && !/\.d\.ts$/.test(e.name) && !/\.test\.ts$/.test(e.name)) out.push(p);
      else if (e.name.endsWith('.vue')) out.push(`${p}.ts`);
    }
  };
  walk(root);
  return out.sort();
}

/** The options a component's program is made with: its tsconfig.json's, else what a bundled component needs. */
export function compilerOptions(dir: string): ts.CompilerOptions {
  const config = ts.findConfigFile(dir, ts.sys.fileExists, 'tsconfig.json');
  if (config && resolve(dirname(config)) === resolve(dir)) {
    const read = ts.readConfigFile(config, ts.sys.readFile);
    if (!read.error) return { ...ts.parseJsonConfigFileContent(read.config, ts.sys, dirname(config)).options, noEmit: true };
  }
  return {
    target: ts.ScriptTarget.ES2023,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    resolveJsonModule: true,
    allowJs: false,
    skipLibCheck: true,
    noEmit: true,
    types: [],
  };
}

/** A .vue file's script, by the name it is read as. */
const VUE_SCRIPT = /\.vue\.ts$/;

/** Vue's macros, which a `<script setup>` has without importing them. */
const VUE_MACROS = ['defineProps', 'defineEmits', 'defineModel', 'defineExpose', 'defineSlots', 'withDefaults'];

/**
 * A .vue file's scripts as TypeScript: every line outside its `<script>` blocks blank, so that its lines are where they
 * are in the file, and Vue's macros it uses declared at its end (where it does not import them).
 */
export function vueScript(text: string): string {
  const lines = text.split('\n');
  let inScript = false;
  const kept = lines.map((line) => {
    if (!inScript && /^\s*<script\b[^>]*>\s*$/.test(line)) {
      inScript = true;
      return '';
    }
    if (inScript && /^\s*<\/script>\s*$/.test(line)) {
      inScript = false;
      return '';
    }
    return inScript ? line : '';
  });
  const body = kept.join('\n');
  const imported = (name: string) => new RegExp(`import\\s*(?:type\\s*)?\\{[^}]*\\b${name}\\b[^}]*\\}\\s*from\\s*['"]vue['"]`).test(body);
  const macros = VUE_MACROS.filter((n) => new RegExp(`\\b${n}\\b`).test(body) && !imported(n));
  return macros.length ? `${body}\nimport { ${macros.join(', ')} } from 'vue';\n` : body;
}

/** A compiler host that reads a .vue file's script as `<file>.vue.ts`. */
export function vueAwareHost(options: ts.CompilerOptions): ts.CompilerHost {
  const host = ts.createCompilerHost(options, true);
  const vueFile = (name: string) => (VUE_SCRIPT.test(name) ? name.slice(0, -3) : null);
  const { fileExists, readFile, getSourceFile } = host;
  host.fileExists = (name) => {
    const vue = vueFile(name);
    return vue ? fileExists.call(host, vue) : fileExists.call(host, name);
  };
  host.readFile = (name) => {
    const vue = vueFile(name);
    if (!vue) return readFile.call(host, name);
    const text = readFile.call(host, vue);
    return text === undefined ? undefined : vueScript(text);
  };
  host.getSourceFile = (name, version, onError, create) => {
    const vue = vueFile(name);
    if (!vue) return getSourceFile.call(host, name, version, onError, create);
    const text = host.readFile(name);
    return text === undefined ? undefined : ts.createSourceFile(name, text, version, true, ts.ScriptKind.TS);
  };
  return host;
}

/** What is wrong with a component's manifest by its sources (`dir`, its folder): versions it says less than it uses. */
export function checkSources(dir: string, m: NamedPoints): string[] {
  const files = sourceFiles(dir);
  if (!files.length) return [];
  const options = compilerOptions(dir);
  const program = ts.createProgram({ rootNames: files, options, host: vueAwareHost(options) });
  return versionProblems(m, pointsUsed(program, files));
}
