// Fetches the faces Kuraa bundles (decision 0274): IBM Plex Mono, a document's default and its code's, and the faces
// for writing and reading of step 8. Each from a package on npm, checked against its checksum, copied as it is with
// @font-face rules (faces.css) made from the package's own and each licence, into core/client/src/fonts/, where
// they are committed: a build needs no network. A new release of one is new values below, a run of this, and a commit.
//
//   node dev/scripts/fonts.mjs
//
// Four kinds of source:
// - IBM's (`@ibm/plex-*`): IBM's own parts by writing system (Latin1, Latin2, Latin3, Greek, Cyrillic, Pi), four
//   styles each. Plex's licence (SIL Open Font License 1.1) reserves the name "Plex": its files are used as IBM made
//   them, never changed (a version changed could not be called Plex).
// - Adobe's (`source-serif`): its variable files, every weight and optical size, as Adobe made them; its licence
//   reserves the name "Source".
// - Fontsource's (`@fontsource/*`, `@fontsource-variable/*`): the faces Google Fonts serves, in its parts by writing
//   system (Latin, Latin Extended, Cyrillic, Greek, Vietnamese…), four styles each, or variable with optical sizes where
//   the face has them, or with every axis it has (Recursive, 0561). Google's parts are cut from the designers' files,
//   so only a face whose licence reserves no name is taken from here: the script refuses one that does.
// - A maker's own (`maker`), from its repository at a commit, for a face no package carries (Drafting Mono, 0561): its
//   variable WOFF2 files and its licence, each checked against its checksum, as its makers built them.
//
// Each loaded as a name of Kuraa's own (`Kuraa Face Plex Mono`…, feature-kit's BUNDLED_FACES, the same families), so
// a font of that name installed on the computer, perhaps another version, is never mixed with these, and a theme's own
// font file never mistaken for one. Needs tar. The packages are kept in the cache folder (KURAA_FONTS_CACHE, else the
// user's cache folder: kuraa/fonts); Adobe's is large (41 MB), fetched once.
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { env, platform, stdout } from 'node:process';

const STATIC = ['400.css', '400-italic.css', '700.css', '700-italic.css'];
const OPTICAL = ['opsz.css', 'opsz-italic.css'];

/**
 * The faces, in feature-kit's order: each its family as the page loads it, its package, and what is taken from it.
 * `licence` names the file its licence is copied to; faces from one family share it.
 */
const FACES = [
  { family: 'Kuraa Face Plex Mono', from: 'ibm', pkg: 'plex-mono', version: '2.5.0', sha256: '55b5ffcfcd5e9db36ef2070b2b07a573434ca02c6f3be2b921c0b88fff29acad', file: 'IBMPlexMono', licence: 'Plex' },
  { family: 'Kuraa Face Atkinson Mono', from: 'fontsource', pkg: 'atkinson-hyperlegible-mono', version: '5.3.0', sha256: '96a31c81ed8e8b264c7f2127be1fd0a1e38555ace2ac85d9c69147f7f45bfda9', css: STATIC, licence: 'AtkinsonHyperlegibleMono' },
  { family: 'Kuraa Face Courier Prime', from: 'fontsource', pkg: 'courier-prime', version: '5.3.0', sha256: 'fd204a077d81426e1425baed6d471ad78a8eccca931091e661637bb10b5f2724', css: STATIC, licence: 'CourierPrime' },
  // DM Mono (0561), Colophon's for DeepMind: no bold, so its medium (500) is drawn for bold too (`bold`: its rule's weight
  // `500 700`), as its makers made it, never thickened by the browser.
  { family: 'Kuraa Face DM Mono', from: 'fontsource', pkg: 'dm-mono', version: '5.3.1', sha256: 'e613c51e103852a666a4af64c392d8c98918d261b5c51d0353054f4fb9f08719', css: ['400.css', '400-italic.css', '500.css', '500-italic.css'], bold: '500', licence: 'DMMono' },
  // Drafting Mono (0561), Indestructible Type's: on no package, so its makers' variable files, upright and italic, every
  // weight, from its repository at a commit (each named here without the brackets of `[wght]`, its bytes as they are).
  {
    family: 'Kuraa Face Drafting Mono', from: 'maker', repo: 'indestructible-type/Drafting', commit: '22d99c5c92c0a48ccb5b001b6aabb1b67d44083b', licence: 'DraftingMono',
    licenceFile: { path: 'OFL.txt', sha256: '557f336ca11d738cea76ce7f9147b463f042e50b3d319cbd68fc6f1752fd3e9d' },
    files: [
      { path: 'fonts/woff2/DraftingMono[wght].woff2', name: 'DraftingMono-Variable.woff2', sha256: 'f17aad36d062b03d79e29e20572d3ff9a9273a54bad2f05930394c0a535ac847', style: 'normal', weight: '100 700' },
      { path: 'fonts/woff2/DraftingMono-Italic[wght].woff2', name: 'DraftingMono-Italic-Variable.woff2', sha256: 'a07ac8e6deaf10c851bc10cb8a57a8f66342d1a9bd55a16b989423c70f1a2083', style: 'italic', weight: '100 700' },
    ],
  },
  { family: 'Kuraa Face Plex Serif', from: 'ibm', pkg: 'plex-serif', version: '2.0.0', sha256: '91725e9b2d2928fa26cced4b64b06791c11b089846d021fb925345ebd461f2a7', file: 'IBMPlexSerif', licence: 'Plex' },
  { family: 'Kuraa Face Literata', from: 'fontsource', variable: true, pkg: 'literata', version: '5.3.0', sha256: '6511fb89c1b68ad10a422204580984dd3e27a129edc4cd015ee342f06a8fe4ac', css: OPTICAL, licence: 'Literata' },
  { family: 'Kuraa Face Source Serif', from: 'adobe', pkg: 'source-serif', version: '4.5.1', sha256: '19a448df98f4aa777de3452b0a1e29aa7ffe29252fe552c8a2d2531702d80746', licence: 'SourceSerif' },
  { family: 'Kuraa Face Charis', from: 'fontsource', pkg: 'charis-sil', version: '5.3.0', sha256: '170e26eed4ab5e55b11d0ad174cc8edd743b85e9eb6e19227cc7e0a5c25d859c', css: STATIC, licence: 'CharisSIL' },
  { family: 'Kuraa Face Newsreader', from: 'fontsource', variable: true, pkg: 'newsreader', version: '5.3.0', sha256: '4b8cfba8f4e79abe7b221b761b751d76569fd2d2303a9cace2e90b862c56630d', css: OPTICAL, licence: 'Newsreader' },
  { family: 'Kuraa Face Plex Sans', from: 'ibm', pkg: 'plex-sans', version: '2.0.0', sha256: '2d3fe0bd0261a1941562bf9b793436ca66d97e334759ca316178d1b84cd2cf59', file: 'IBMPlexSans', licence: 'Plex' },
  { family: 'Kuraa Face Atkinson Next', from: 'fontsource', pkg: 'atkinson-hyperlegible-next', version: '5.3.0', sha256: '33dcb7d0d4e2ea98a96985ca7448f738c3b5b370cfc5230b1e40e4f728920cc2', css: STATIC, licence: 'AtkinsonHyperlegibleNext' },
  { family: 'Kuraa Face Inter', from: 'fontsource', variable: true, pkg: 'inter', version: '5.3.0', sha256: 'd26710dd38e7217484a1d47ee76c024977ec550548876f26d06ed1844af09a14', css: OPTICAL, licence: 'Inter' },
  // Recursive (0561): every axis (weight, slant, casual, cursive, monospace) in one file per writing system, Fontsource's
  // `full.css`; its slant an oblique range, which italics take.
  { family: 'Kuraa Face Recursive', from: 'fontsource', variable: true, pkg: 'recursive', version: '5.3.1', sha256: 'e4227149b5d08a03d5af804bac069f361ba3252ec1c0b90aab8605a30609511f', css: ['full.css'], licence: 'Recursive' },
];

const IBM_STYLES = ['Regular', 'Italic', 'Bold', 'BoldItalic'];
const IBM_SPLIT = 'package/fonts/split/woff2';
/** IBM's licence, the same in each Plex package. */
const PLEX_LICENCE_SHA256 = '91c25c350d3cac39da2736d74f7ba37ef648f5237a4e330a240615bc8d8c4360';
/** Adobe's variable files: one for upright, one for italic, every weight. */
const ADOBE_FILES = [
  { path: 'package/WOFF2/VAR/SourceSerif4Variable-Roman.ttf.woff2', style: 'normal', weight: '200 900' },
  { path: 'package/WOFF2/VAR/SourceSerif4Variable-Italic.ttf.woff2', style: 'italic', weight: '200 900' },
];

const ROOT = join(import.meta.dirname, '../..');
const OUT = join(ROOT, 'core', 'client', 'src', 'fonts');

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

/** A package's tarball on npm. */
function tarball(face) {
  if (face.from === 'ibm') return { url: `https://registry.npmjs.org/@ibm/${face.pkg}/-/${face.pkg}-${face.version}.tgz`, name: `ibm-${face.pkg}-${face.version}.tgz` };
  if (face.from === 'adobe') return { url: `https://registry.npmjs.org/${face.pkg}/-/${face.pkg}-${face.version}.tgz`, name: `${face.pkg}-${face.version}.tgz` };
  const scope = face.variable ? 'fontsource-variable' : 'fontsource';
  return { url: `https://registry.npmjs.org/@${scope}/${face.pkg}/-/${face.pkg}-${face.version}.tgz`, name: `${scope}-${face.pkg}-${face.version}.tgz` };
}

/** One file from a package, as bytes. */
const fromPackage = (tgz, entry) => execFileSync('tar', ['-xzf', tgz, '-O', entry], { maxBuffer: 1 << 27 });

/** A package's @font-face rules: each part's WOFF2 file, weight, style and letters. */
function partsOf(css) {
  return [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(([, body]) => {
    const value = (name) => new RegExp(`${name}:\\s*([^;]+?)\\s*(?:;|$)`).exec(body)?.[1];
    const file = /url\(\s*["']?([^"')]+\.woff2)["']?\s*\)/.exec(body)?.[1];
    if (!file) throw new Error(`a rule without a WOFF2 file: ${body}`);
    return { file, weight: value('font-weight'), style: value('font-style'), range: value('unicode-range') };
  });
}

const rule = (family, p, file) => [
  '@font-face {',
  `  font-family: '${family}';`,
  `  font-style: ${p.style};`,
  `  font-weight: ${p.weight};`,
  '  font-display: swap;',
  `  src: url('./${file}') format('woff2');`,
  ...(p.range ? [`  unicode-range: ${p.range};`] : []),
  '}',
].join('\n');

/** A face's files written beside faces.css, and their rules; its licence's text. */
function take(face, tgz) {
  const rules = [];
  let total = 0;
  const write = (name, bytes) => {
    if (existsSync(join(OUT, name))) throw new Error(`${name} is written twice`);
    writeFileSync(join(OUT, name), bytes);
    total += bytes.length;
  };
  let licence;
  if (face.from === 'ibm') {
    for (const style of IBM_STYLES) {
      for (const p of partsOf(fromPackage(tgz, `${IBM_SPLIT}/${face.file}-${style}.css`).toString('utf8'))) {
        if (!p.range) throw new Error(`${face.file}-${style}: a part without its letters`);
        write(p.file, fromPackage(tgz, `${IBM_SPLIT}/${p.file}`));
        rules.push(rule(face.family, p, p.file));
      }
    }
    licence = fromPackage(tgz, `${IBM_SPLIT}/license.txt`);
    if (sha256(licence) !== PLEX_LICENCE_SHA256) throw new Error(`${face.pkg}: its licence is not the one checked (${sha256(licence)})`);
  } else if (face.from === 'adobe') {
    for (const f of ADOBE_FILES) {
      const name = f.path.split('/').pop();
      write(name, fromPackage(tgz, f.path));
      rules.push(rule(face.family, f, name));
    }
    licence = fromPackage(tgz, 'package/LICENSE.md');
    if (!/Reserved Font Name ‘Source’/.test(licence.toString('utf8'))) throw new Error(`${face.pkg}: its licence is not the one read (it reserved "Source")`);
  } else {
    licence = fromPackage(tgz, 'package/LICENSE');
    // Google's parts are cut from the designers' files: a face whose licence reserves a name may not be taken so.
    if (/with Reserved Font Names?/i.test(licence.toString('utf8'))) throw new Error(`${face.pkg}: its licence reserves a name; take the designers' own files`);
    for (const css of face.css) {
      for (const p of partsOf(fromPackage(tgz, `package/${css}`).toString('utf8'))) {
        const name = p.file.replace(/^\.\/files\//, '');
        write(name, fromPackage(tgz, `package/files/${name}`));
        // A face with no bold: its heaviest drawn for bold as well.
        rules.push(rule(face.family, face.bold && p.weight === face.bold ? { ...p, weight: `${face.bold} 700` } : p, name));
      }
    }
  }
  stdout.write(`${face.family}: ${rules.length} files, ${Math.round(total / 1024)} KB\n`);
  return { rules, licence };
}

/** A face from its makers' repository at a commit: each file, and its licence, fetched once and checked. */
async function fromMaker(face, cache) {
  const raw = (path) => `https://raw.githubusercontent.com/${face.repo}/${face.commit}/${path.split('/').map(encodeURIComponent).join('/')}`;
  const keep = (name) => join(cache, `${face.repo.replace('/', '-')}-${face.commit.slice(0, 12)}-${name}`);
  const licence = readFileSync(await cached(raw(face.licenceFile.path), face.licenceFile.sha256, keep('LICENCE.txt')));
  if (/with Reserved Font Names?/i.test(licence.toString('utf8'))) throw new Error(`${face.repo}: its licence reserves a name; check that the files are as its makers built them`);
  const rules = [];
  let total = 0;
  for (const f of face.files) {
    if (existsSync(join(OUT, f.name))) throw new Error(`${f.name} is written twice`);
    const bytes = readFileSync(await cached(raw(f.path), f.sha256, keep(f.name)));
    writeFileSync(join(OUT, f.name), bytes);
    total += bytes.length;
    rules.push(rule(face.family, f, f.name));
  }
  stdout.write(`${face.family}: ${rules.length} files, ${Math.round(total / 1024)} KB\n`);
  return { rules, licence };
}

async function main() {
  const cache = cacheDir();
  mkdirSync(cache, { recursive: true });
  // What was there before goes: a style or part dropped leaves no file behind.
  mkdirSync(OUT, { recursive: true });
  for (const f of readdirSync(OUT)) if (f.endsWith('.woff2') || f.startsWith('LICENSE')) rmSync(join(OUT, f));

  const rules = [];
  const licences = new Map();
  for (const face of FACES) {
    if (face.from === 'maker') {
      const taken = await fromMaker(face, cache);
      rules.push(`/* ${face.family}: ${face.repo} at ${face.commit.slice(0, 12)} */`, ...taken.rules);
      licences.set(face.licence, taken.licence);
      continue;
    }
    const { url, name } = tarball(face);
    const tgz = await cached(url, face.sha256, join(cache, name));
    const taken = take(face, tgz);
    rules.push(`/* ${face.family}: ${face.from === 'fontsource' ? `@${face.variable ? 'fontsource-variable' : 'fontsource'}/` : face.from === 'ibm' ? '@ibm/' : ''}${face.pkg} ${face.version} */`, ...taken.rules);
    licences.set(face.licence, taken.licence);
  }
  for (const [name, text] of licences) writeFileSync(join(OUT, `LICENSE-${name}.txt`), text);
  writeFileSync(join(OUT, 'faces.css'), [
    '/* Kuraa\'s bundled faces (decision 0274), each under a name of Kuraa\'s own, its files as its package has them.',
    ' * Written by dev/scripts/fonts.mjs from the packages\' own rules: not to be edited by hand. Each under the SIL Open',
    ' * Font License 1.1 (LICENSE-*.txt, beside this). A browser fetches only the parts whose letters a page shows. */',
    '',
    rules.join('\n\n'),
    '',
  ].join('\n'));
}

await main();
