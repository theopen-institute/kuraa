// The page's sizes from a theme's scales (0196, step 13; 0212 had held them): every interface text size, corner radius
// and inner spacing written as a token of the page's own scale (`--fs-12`, `--r-6`, `--sp-8`), each its number times
// the theme's factor (`--ui-text`, `--radius`, `--density`; 1 the app's own), so a theme sets them all at once and the
// app's own stays as it was. Run once over the sources to sweep them; `--check` says, without changing anything, where
// a size is still written as a number (a test runs it, so none comes back), and writes nothing.
//
// What it leaves as written: a document's own styles (`.editor-prose`, 0423 step 5: its text is the theme's `doc-text`, its headings
// `doc-headings`), a size in anything but px, a radius of 100px or more (a pill, a circle), a negative or zero one,
// margins (they hold alignments a factor could undo), and a value with calc() or a variable in it.
//
//   node dev/scripts/theme-scale.mjs            the sweep, and the scale's tokens written into style.css
//   node dev/scripts/theme-scale.mjs --check    where a size is still a number; exits 1 if anywhere
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import console from 'node:console';
import process from 'node:process';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { workspacePackages } from './package-folders.mjs';

const ROOT = join(import.meta.dirname, '../..');
// postcss from the drawing checker's package, where it is a dependency (0331 moved it out of format-kit).
const postcss = createRequire(join(ROOT, 'core/drawing-check/package.json'))('postcss');
const STYLE = join(ROOT, 'core/client/src/style.css');
// The page's common classes (0426 H1): feature-ui's COMMON_STYLES, CSS in a TypeScript string.
const COMMON = join(ROOT, 'contracts/feature-ui/src/common.ts');
const COMMON_CSS = /(export const COMMON_STYLES = `)([\s\S]*?)(`;)/;
const check = process.argv.includes('--check');

/** The page's sources with styles: the client's stylesheet, the common classes' and every component's .vue files. */
function sources() {
  const out = [STYLE, COMMON];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (name === 'node_modules' || name === 'dist' || name === 'test') continue;
      if (statSync(p).isDirectory()) walk(p);
      else if (name.endsWith('.vue')) out.push(p);
    }
  };
  for (const { dir } of workspacePackages(ROOT)) {
    const src = join(dir, 'src');
    try {
      if (statSync(src).isDirectory()) walk(src);
    } catch { /* no sources */ }
  }
  return out;
}

const KINDS = {
  fs: { props: /^font-size$/, factor: '--ui-text' },
  r: { props: /^border(-(top|bottom)-(left|right))?-radius$/, factor: '--radius' },
  sp: { props: /^(padding(-(top|right|bottom|left|block|inline)(-(start|end))?)?|gap|row-gap|column-gap)$/, factor: '--density' },
};
const tokenName = (kind, n) => `--${kind}-${String(n).replace('.', '_')}`;
const used = { fs: new Set(), r: new Set(), sp: new Set() };
const left = [];

/** A rule's or at-rule's selectors, from the declaration up: whether any is a document's own. */
function inDocument(decl) {
  for (let p = decl.parent; p; p = p.parent) if (p.type === 'rule' && /\.(editor-)?prose\b/.test(p.selector)) return true;
  return false;
}

/** A value with each px number of the kind as its token; null where it is left as written. */
function scaled(kind, value) {
  if (/calc\(|var\(|env\(|clamp\(|min\(|max\(/.test(value)) return null;
  let changed = false;
  const out = value.replace(/(^|[\s,/])(-?\d*\.?\d+)px\b/g, (m, before, num) => {
    const n = Number(num);
    if (!(n > 0) || (kind === 'r' && n >= 100)) return m;
    used[kind].add(n);
    changed = true;
    return `${before}var(${tokenName(kind, n)})`;
  });
  return changed ? out : null;
}

function sweep(css, file) {
  const root = postcss.parse(css);
  let changed = false;
  root.walkDecls((d) => {
    for (const [kind, k] of Object.entries(KINDS)) {
      if (!k.props.test(d.prop)) continue;
      if (inDocument(d)) continue;
      const next = scaled(kind, d.value);
      if (next === null) continue;
      if (check) left.push(`${relative(ROOT, file)}: ${d.parent.selector ?? '@' + d.parent.name} { ${d.prop}: ${d.value} }`);
      else {
        d.value = next;
        changed = true;
      }
    }
  });
  return changed ? root.toString() : null;
}

const MARK = '/* The page\'s scale';
/** A stylesheet around the scale's block: what is before it, the block (to its closing brace), and what follows it. */
function aroundScale(text) {
  const at = text.indexOf(MARK);
  if (at < 0) return [text, '', ''];
  const close = text.indexOf('\n}\n', at);
  const end = close < 0 ? text.length : close + 3;
  return [text.slice(0, at), text.slice(at, end), text.slice(end)];
}

for (const file of sources()) {
  const text = readFileSync(file, 'utf8');
  if (file.endsWith('.css')) {
    // The scale's own tokens are written below, from what is used: never swept. What comes before and after them is.
    const [head, scale, tail] = aroundScale(text);
    const sweptHead = sweep(head, file);
    const sweptTail = tail ? sweep(tail, file) : null;
    if (sweptHead !== null || sweptTail !== null) writeFileSync(file, (sweptHead ?? head) + scale + (sweptTail ?? tail));
    continue;
  }
  let changed = false;
  const next = text.replace(file === COMMON ? COMMON_CSS : /(<style\b[^>]*>)([\s\S]*?)(<\/style>)/g, (m, open, css, close) => {
    const swept = sweep(css, file);
    if (swept === null) return m;
    changed = true;
    return open + swept + close;
  });
  if (changed) writeFileSync(file, next);
}

if (check) {
  if (left.length) {
    console.error(`Sizes written as numbers, not from the page's scale (node dev/scripts/theme-scale.mjs sweeps them):\n${left.join('\n')}`);
    process.exit(1);
  }
  process.exit(0);
}

// The scale's tokens, from those the sweep used and those there were: each its number times its factor.
const style = readFileSync(STYLE, 'utf8');
// What follows the block (rules added below it since) stays where it is.
const [head, had, after] = aroundScale(style);
const before = head.replace(/\s+$/, '\n');
for (const m of had.matchAll(/--(fs|r|sp)-(\d+(?:_\d+)?):/g)) used[m[1]].add(Number(m[2].replace('_', '.')));
const lines = [];
for (const [kind, k] of Object.entries(KINDS)) {
  for (const n of [...used[kind]].sort((a, b) => a - b)) lines.push(`  ${tokenName(kind, n)}: calc(${n}px * var(${k.factor}));`);
}
writeFileSync(STYLE, `${before}
/* The page's scale (0196, step 13; dev/scripts/theme-scale.mjs writes it): each size its number times the theme's factor,
   --ui-text for the interface's text, --radius for its corners, --density for its inner spacing. */
:root {
${lines.join('\n')}
}
${after}`);
console.log(`swept: ${used.fs.size} text sizes, ${used.r.size} radii, ${used.sp.size} spacings`);
