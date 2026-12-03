// Fetches the faces Kuraa bundles (decision 0274): IBM Plex Mono, a document's default; IBM Plex Serif; IBM Plex Sans;
// and Plex Mono for code too. Each from IBM's own package on npm, checked against its checksum; of each, four styles
// (regular, italic, bold, bold italic) in IBM's own parts by writing system (Latin1, Latin2, Latin3, Greek, Cyrillic,
// Pi), copied as they are, with @font-face rules (faces.css) made from IBM's own and the licence, into
// packages/client/src/fonts/, where they are committed: a build needs no network. A new release of Plex is new values
// below, a run of this, and a commit.
//
//   node scripts/fonts.mjs
//
// Needs tar. The packages are kept in the cache folder (KURAA_FONTS_CACHE, else the user's cache folder: kuraa/fonts).
// Plex is under the SIL Open Font License 1.1 with the Reserved Font Name "Plex": its files are used as IBM made them,
// never changed (a version changed could not be called Plex), and loaded as Kuraa's own names (`Kuraa Mono`…), so a
// Plex installed on the computer, perhaps another version, is never mixed with these.
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { env, platform, stdout } from 'node:process';

/** The faces: each its package, its family in IBM's files, and the name the page loads it by. */
const FACES = [
  { id: 'mono', family: 'Kuraa Mono', file: 'IBMPlexMono', pkg: 'plex-mono', version: '2.5.0', sha256: '55b5ffcfcd5e9db36ef2070b2b07a573434ca02c6f3be2b921c0b88fff29acad' },
  { id: 'serif', family: 'Kuraa Serif', file: 'IBMPlexSerif', pkg: 'plex-serif', version: '2.0.0', sha256: '91725e9b2d2928fa26cced4b64b06791c11b089846d021fb925345ebd461f2a7' },
  { id: 'sans', family: 'Kuraa Sans', file: 'IBMPlexSans', pkg: 'plex-sans', version: '2.0.0', sha256: '2d3fe0bd0261a1941562bf9b793436ca66d97e334759ca316178d1b84cd2cf59' },
];
const STYLES = ['Regular', 'Italic', 'Bold', 'BoldItalic'];
/** The licence, the same in each package. */
const LICENCE_SHA256 = '91c25c350d3cac39da2736d74f7ba37ef648f5237a4e330a240615bc8d8c4360';
const SPLIT = 'package/fonts/split/woff2';

const ROOT = join(import.meta.dirname, '..');
const OUT = join(ROOT, 'packages', 'client', 'src', 'fonts');

function cacheDir() {
  if (env.KURAA_FONTS_CACHE) return resolve(env.KURAA_FONTS_CACHE);
  const base = platform === 'darwin' ? join(homedir(), 'Library', 'Caches')
    : platform === 'win32' ? (env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'))
      : (env.XDG_CACHE_HOME || join(homedir(), '.cache'));
  return join(base, 'kuraa', 'fonts');
}

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** A file kept in the cache, fetched once; checked against its checksum each time it is used. */
async function cached(url, expected, path) {
  if (!existsSync(path)) {
    stdout.write(`fetching ${url}\n`);
    const res = await globalThis.fetch(url);
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    writeFileSync(path, Buffer.from(await res.arrayBuffer()));
  }
  const got = sha256(readFileSync(path));
  if (got !== expected) {
    rmSync(path);
    throw new Error(`${url}: checksum ${got}, expected ${expected}`);
  }
  return path;
}

/** One file from a package, as bytes. */
const fromPackage = (tgz, entry) => execFileSync('tar', ['-xzf', tgz, '-O', entry], { maxBuffer: 1 << 26 });

/** IBM's @font-face rules for a style: each part's file, weight, style and letters. */
function partsOf(css) {
  return [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(([, body]) => {
    const value = (name) => new RegExp(`${name}:\\s*([^;]+?)\\s*(?:;|$)`).exec(body)?.[1];
    const file = /url\("([^"]+\.woff2)"\)/.exec(body)?.[1];
    const range = value('unicode-range');
    if (!file || !range) throw new Error(`a rule without a file or a range: ${body}`);
    return { file, weight: value('font-weight'), style: value('font-style'), range };
  });
}

async function main() {
  const cache = cacheDir();
  mkdirSync(cache, { recursive: true });
  // What was there before goes: a style or part dropped leaves no file behind.
  mkdirSync(OUT, { recursive: true });
  for (const f of readdirSync(OUT)) if (f.endsWith('.woff2') || f.startsWith('LICENSE')) rmSync(join(OUT, f));

  const rules = [];
  let licence = null;
  for (const face of FACES) {
    const name = `${face.pkg}-${face.version}.tgz`;
    const tgz = await cached(`https://registry.npmjs.org/@ibm/${face.pkg}/-/${name}`, face.sha256, join(cache, name));
    for (const style of STYLES) {
      const parts = partsOf(fromPackage(tgz, `${SPLIT}/${face.file}-${style}.css`).toString('utf8'));
      let total = 0;
      for (const p of parts) {
        const bytes = fromPackage(tgz, `${SPLIT}/${p.file}`);
        writeFileSync(join(OUT, p.file), bytes);
        total += bytes.length;
        rules.push([
          '@font-face {',
          `  font-family: '${face.family}';`,
          `  font-style: ${p.style};`,
          `  font-weight: ${p.weight};`,
          '  font-display: swap;',
          `  src: url('./${p.file}') format('woff2');`,
          `  unicode-range: ${p.range};`,
          '}',
        ].join('\n'));
      }
      stdout.write(`${face.file}-${style}: ${parts.length} parts, ${Math.round(total / 1024)} KB\n`);
    }
    const text = fromPackage(tgz, `${SPLIT}/license.txt`);
    if (sha256(text) !== LICENCE_SHA256) throw new Error(`${name}: its licence is not the one checked (${sha256(text)})`);
    licence = text;
  }
  writeFileSync(join(OUT, 'LICENSE-Plex.txt'), licence);
  writeFileSync(join(OUT, 'faces.css'), [
    `/* Kuraa's bundled faces (decision 0274): IBM Plex ${FACES.map((f) => `${f.pkg.replace('plex-', '')} ${f.version}`).join(', ')}, in IBM's own`,
    ' * parts by writing system, unchanged. Written by scripts/fonts.mjs from IBM\'s own rules: not to be edited by hand.',
    ' * Plex is under the SIL Open Font License 1.1, with the Reserved Font Name "Plex" (LICENSE-Plex.txt, beside this).',
    ' * A browser fetches only the parts whose letters a page shows. */',
    '',
    rules.join('\n\n'),
    '',
  ].join('\n'));
}

await main();
