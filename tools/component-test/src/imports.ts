// What a built module imports (0403 step 6, 0426 §3), as the page and the host load it: its ES module imports, static
// (`import`, `export … from`) and dynamic by a literal string (`import("x")`), read with es-module-lexer, the lexer Vite
// reads modules with. Not every string that looks like a module's name: a bundled dependency's guarded CommonJS or AMD
// (`typeof require == "function" && require("util")`, `define(["layout-base"], …)` in a UMD wrapper) and a worker's file
// are not imports of the module, and the page never resolves them.
//
// A host half runs in Node (or Bare), where a `require` of a name is resolved from its folder as an import is: there its
// `require("x")` with a literal string counts too, as a bundler leaves it (`require`, or the `__require` that Vite's and
// esbuild's builds make with createRequire), read from TypeScript's syntax tree.
import { initSync, parse } from 'es-module-lexer';
import ts from 'typescript';

initSync();

/** es-module-lexer's kind of `import.meta`, which imports nothing. */
const IMPORT_META = 3;

/**
 * The modules a built module imports, each once: its ES module imports (and, with `require`, its `require` calls by a
 * literal string). A module that cannot be read as JavaScript throws.
 */
export function importsOf(text: string, o: { require?: boolean; file?: string } = {}): string[] {
  const out = new Set<string>();
  const [imports] = parse(text, o.file);
  for (const i of imports) if (i.t !== IMPORT_META && i.n !== undefined) out.add(i.n);
  if (o.require && /require\s*\(/.test(text)) for (const spec of requiresOf(text, o.file)) out.add(spec);
  return [...out];
}

/** The names a module gives `require` (or a bundler's `__require`) as a literal string. */
function requiresOf(text: string, file = 'module.js'): string[] {
  const out: string[] = [];
  const visit = (n: ts.Node): void => {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && (n.expression.text === 'require' || n.expression.text === '__require') && n.arguments.length === 1) {
      const a = n.arguments[0]!;
      if (ts.isStringLiteral(a) || ts.isNoSubstitutionTemplateLiteral(a)) out.push(a.text);
    }
    ts.forEachChild(n, visit);
  };
  visit(ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS));
  return out;
}
