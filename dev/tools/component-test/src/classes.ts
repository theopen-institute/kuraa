// A component's class names kept apart from everyone else's (0426 §3, Q4): the page's classes are one namespace, so
// every class a component draws starts with its id and `-` (`sidebar-header`; `acme-wordcloud-cloud` for
// `acme.wordcloud`), and every selector in its `styles` names one of its own, so that its look reaches nothing but what
// it draws (a bare `button {}`, or `.ProseMirror p` not under a class of its own, would restyle the app). The theme's
// variables and feature-ui's common classes (COMMON_CLASSES, 0426 H1) are free to use.
//
// Read from what it built: its page part is started with the fakes (fakePageContext), as the page starts it, given the
// services its manifest names (the core's faked, any other none), and its `styles` parsed with PostCSS's selector
// parser; the class names its bundle draws are read from Vue's compiled templates (their static `class` strings, and
// the strings and keys given to `normalizeClass`). A name made at run time (`${kind}-row`) is left to review.
//
// Vue's compiled templates are told apart in the bundle by the calls they make: Vue is shared, so a bundle imports it
// by name (`import { createElementVNode, normalizeClass } from "vue"`), and only what is given to those functions is a
// template's. A bundled library's own objects (Mermaid's `{ class: "actor" }`) never are, and a library's names are left
// to review, as names set by DOM code are. Read from the bundle, not from the component's .vue sources: what is checked
// is what is published, which need not carry its sources, built by whatever an author builds with.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runInThisContext } from 'node:vm';
import postcss from 'postcss';
import selectorParser from 'postcss-selector-parser';
import ts from 'typescript';
import * as kit from '@kuraa-writer/feature-kit';
import * as kitClient from '@kuraa-writer/page-kit';
import { isFormat } from '@kuraa-writer/format-kit';
import { fakeBlocks, fakeCode, fakeFormats, fakePageContext, fakeRunning } from '@kuraa-writer/component-fakes';
// The page's common classes (0426 H1), which any component may draw and use without its prefix: feature-ui's list, as
// the page's stylesheet has them.
import { COMMON_CLASSES } from '@kuraa-writer/feature-ui';
import { importsOf } from './imports.js';


/** A component's prefixes: its id's and those of the features it brings, each with `.` as `-`, and `-` after it. */
export function classPrefixes(m: { id: string; brings?: { features?: readonly string[] } }): string[] {
  return [...new Set([m.id, ...(m.brings?.features ?? [])].map((id) => `${id.replace(/\./g, '-')}-`))];
}

const ownBy = (prefixes: readonly string[]) => (name: string) => prefixes.some((p) => name.startsWith(p) && name.length > p.length);

/**
 * What is wrong with a component's `styles`, each in words: a selector that names none of its own classes (classes in a
 * pseudo-class's argument, as `:not(.x)` or `:has(.x)`, do not count: they do not keep the rule to its own elements).
 * Keyframes' steps are not selectors. A rule nested in another (CSS nesting) is read as under it, as the page reads it:
 * its selector is relative to its parent's, which is read itself.
 */
export function stylesProblems(css: string, prefixes: readonly string[]): string[] {
  const own = ownBy(prefixes);
  const problems: string[] = [];
  let root: postcss.Root;
  try {
    root = postcss.parse(css);
  } catch (e) {
    return [`its styles are not CSS that can be read: ${(e as Error).message}`];
  }
  root.walkRules((rule) => {
    for (let at = rule.parent as postcss.Node | undefined; at; at = at.parent as postcss.Node | undefined) if ((at.type === 'atrule' && /keyframes$/i.test((at as postcss.AtRule).name)) || at.type === 'rule') return;
    let parsed: selectorParser.Root;
    try {
      parsed = selectorParser().astSync(rule.selector);
    } catch {
      problems.push(`its styles' selector "${rule.selector}" cannot be read`);
      return;
    }
    for (const selector of parsed.nodes) {
      let named = false;
      selector.walkClasses((c) => {
        for (let p = c.parent; p && p !== selector; p = p.parent) if (p.type === 'pseudo') return;
        if (own(c.value)) named = true;
      });
      // A custom highlight of its own (`::highlight(read-aloud-word)`, 0790): named as its classes are, it paints only the
      // ranges the component itself registers under that name.
      selector.walkPseudos((p) => {
        if (p.value.toLowerCase() === '::highlight' && own(p.nodes.map(String).join('').trim())) named = true;
      });
      if (!named) problems.push(`its styles' selector "${selector.toString().trim()}" names none of its own classes (each starting "${prefixes[0]}"): it would style what others draw`);
    }
  });
  return problems;
}

/** A class name read from a bundle, and whether it is only its start (`conn-` of `conn-${state}`). */
export interface DrawnClass {
  name: string;
  partial: boolean;
}

/** Vue's functions that make an element or a component, its props their second argument. */
const VNODES = new Set(['createElementVNode', 'createElementBlock', 'createVNode', 'createBlock', 'h']);
/** Vue's functions that pass props on, each argument props. */
const PROPS = new Set(['mergeProps', 'normalizeProps', 'guardReactiveProps']);

/**
 * The class names a built module draws that can be read without running it: Vue's compiled templates', told by the
 * functions they call that the module imports from `vue` (a `class` property's string in the props given to
 * `createElementVNode` and its kin, as `{ class: "a b" }` or a hoisted `_hoisted_1`; the strings, keys and branches given
 * to `normalizeClass`; the `class` attributes of a static tree given to `createStaticVNode`), the head of a template
 * string where it has one. What a module draws without Vue's functions is not read.
 */
export function drawnClasses(text: string, file = 'module.js'): DrawnClass[] {
  const out: DrawnClass[] = [];
  const words = (s: string, partialEnd: boolean, partialStart: boolean) => {
    const parts = s.split(/\s+/);
    parts.forEach((w, i) => {
      if (!w) return;
      if (i === 0 && partialStart && !/^\s/.test(s)) return; // the end of a name made at run time
      out.push({ name: w, partial: partialEnd && i === parts.length - 1 && !/\s$/.test(s) });
    });
  };
  const from = (e: ts.Expression): void => {
    if (ts.isParenthesizedExpression(e)) return from(e.expression);
    if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) return words(e.text, false, false);
    if (ts.isTemplateExpression(e)) {
      words(e.head.text, true, false);
      e.templateSpans.forEach((span, i) => words(span.literal.text, i < e.templateSpans.length - 1, true));
      return;
    }
    if (ts.isArrayLiteralExpression(e)) return e.elements.forEach((x) => from(x as ts.Expression));
    if (ts.isObjectLiteralExpression(e)) {
      for (const p of e.properties) {
        if (!p.name) continue;
        if (ts.isStringLiteral(p.name) || ts.isIdentifier(p.name) || ts.isNoSubstitutionTemplateLiteral(p.name)) words(p.name.text, false, false);
        else if (ts.isComputedPropertyName(p.name)) from(p.name.expression);
      }
      return;
    }
    if (ts.isConditionalExpression(e)) return (from(e.whenTrue), from(e.whenFalse));
    if (ts.isBinaryExpression(e) && (e.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken || e.operatorToken.kind === ts.SyntaxKind.BarBarToken)) return from(e.right);
    // A call (`normalizeClass(…)`) is read where it is visited, below.
  };
  // A module that imports nothing of Vue's draws nothing this reads (a bundled library's chunk): not parsed.
  if (!pageImports(text, file).includes('vue')) return out;
  const source =ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
  // Vue's functions, by the names the module imports them as (`createElementVNode`, `normalizeClass as normalizeClass$1`,
  // or a namespace's members), and the module's variables, for the props Vue's compiler hoists (`_hoisted_1`).
  const fromVue = new Map<string, string>();
  const namespaces = new Set<string>();
  const variables = new Map<string, ts.Expression>();
  for (const s of source.statements) {
    if (ts.isImportDeclaration(s) && ts.isStringLiteral(s.moduleSpecifier) && s.moduleSpecifier.text === 'vue') {
      const b = s.importClause?.namedBindings;
      if (b && ts.isNamespaceImport(b)) namespaces.add(b.name.text);
      else if (b) for (const e of b.elements) fromVue.set(e.name.text, (e.propertyName ?? e.name).text);
    }
  }
  const declared = (n: ts.Node): void => {
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer && !variables.has(n.name.text)) variables.set(n.name.text, n.initializer);
    ts.forEachChild(n, declared);
  };
  if (fromVue.size || namespaces.size) declared(source);
  const vueFunction = (e: ts.Expression): string | null => {
    if (ts.isIdentifier(e)) return fromVue.get(e.text) ?? null;
    if (ts.isPropertyAccessExpression(e) && ts.isIdentifier(e.expression) && namespaces.has(e.expression.text)) return e.name.text;
    return null;
  };
  const hoistedRead = new Set<string>();
  const props = (e: ts.Expression | undefined): void => {
    if (!e) return;
    if (ts.isParenthesizedExpression(e)) return props(e.expression);
    if (ts.isObjectLiteralExpression(e)) {
      for (const p of e.properties) if (ts.isPropertyAssignment(p) && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) && p.name.text === 'class') from(p.initializer);
      return;
    }
    if (ts.isIdentifier(e) && variables.has(e.text) && !hoistedRead.has(e.text)) {
      hoistedRead.add(e.text);
      return props(variables.get(e.text));
    }
    if (ts.isCallExpression(e) && PROPS.has(vueFunction(e.expression) ?? '')) e.arguments.forEach(props);
  };
  const visit = (n: ts.Node): void => {
    if (ts.isCallExpression(n)) {
      const name = vueFunction(n.expression);
      if (name && VNODES.has(name)) props(n.arguments[1]);
      else if (name === 'normalizeClass') n.arguments.forEach(from);
      else if (name === 'createStaticVNode') {
        const html = n.arguments[0];
        if (html && (ts.isStringLiteral(html) || ts.isNoSubstitutionTemplateLiteral(html))) for (const m of html.text.matchAll(/\sclass="([^"]*)"/g)) words(m[1]!, false, false);
      }
    }
    ts.forEachChild(n, visit);
  };
  if (fromVue.size || namespaces.size) visit(source);
  return out;
}

/** A stand-in for a module the check cannot load in Node (a .vue file, a stylesheet, a library of the page's only). */
const STUB: unknown = new Proxy(function () {}, {
  get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : STUB),
  apply: () => STUB,
  construct: () => STUB as object,
});
const STUB_MODULE: unknown = new Proxy({}, { get: (_t, k) => (k === '__esModule' ? true : k === 'then' ? undefined : STUB), has: () => true });

/** The modules a page half's file imports (imports.ts), none where it cannot be read (importProblems says so). */
const pageImports = (text: string, file: string) => {
  try {
    return importsOf(text, { file });
  } catch {
    return [];
  }
};

/**
 * A built page half's module, run in Node: what the page shares given as this check's own feature-kit (the fakes'), or
 * as whatever Node finds by that name, and a stand-in for what it cannot load. Not the page: what it draws is not drawn,
 * only its module's top level and its part's function run. Where Node has no `document`, its modules find a stand-in
 * that answers anything and does nothing, as a library it carries may ask the page's as it loads (format-pandoc's
 * Markdown parser makes an element to read named characters with).
 */
async function loadPageModule(file: string): Promise<{ default?: unknown }> {
  const files: string[] = [];
  const bare = new Set<string>();
  const queue = [file];
  while (queue.length) {
    const f = queue.shift()!;
    if (files.includes(f) || !existsSync(f)) continue;
    files.push(f);
    for (const spec of pageImports(readFileSync(f, 'utf8'), f)) {
      if (spec.startsWith('.') || spec.startsWith('/')) queue.push(resolve(dirname(f), spec));
      else bare.add(spec);
    }
  }
  const modules = new Map<string, unknown>([
    ['@kuraa-writer/feature-kit', { __esModule: true, ...kit }],
    ['@kuraa-writer/page-kit', { __esModule: true, ...kitClient }],
  ]);
  for (const spec of bare) {
    if (modules.has(spec)) continue;
    if (/\.(vue|css)(\?|$)/.test(spec)) {
      modules.set(spec, STUB_MODULE);
      continue;
    }
    // As the page would give it: here, else from the component's own folder (its dependencies as installed there: another
    // component's contract, whose points its contributions name, 1000 K2), else a stub.
    let got: object | null = null;
    try {
      got = (await import(spec)) as object;
    } catch {
      try {
        got = (await import(pathToFileURL(createRequire(file).resolve(spec)).href)) as object;
      } catch { /* not installed there either */ }
    }
    modules.set(spec, got ? { __esModule: true, ...got } : STUB_MODULE);
  }
  const loaded = new Map<string, { exports: Record<string, unknown> }>();
  const load = (f: string): Record<string, unknown> => {
    const had = loaded.get(f);
    if (had) return had.exports;
    const module = { exports: {} as Record<string, unknown> };
    loaded.set(f, module);
    const code = ts.transpileModule(readFileSync(f, 'utf8').replace(/\bimport\.meta\b/g, '__kuraa_import_meta'), {
      fileName: f,
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText;
    const run = runInThisContext(`(function (require, module, exports, __kuraa_import_meta, document) {${code}\n})`, { filename: f }) as (...a: unknown[]) => void;
    const require = (spec: string) => (spec.startsWith('.') || spec.startsWith('/') ? load(resolve(dirname(f), spec)) : (modules.get(spec) ?? STUB_MODULE));
    run(require, module, module.exports, { url: pathToFileURL(f).href }, (globalThis as { document?: unknown }).document ?? STUB);
    return module.exports;
  };
  return load(file) as { default?: unknown };
}

/**
 * What is wrong with the class names a built component's page half draws and styles (`dir`, its folder; `m`, its
 * manifest), each in words: a class it draws that is neither its own nor a common one, and a selector of its `styles`
 * that names none of its own. Its page part is started with the fakes for its `styles`; a format's page half
 * (format-kit's `defineFormat`, 0428 §5) gives its `styles` as a member, read as they are.
 */
/** The core's services a part may ask for as it starts, faked as the check's fakes fake them (0426 §3). */
const CORE_FAKES: { [name: string]: () => object } = { 'kuraa.formats': fakeFormats, 'kuraa.blocks': fakeBlocks, 'kuraa.code': fakeCode, 'kuraa.running': fakeRunning };

/**
 * The services a page part is started with, read from what its manifest names (`requires`, `uses`): the core's faked,
 * any other none here now (null), as a part using what may be absent has to take. A name that is a point, not a
 * service, is never asked for.
 */
function namedServices(m: { requires?: { [name: string]: string }; uses?: { [name: string]: string } }): { [name: string]: object | null } {
  const out: { [name: string]: object | null } = {};
  for (const name of [...Object.keys(m.requires ?? {}), ...Object.keys(m.uses ?? {})]) out[name] = CORE_FAKES[name]?.() ?? null;
  return out;
}

export async function classProblems(dir: string, m: { id: string; page?: string; brings?: { features?: readonly string[] }; requires?: { [name: string]: string }; uses?: { [name: string]: string } }): Promise<string[]> {
  if (!m.page) return [];
  const at = resolve(dir);
  const entry = resolve(at, m.page);
  if (!existsSync(entry)) return [];
  const prefixes = classPrefixes(m);
  const own = ownBy(prefixes);
  const common = new Set(COMMON_CLASSES);
  const problems: string[] = [];
  // What it draws, read from each file of its page half.
  const said = new Set<string>();
  const queue = [entry];
  const seen = new Set<string>();
  while (queue.length) {
    const f = queue.shift()!;
    if (seen.has(f) || !existsSync(f)) continue;
    seen.add(f);
    const text = readFileSync(f, 'utf8');
    for (const spec of pageImports(text, f)) if (spec.startsWith('.')) queue.push(resolve(dirname(f), spec));
    for (const c of drawnClasses(text, f)) {
      const fine = c.partial ? prefixes.some((p) => c.name.startsWith(p) || p.startsWith(c.name)) : own(c.name) || common.has(c.name);
      if (fine || said.has(c.name)) continue;
      said.add(c.name);
      problems.push(`its page half (${relative(at, f)}) draws the class "${c.name}${c.partial ? '…' : ''}", which does not start with "${prefixes[0]}"${c.partial ? '' : ', nor is it one of feature-ui’s common classes'}`);
    }
  }
  // What it styles: its part started with the fakes, its `styles` read.
  let mod: { default?: unknown };
  try {
    mod = await loadPageModule(entry);
  } catch (e) {
    return [...problems, `its page half could not be run to read its styles: ${(e as Error).message}`];
  }
  const pages = (Array.isArray(mod.default) ? mod.default : [mod.default]).filter(kitClient.isPage);
  for (const page of pages) {
    const ctx = fakePageContext({ id: page.id, services: namedServices(m) });
    let styles: unknown;
    try {
      styles = ctx.start(page)?.styles;
    } catch (e) {
      problems.push(`its page part "${page.id}", started with the fakes (fakePageContext), threw: ${(e as Error).message}; its styles were not read`);
      continue;
    } finally {
      try {
        ctx.stop();
      } catch { /* its close is its own */ }
    }
    if (typeof styles === 'string') problems.push(...stylesProblems(styles, prefixes));
  }
  // A format's page half: its look a member (0428 §5), each selector under one of its own classes as a part's.
  for (const format of (Array.isArray(mod.default) ? mod.default : [mod.default]).filter(isFormat)) {
    if (typeof format.styles === 'string') problems.push(...stylesProblems(format.styles, prefixes));
  }
  return problems;
}
