// Kuraa's own manifests' "may" (0417 §9), written from what each component's code uses: the kits' members that say
// what a component must be allowed to do (`@may` in feature-kit), read as `kuraa-component check` reads them
// (component-test's pointsUsed). packages/component-test/test/versions.test.ts fails while one says more or less.
// Each manifest is also checked as the host checks it (manifestProblem): one it would refuse fails here, in lint, and
// not first in the browsers' server as it starts (a description over 300 characters did, on v0.27.0's candidate).
//
//   pnpm exec tsx scripts/may-lists.ts           write them
//   pnpm exec tsx scripts/may-lists.ts --check   only say which differ
import console from 'node:console';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import ts from 'typescript';
import { pointsUsed, sourceFiles, vueAwareHost } from '../packages/component-test/src/sources.js';
import { MAY, manifestProblem } from '../packages/host/src/manifest-schema.js';

const ROOT = resolve(import.meta.dirname, '..');
const check = process.argv.includes('--check');

const packages = readdirSync(join(ROOT, 'packages'))
  .map((d) => join(ROOT, 'packages', d))
  .filter((d) => existsSync(join(d, 'package.json')))
  .map((dir) => ({ dir, file: join(dir, 'package.json'), pkg: JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { name: string; kuraa?: { may?: string[] } } }))
  .filter((x) => x.pkg.kuraa !== undefined);
const files = new Map(packages.map((x) => [x.dir, sourceFiles(x.dir)]));
const config = ts.readConfigFile(join(ROOT, 'tsconfig.json'), ts.sys.readFile).config as { compilerOptions: object };
const options = { ...ts.convertCompilerOptionsFromJson(config.compilerOptions, ROOT).options, noEmit: true };
const program = ts.createProgram({ rootNames: [...files.values()].flat(), options, host: vueAwareHost(options) });

/** The manifest's text with its "may" as given (none: taken out), the rest as it was written. */
function withMay(text: string, may: string[]): string {
  const line = may.length ? `"may": [${may.map((m) => JSON.stringify(m)).join(', ')}]` : null;
  const had = /\n(\s*)"may": \[[^\]]*\](,?)/.exec(text);
  if (had) {
    if (line) return text.replace(had[0], `\n${had[1]}${line}${had[2]}`);
    // Taken out, and the comma before it where it was the last.
    const before = text.slice(0, had.index);
    return (had[2] ? before : before.replace(/,\s*$/, '')) + text.slice(had.index + had[0].length);
  }
  if (!line) return text;
  // At the end of the kuraa object: its closing brace found by counting.
  const start = text.indexOf('"kuraa": {');
  let depth = 0;
  let end = -1;
  for (let i = text.indexOf('{', start); i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) {
      end = i;
      break;
    }
  }
  const before = text.slice(0, end).replace(/\s*$/, '');
  const indent = /\n(\s*)"[^"]+":[^\n]*$/.exec(before)?.[1] ?? '    ';
  return `${before},\n${indent}${line}\n${text.slice(text.lastIndexOf('\n', end) + 1)}`;
}

let differ = 0;
for (const x of packages) {
  const problem = manifestProblem(x.pkg.kuraa, x.pkg.name);
  if (problem) {
    differ++;
    console.log(`${x.pkg.name}: the host refuses its manifest: ${problem}`);
  }
  const used = pointsUsed(program, files.get(x.dir)!);
  const may = MAY.filter((m) => m in used.may);
  const said = x.pkg.kuraa!.may ?? [];
  if (said.length === may.length && said.every((m, i) => m === may[i])) continue;
  differ++;
  console.log(`${x.pkg.name}: "may" ${JSON.stringify(said)} → ${JSON.stringify(may)}`);
  if (check) continue;
  const text = readFileSync(x.file, 'utf8');
  const next = withMay(text, may);
  JSON.parse(next);
  writeFileSync(x.file, next);
}
if (check && differ) process.exitCode = 1;
