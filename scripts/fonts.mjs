// Makes the faces Kuraa bundles (decision 0274): Iosevka Etoile, a document's default; Iosevka Aile; and Iosevka, the
// monospace for code. Fetches their release below, checks each download against its checksum, cuts four styles of
// each into WOFF2 files by script (scripts/fonts-subset.py, with fontTools), and writes them with their @font-face
// rules (faces.css) and Iosevka's licence into packages/client/src/fonts/, where they are committed: a build needs
// neither the network nor Python. A new release of Iosevka is new values below, a run of this, and a commit.
//
//   node scripts/fonts.mjs
//
// Needs python3 (3.9 or later) and unzip. fontTools and Brotli are installed, at the versions below, into an
// environment of this script's own in the cache folder, as are the downloads (KURAA_FONTS_CACHE, else the user's
// cache folder: kuraa/fonts). Iosevka is under the SIL Open Font License 1.1 (https://github.com/be5invis/Iosevka),
// which reserves no font name; its files are loaded as Kuraa's own names (`Kuraa Etoile`…), so an Iosevka installed on
// the computer is never mixed with these.
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { env, pid, platform, stdout } from 'node:process';

const VERSION = '34.9.2';
const RELEASE = `https://github.com/be5invis/Iosevka/releases/download/v${VERSION}`;
/** Iosevka's licence at the release's tag. */
const LICENCE = { url: `https://raw.githubusercontent.com/be5invis/Iosevka/v${VERSION}/LICENSE.md`, sha256: '4ba53c7c1cb39279aae5f8d7d22054c485c71169920e5a36ed098b115e2e3c5d' };
/** The faces, each from its release's unhinted TTFs (hinting is for low-resolution screens; the parts are smaller without). */
const FACES = [
  { id: 'etoile', family: 'Kuraa Etoile', prefix: 'IosevkaEtoile', sha256: 'd8d6d525cd9c91fef8fcab980df443ed2c065f3972701961cc4506f1cf8a1b48' },
  { id: 'aile', family: 'Kuraa Aile', prefix: 'IosevkaAile', sha256: 'a51ec2cb858dfbe6733687c79ddaa6d163029a030d6ea112cbfc5aa3bb1297ae' },
  { id: 'mono', family: 'Kuraa Mono', prefix: 'Iosevka', sha256: '98d75a7d3587c6f981b999ed9229100babe102cb7917018963bca8aed567bbeb' },
];
/** The four styles of each: Etoile's and Aile's italics are true italics, not their obliques. */
const STYLES = [
  { id: 'regular', file: 'Regular', weight: 400, style: 'normal' },
  { id: 'italic', file: 'Italic', weight: 400, style: 'italic' },
  { id: 'bold', file: 'Bold', weight: 700, style: 'normal' },
  { id: 'bold-italic', file: 'BoldItalic', weight: 700, style: 'italic' },
];
const PYTHON_PACKAGES = ['fonttools==4.69.1', 'brotli==1.2.1'];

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

/** A Python of this script's own, with fontTools and Brotli at the versions pinned. */
function python(cache) {
  const venv = join(cache, `venv-${PYTHON_PACKAGES.join('-')}`);
  const bin = platform === 'win32' ? join(venv, 'Scripts', 'python.exe') : join(venv, 'bin', 'python');
  if (!existsSync(bin)) {
    stdout.write('making a Python environment with fontTools and Brotli\n');
    execFileSync(platform === 'win32' ? 'python' : 'python3', ['-m', 'venv', venv], { stdio: 'inherit' });
    execFileSync(bin, ['-m', 'pip', 'install', '--quiet', ...PYTHON_PACKAGES], { stdio: 'inherit' });
  }
  return bin;
}

const range = ([a, b]) => (a === b ? `U+${hex(a)}` : `U+${hex(a)}-${hex(b)}`);
const hex = (n) => n.toString(16).toUpperCase().padStart(4, '0');

async function main() {
  const cache = cacheDir();
  mkdirSync(cache, { recursive: true });
  const py = python(cache);
  const work = join(cache, `work-${pid}`);
  mkdirSync(work, { recursive: true });
  // What was made before goes: a style or part dropped leaves no file behind.
  mkdirSync(OUT, { recursive: true });
  for (const f of readdirSync(OUT)) if (f.endsWith('.woff2')) rmSync(join(OUT, f));

  const rules = [];
  const sizes = [];
  try {
    for (const face of FACES) {
      const name = `PkgTTF-Unhinted-${face.prefix}-${VERSION}.zip`;
      const zip = await cached(`${RELEASE}/${name}`, face.sha256, join(cache, name));
      const entries = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n');
      for (const style of STYLES) {
        const wanted = `${face.prefix}-${style.file}.ttf`;
        const entry = entries.find((e) => e === wanted || e.endsWith(`/${wanted}`));
        if (!entry) throw new Error(`${name} has no ${wanted}`);
        const ttf = join(work, wanted);
        writeFileSync(ttf, execFileSync('unzip', ['-p', zip, entry], { maxBuffer: 1 << 28 }));
        const parts = JSON.parse(execFileSync(py, ['-I', join(import.meta.dirname, 'fonts-subset.py'), ttf, OUT, `${face.id}-${style.id}`], { encoding: 'utf8', maxBuffer: 1 << 26 }));
        let total = 0;
        for (const p of parts) {
          total += p.bytes;
          rules.push([
            '@font-face {',
            `  font-family: '${face.family}';`,
            `  font-style: ${style.style};`,
            `  font-weight: ${style.weight};`,
            '  font-display: swap;',
            `  src: url('./${p.file}') format('woff2');`,
            `  unicode-range: ${p.ranges.map(range).join(', ')};`,
            '}',
          ].join('\n'));
        }
        sizes.push(`${face.id}-${style.id}: ${parts.map((p) => `${p.part} ${Math.round(p.bytes / 1024)} KB`).join(', ')} (${Math.round(total / 1024)} KB)`);
        stdout.write(`${sizes.at(-1)}\n`);
      }
    }
    const licence = await cached(LICENCE.url, LICENCE.sha256, join(cache, `LICENSE-${VERSION}.md`));
    writeFileSync(join(OUT, 'LICENSE-Iosevka.md'), readFileSync(licence));
    writeFileSync(join(OUT, 'faces.css'), [
      `/* Kuraa's bundled faces (decision 0274): Iosevka ${VERSION}, cut into parts by writing system and style.`,
      ' * Written by scripts/fonts.mjs: not to be edited by hand. Iosevka is under the SIL Open Font License 1.1',
      ' * (LICENSE-Iosevka.md, beside this). A browser fetches only the parts whose letters a page shows. */',
      '',
      rules.join('\n\n'),
      '',
    ].join('\n'));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

await main();
