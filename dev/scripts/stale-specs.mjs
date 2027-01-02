// node dev/scripts/stale-specs.mjs [--base <ref>] [--verbose]: the browser specs look for what the app still has (0472).
// `pnpm lint` runs it (dev/scripts/lint-made.mjs).
//
// A spec finds the app's parts by their test ids, their classes and their wording. A merge that renames one leaves each
// spec that reads the old name stale, and nothing but a browser run said so: on CI, at a release's candidate, hours
// later (most of what failed candidates 0.22.1 to 0.25.0). This reads every spec and helper in dev/tests/e2e for the names it
// looks for as plain strings, and says which the app no longer has:
//
//   test ids   getByTestId('x'), [data-testid="x"] in a locator, by their stem ('file:notes.md' is 'file'): defined in
//              the sources (data-testid="x", :data-testid="`x-${…}`", testid: 'x', … as dev/scripts/e2e-for.mjs reads
//              them; a template's start before ${…} takes any id it starts), named there at all, or defined by the spec
//              or its fixtures (a component of its own)
//   classes    locator('.x …'): named in the sources (a template's class, a style) or by the spec
//   wording    getByRole(…, { name: 'x' }), getByText, getByLabel, getByPlaceholder, getByTitle, hasText: 'x',
//              toHaveText('x'), toContainText('x'): against the change, not the whole repository, as most of what the
//              specs read is text they typed, or wording with their own values in it. What a change took out of the
//              sources (a string, a template's words between its ${…}, a template's text, an attribute) and is now
//              nowhere in them: a spec that still reads it, or wording made with it, is stale. The change: what this
//              checkout has (committed or not) since it left main (git merge-base main HEAD), or since --base <ref>, or
//              KURAA_STALE_SPECS_BASE (CI: what the push or pull request changed). With none (main itself, or no main
//              here), the wording is not checked.
//   its run    a spec is named by a project of playwright.config.ts (testMatch), or no run has it: three had been
//              written, and never run
//
// What it cannot tell, it passes over: a name made at run time, a regular expression, a name looked for to be gone
// (`.not.toHaveText`). A name it cannot find that is there all the same (made by a library, say) is said so in the spec,
// on its line or the line above: `// stale-specs: <name> is <where it comes from>`.
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { OWN_FOLDERS, PACKAGE_FOLDERS } from './package-folders.mjs';

const ROOT = process.env.KURAA_STALE_SPECS_ROOT ?? resolve(import.meta.dirname, '../..');
const E2E = 'dev/tests/e2e';
const args = process.argv.slice(2);
const verbose = args.includes('--verbose');
const baseArg = args.includes('--base') ? args[args.indexOf('--base') + 1] : process.env.KURAA_STALE_SPECS_BASE;

const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
const files = git('ls-files', '-z', '--cached', '--others', '--exclude-standard').split('\0').filter(Boolean);
const read = (f) => {
  try {
    return readFileSync(join(ROOT, f), 'utf8');
  } catch {
    return '';
  }
};

// The app's sources: the packages' (Kuraa's own, and the example component in dev/tests/fixtures/, 0839, 0884) and the apps', not their
// tests; the English pack among them. A folder of core/, contracts/, components/, tools/ (0844) or apps/ counts whole; one of dev/tests/fixtures/ only where it is a
// package (the corpus, a platform's ids are fixtures of another kind). What is no source is told within the package (a
// test's fixtures/ there).
const ROOTS = new RegExp(`^(${[...PACKAGE_FOLDERS, 'apps'].join('|')})/[^/]+/`);
const WHOLE = new Set([...OWN_FOLDERS, 'apps']);
const SOURCE = /\.(vue|ts|tsx|js|mjs|cjs|json|html|css|rs|swift)$/;
const NOT_SOURCE = /(^|\/)(test|tests|e2e|frozen|fixtures|dist|built|node_modules|target|gen)\/|\.(test|spec)\.ts$|\.d\.ts$|(^|\/)package\.json$/;
const isSource = (f) => {
  const at = ROOTS.exec(f);
  if (!at || !SOURCE.test(f) || NOT_SOURCE.test(f.slice(at[0].length))) return false;
  return WHOLE.has(at[1]) || existsSync(join(ROOT, at[0], 'package.json'));
};
const sources = files.filter(isSource);
// The specs and their helpers; and what they bring (fixtures: documents, components of their own).
const specFiles = files.filter((f) => f.startsWith(`${E2E}/`) && f.endsWith('.ts') && !f.startsWith(`${E2E}/fixtures/`));
const fixtures = files.filter((f) => f.startsWith(`${E2E}/fixtures/`) || f.startsWith('dev/tests/fixtures/') || /^(core|contracts|components|tools|apps)\/[^/]+\/test\/fixtures\//.test(f));

// --- String literals -------------------------------------------------------------------------------------------------

const unescape = (s) =>
  s.replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|.)/g, (_, e) => {
    if (e[0] === 'u') return String.fromCodePoint(parseInt(e.replace(/[u{}]/g, ''), 16));
    if (e[0] === 'x') return String.fromCharCode(parseInt(e.slice(1), 16));
    return { n: '\n', t: '\t', r: '' }[e] ?? e;
  });
/** The plain literal at the start of text (after spaces), or null: not one, or a template with ${…}. */
function literalAt(text) {
  const m = /^\s*(?:'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\$]|\\.|\$(?!\{))*)`)/s.exec(text);
  return m ? { value: unescape(m[1] ?? m[2] ?? m[3]), length: m[0].length } : null;
}
/** The plain literals an argument starts with: one, or a list's (toHaveText(['a', 'b'])). */
function literalsAt(text) {
  const one = literalAt(text);
  if (one) return [one];
  const list = /^\s*\[/.exec(text);
  if (!list) return [];
  const out = [];
  let at = list[0].length;
  for (let i = 0; i < 50; i++) {
    const l = literalAt(text.slice(at));
    if (!l) break;
    out.push({ value: l.value, length: at + l.length });
    at += l.length;
    const sep = /^\s*,/.exec(text.slice(at));
    if (!sep) break;
    at += sep[0].length;
  }
  return out;
}

const normalise = (s) =>
  s
    .replace(/&nbsp;|\u00a0/g, ' ')
    .replace(/&hellip;/g, '…')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&rsquo;|&#39;|&apos;/g, "'")
    .replace(/\\(['"`])/g, '$1')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .toLowerCase();
const letters = (s) => s.replace(/[^\p{L}]/gu, '').length;

// --- What the specs look for -----------------------------------------------------------------------------------------

const stem = (id) => id.split(/:|\$\{/)[0];
const lineOf = (text, index) => text.slice(0, index).split('\n').length;

/** What a spec file looks for ({ kind: 'id' | 'class' | 'words', name, line }), and where each name is written in it. */
function lookedFor(text) {
  const found = [];
  const spans = [];
  const add = (kind, name, index, length) => {
    found.push({ kind, name, line: lineOf(text, index) });
    spans.push([index, index + length]);
  };
  const negated = (index) => /\.not\.\s*$/.test(text.slice(Math.max(0, index - 12), index));
  // Looked for to be gone ('x')).toHaveCount(0), .not.…, .toBeHidden()): a name the app no longer has is right there.
  const absent = (after) => /^\s*\)\s*\)\s*\.(?:not\.|toHaveCount\(\s*0\s*\)|toBeHidden\()/.test(after);
  for (const m of text.matchAll(/getByTestId\(/g)) {
    const at = m.index + m[0].length;
    const l = literalAt(text.slice(at));
    if (l && stem(l.value) && !absent(text.slice(at + l.length, at + l.length + 60))) add('id', stem(l.value), at, l.length);
  }
  for (const re of [/\bgetBy(?:Text|Label|Placeholder|Title|AltText)\(/g, /\bhasText:/g, /\bto(?:Have|Contain)Text\(/g]) {
    for (const m of text.matchAll(re)) {
      if (negated(m.index)) continue;
      const at = m.index + m[0].length;
      for (const l of literalsAt(text.slice(at))) if (!absent(text.slice(at + l.length, at + l.length + 60))) add('words', l.value, at, l.length);
    }
  }
  for (const m of text.matchAll(/\bgetByRole\(\s*['"][\w-]+['"]\s*,\s*\{[^}]*?\bname:/g)) {
    const at = m.index + m[0].length;
    const l = literalAt(text.slice(at));
    if (l) add('words', l.value, at, l.length);
  }
  for (const m of text.matchAll(/\blocator\(/g)) {
    const at = m.index + m[0].length;
    const l = literalAt(text.slice(at));
    if (!l || /^(\/\/|xpath=|text=|internal:|#)/.test(l.value)) continue;
    for (const id of l.value.matchAll(/\[data-testid[\^$*~|]?=\\?["']?([^"'\]\\]+)/g)) if (stem(id[1])) add('id', stem(id[1]), at, l.length);
    // Classes: .name outside [...] and quotes.
    const bare = l.value.replace(/\[[^\]]*\]/g, ' ').replace(/(["']).*?\1/g, ' ');
    // td.x is a class as much as .x; 1.5 is not.
    for (const c of bare.matchAll(/(?<!\d)\.(-?[_a-zA-Z][\w-]*)/g)) add('class', c[1], at, l.length);
  }
  return { found, spans };
}

// --- What the app has ------------------------------------------------------------------------------------------------

/** The test ids text defines, by stem; a template's start before ${…} (`x-`), as a prefix. */
function definedIds(text, into) {
  for (const re of [
    /(?<![:\w])data-testid="([^"`{]+)"/g,
    /:data-testid="`([^`$:]+)/g,
    /:data-testid="'([^'$:]+)/g,
    /:data-testid="([\w-]+)/g,
    /testid['"]?\s*[:=]\s*['"`]`?([\w-]+)/gi,
    /['"]data-testid['"],\s*['"`]([\w-]+)/g,
  ]) for (const m of text.matchAll(re)) if (stem(m[1])) into.add(stem(m[1]));
}
const sourceText = sources.map(read);
const ids = new Set();
for (const t of sourceText) definedIds(t, ids);
const fixtureText = fixtures.map(read);
for (const t of fixtureText) definedIds(t, ids);
// Ids made at run time, wherever the template is (an id passed to a helper, `image-align-${align}`): a template's start
// before its first ${…} where it reads as an id's start ('image-align-'); and its end after a ${…} ('-sync' of
// `${testid}-sync`, where a parent gives testid="empty-yours"), taken with an id defined or named before it.
const prefixes = new Set([...ids].filter((id) => /[-_.]$/.test(id) && id.length >= 3));
const suffixes = new Set();
for (const t of sourceText) {
  // Not `file:${…}`: an id's stem stops at its colon, and is defined as such ('file').
  for (const m of t.matchAll(/`([a-z][\w-]*[-_])\$\{/g)) if (m[1].length >= 3) prefixes.add(m[1]);
  for (const m of t.matchAll(/\$\{[^{}`]*\}([-_][a-z][\w-]*)`/g)) suffixes.add(m[1]);
}
const corpus = normalise(sourceText.join('\n'));
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const namedCache = new Map();
/** Whether name is a whole word of the sources: a test id or class named there, if not defined as read above. */
const isNamed = (name) => {
  if (!namedCache.has(name)) namedCache.set(name, new RegExp(`(?<![\\w-])${escapeRe(name.toLowerCase())}(?![\\w-])`).test(corpus));
  return namedCache.get(name);
};
const madeOf = (id) => [...suffixes].some((s) => id.endsWith(s) && id.length > s.length && (ids.has(id.slice(0, -s.length)) || isNamed(id.slice(0, -s.length))));
/** Classes the editors' libraries make: CodeMirror's (cm-…), ProseMirror's. */
const LIBRARY_CLASSES = /^(cm-|ProseMirror)/;
const idFound = (id) => ids.has(id) || [...prefixes].some((p) => id.startsWith(p) && id.length > p.length) || isNamed(id) || madeOf(id);

// --- What the change took out (for the wording) -------------------------------------------------------------------------

/** Where the change starts: --base, the environment's, or where this checkout left main; null where there is none. */
function changeBase() {
  const ref = baseArg && !/^0+$/.test(baseArg) ? baseArg : null;
  try {
    if (ref) return git('rev-parse', '--verify', '-q', `${ref}^{commit}`).trim();
    return git('merge-base', 'main', 'HEAD').trim();
  } catch {
    return null;
  }
}
/** The wording in a line of source: its strings, a template's text, attributes' values; split at ${…}, {{ … }}, {name}. */
function wordingIn(line) {
  const pieces = [];
  for (const m of line.matchAll(/'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)) pieces.push(m[1] ?? m[2] ?? m[3]);
  for (const m of line.matchAll(/>([^<>]+)</g)) pieces.push(m[1]);
  // A template's text on a line of its own (a Vue template's line with no tag on it).
  if (!/[<>;=(){}]/.test(line.replace(/\{\{[^}]*\}\}/g, '')) && /\p{L}{3}/u.test(line)) pieces.push(line);
  return pieces
    .flatMap((p) => p.split(/\$\{(?:[^{}]|\{[^{}]*\})*\}|\{\{[^}]*\}\}|\{[\w.]+\}/))
    .map((p) => normalise(p).trim())
    // Wording, not code: letters enough, and spaces or sentence marks (not an identifier, a path, a class list).
    .filter((p) => letters(p) >= 6 && /[ .,…!?:'"]/.test(p) && !/^[\w./-]+$/.test(p) && !/^[\w-]+(\s+[\w-]+)*$/.test(p.replace(/[ ]/g, ' ')) || (letters(p) >= 8 && / /.test(p)));
}
const base = changeBase();
const gone = [];
if (base) {
  const diff = git('diff', '-U0', '--no-color', '--no-ext-diff', base, '--', ...PACKAGE_FOLDERS, 'apps').split('\n');
  let file = null;
  for (const line of diff) {
    if (line.startsWith('+++ ') || line.startsWith('--- ')) {
      if (line.startsWith('--- ')) file = line.slice(4).replace(/^a\//, '');
      continue;
    }
    if (!line.startsWith('-') || !file || !isSource(file)) continue;
    for (const w of wordingIn(line.slice(1))) if (!corpus.includes(w)) gone.push({ words: w, file });
  }
}

// --- Checked ---------------------------------------------------------------------------------------------------------

const helperText = normalise([...specFiles.filter((f) => !f.endsWith('.spec.ts')).map(read), ...fixtureText].join('\n'));
/** The spec's text but the names it looks for: what it typed, wrote or brought. */
function ownText(text, spans) {
  let out = '';
  let from = 0;
  for (const [a, b] of [...spans].sort((x, y) => x[0] - y[0])) {
    if (a < from) continue;
    out += text.slice(from, a);
    from = b;
  }
  return normalise(out + text.slice(from));
}

const stale = [];
const counts = { id: 0, class: 0, words: 0 };
for (const f of specFiles) {
  const text = read(f);
  const { found, spans } = lookedFor(text);
  const own = ownText(text, spans);
  const ownIds = new Set();
  definedIds(text, ownIds);
  const lines = text.split('\n');
  const excused = (line, name) => [lines[line - 1], lines[line - 2]].some((l) => l && /stale-specs:/.test(l) && l.includes(name));
  const seen = new Set();
  for (const { kind, name, line } of found) {
    const key = `${kind}\0${name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    let why = null;
    if (kind === 'id') {
      counts.id++;
      if (!idFound(name) && !ownIds.has(name)) why = 'is defined nowhere in the app’s sources';
    } else if (kind === 'class') {
      counts.class++;
      const made = LIBRARY_CLASSES.test(name) || [...prefixes].some((p) => name.startsWith(p) && name.length > p.length);
      if (!made && !isNamed(name) && !own.includes(name.toLowerCase()) && !helperText.includes(name.toLowerCase())) why = 'is named nowhere in the app’s sources';
    } else if (gone.length) {
      counts.words++;
      const w = normalise(name).trim();
      if (letters(w) >= 3 && !corpus.includes(w)) {
        const g = gone.find((x) => w.includes(x.words) || (x.words.includes(w) && letters(w) >= 6));
        if (g && !own.includes(g.words) && !helperText.includes(g.words)) why = `has “${g.words}”, which this change took out of ${g.file}`;
      }
    }
    if (why && !excused(line, name)) stale.push({ file: f, line, kind, name, why });
  }
}

// A spec no project's testMatch names is never run, here or on CI. released.spec.ts has a run of its own (1034).
const RUN_APART = new Set([`${E2E}/released.spec.ts`]);
const matches = [...read('playwright.config.ts').matchAll(/^(?!\s*\/\/).*?\/(\S+\\\.spec\\\.ts)\//gm)].map((m) => new RegExp(m[1]));
const notRun = matches.length ? specFiles.filter((f) => f.endsWith('.spec.ts') && !RUN_APART.has(f) && !matches.some((re) => re.test(f))) : [];
for (const f of notRun) console.log(`${f}: no project of playwright.config.ts has it, so it is never run: name it in WEB, or in the project it is for`);

const SAY = { id: 'test id', class: 'class', words: 'wording' };
for (const s of stale) console.log(`${s.file}:${s.line}: ${SAY[s.kind]} ${JSON.stringify(s.name)} ${s.why}`);
if (verbose) {
  const against = base ? `${gone.length} pieces of wording the change since ${base.slice(0, 8)} took out` : 'no change to read the wording against';
  console.log(`stale-specs: checked ${counts.id} test ids and ${counts.class} classes in ${specFiles.length} files, and ${counts.words} wordings against ${against}; ${stale.length} stale`);
}
if (stale.length) {
  console.log(
    `stale-specs: ${stale.length} name${stale.length === 1 ? '' : 's'} the specs look for that the app no longer has: bring the specs to the app's names (or, where a name is made elsewhere, say so on its line: // stale-specs: <name> is …)`,
  );
  process.exit(1);
}
if (notRun.length) process.exit(1);
