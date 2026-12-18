// A sealed component's files that each of its halves reaches (0426 §3), for the lint (eslint.config.js), which holds a
// file only its page half reaches to what the page shares, one only its host half reaches to what the host shares, and
// any other to both. Reached is what the built half runs: a file it imports, as the build keeps it.
//
// A type's import reaches nothing (the build drops it): `import type …` and `export type … from`. So a page half may
// take a type from the host's module without being held to the host's modules. An import whose every member is a type
// written inline (`import { type X } from`) is dropped in a .vue file, whose compiler removes it, but not in a .ts file:
// the repository's `verbatimModuleSyntax` keeps it as `import {} from`, and the built half runs that module.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import ts from 'typescript';

/** The relative modules a file's source imports in a way that reaches them, each once. */
export function reachingImports(text, file) {
  const out = new Set();
  const vue = file.endsWith('.vue');
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false, ts.ScriptKind.TS);
  const typeOnly = (s) => {
    if (ts.isImportDeclaration(s)) {
      const c = s.importClause;
      if (!c) return false;
      if (c.isTypeOnly) return true;
      const b = c.namedBindings;
      return vue && !c.name && !!b && ts.isNamedImports(b) && b.elements.length > 0 && b.elements.every((e) => e.isTypeOnly);
    }
    return s.isTypeOnly;
  };
  const visit = (n) => {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) {
      if (!typeOnly(n)) out.add(n.moduleSpecifier.text);
    } else if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0])) {
      out.add(n.arguments[0].text);
    } else if (ts.isImportTypeNode(n)) {
      return; // `typeof import('./x')`: a type
    }
    ts.forEachChild(n, visit);
  };
  visit(source);
  return [...out].filter((spec) => spec.startsWith('.'));
}

/** A component's files that one of its halves reaches from its entry by relative imports (a .vue file's by its scripts). */
export function reachedFrom(dir, entry) {
  const out = new Set();
  const queue = [resolve(dir, entry)];
  while (queue.length) {
    const file = queue.pop();
    if (out.has(file) || !existsSync(file)) continue;
    out.add(file);
    let text = readFileSync(file, 'utf8');
    if (file.endsWith('.vue')) text = [...text.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
    for (const spec of reachingImports(text, file)) {
      const base = resolve(dirname(file), spec.replace(/\?.*$/, ''));
      const found = [base, base.replace(/\.js$/, '.ts'), `${base}.ts`, join(base, 'index.ts')].find((p) => /\.(ts|vue)$/.test(p) && existsSync(p));
      if (found) queue.push(found);
    }
  }
  return out;
}
