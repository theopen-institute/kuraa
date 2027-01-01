// What a copy of Kuraa is given out with (0965): LICENSES.txt, Kuraa's own licence and the licence of everything the
// copy is built with, as one text. Each distribution's build writes it into the page's folder (web/LICENSES.txt: the
// desktop app's stage.mjs, the server's build-server.mjs, the iPhone app's apps/ios/build.mjs), where the host serves
// it with the page, so a browser that is given the page can read it too. Kuraa Notes' builds put it among the app's own
// resources (apps/notes-mac/scripts/make-app.mjs, apps/notes-ios/build.mjs), and the app opens it from its menu (1154).
//
//   1. Kuraa's own: LICENSING.md (the AGPL, with its permission for app stores) and the AGPL's text (LICENSE).
//   2. What the copy carries as others built it, which each build names (`carried`): Node, libgit2's build, pandoc,
//      ONNX Runtime…, each with its licence's text or where in the copy it is; and the faces the page carries
//      (core/client/src/fonts).
//   3. Each package from npm it may bundle: pnpm's own account (`pnpm licenses list --prod`) of what Kuraa's packages
//      (core/, contracts/, components/, apps/) depend on to run, and for the iPhone app Bare's modules too, which its
//      host is packed with (core/host-bare's). Not what only builds or tests Kuraa.
//   4. Each Rust crate its program links: cargo's own account (`cargo metadata` for the platform: linkedCrates, as
//      libgit2's build lists its own, 0281) of the desktop and iPhone app's crate (apps/tauri/src-tauri), and of the
//      signer's (core/signer) for a server.
//
// A licence text given once is named, not given again. More than a copy bundles is listed, never less: every package
// a part of Kuraa depends on, though a bundler leaves some of them out.
//
// It also says which licences are not known to go with Kuraa's (the AGPL, version 3 or later): TAKEN below, the
// licences known to. A package under another is listed all the same, and said when the list is made.
//
//   node dev/scripts/third-party-licences.mjs [--for desktop|server|ios|notes-mac|notes-ios] [--target <rust triple>] [--out <file>]
//       the list as this checkout makes it, without what only a build carries (Node, libgit2's build…): how many
//       packages and crates, their licences, and those not known to go with the AGPL; with --out, the text written
//   … --check    fails if any is not known to go with the AGPL
//   --check-npm  the same of the packages from npm alone, for every copy at once, which takes no cargo and under a
//       second: `pnpm lint` runs it (lint-made.mjs), so that one is looked at before it is merged (1150)
//
// Needs the packages installed (pnpm install) and cargo (it fetches the crates of a platform it has not built for).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { argv, env, exit, platform, stdout } from 'node:process';
import { pathToFileURL } from 'node:url';
import { licenceFiles, licenceParts, linkedCrates } from '../../core/git-native/build/licences.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
/** The file's name in a copy's web/ folder. */
export const LICENCES_FILE = 'LICENSES.txt';
/** Where Kuraa's source is. */
const SOURCE = 'https://github.com/theopen-institute/kuraa';

/**
 * The licences (SPDX) known to go with the AGPL, version 3 or later, in one work: the permissive ones, and the
 * copyleft ones the GPL's version 3 takes (the Free Software Foundation's list of licences compatible with it). A
 * licence not here is not known to: looked at by a person, it is added here or the package replaced.
 */
const TAKEN = new Set([
  '0BSD', 'AGPL-3.0-only', 'AGPL-3.0-or-later', 'Apache-2.0', 'BlueOak-1.0.0', 'BSD-2-Clause', 'BSD-3-Clause', 'BSL-1.0', 'CC0-1.0',
  'GPL-2.0-or-later', 'GPL-3.0-only', 'GPL-3.0-or-later', 'ISC', 'LGPL-2.1-or-later', 'LGPL-3.0-only', 'LGPL-3.0-or-later', 'MIT', 'MIT-0',
  'MPL-2.0', 'Python-2.0', 'Unicode-3.0', 'Unicode-DFS-2016', 'Unlicense', 'Zlib',
]);

/**
 * Whether a package's licence, as it says it (an SPDX expression; Cargo's older `A/B` is `A OR B`), goes with the
 * AGPL: of `A OR B` one does, of `A AND B` both; `A WITH an exception`, which only permits more, as A. `unknown`: the
 * licences in it that are not known to, where it does not (the whole of it where it cannot be read).
 */
export function agplTakes(expression) {
  const tokens = String(expression ?? '').replace(/\//g, ' OR ').match(/\(|\)|[^\s()]+/g) ?? [];
  let at = 0;
  const either = () => {
    let a = both();
    while (/^or$/i.test(tokens[at] ?? '')) {
      at++;
      const b = both();
      a = a.ok || b.ok ? { ok: true, unknown: [] } : { ok: false, unknown: [...a.unknown, ...b.unknown] };
    }
    return a;
  };
  const both = () => {
    let a = one();
    while (/^and$/i.test(tokens[at] ?? '')) {
      at++;
      const b = one();
      a = { ok: a.ok && b.ok, unknown: [...a.unknown, ...b.unknown] };
    }
    return a;
  };
  const one = () => {
    const t = tokens[at++];
    if (t === undefined || t === ')' || /^(and|or|with)$/i.test(t)) throw new Error('not an expression');
    if (t === '(') {
      const inner = either();
      if (tokens[at++] !== ')') throw new Error('not an expression');
      return inner;
    }
    let said = t;
    if (/^with$/i.test(tokens[at] ?? '')) {
      const exception = tokens[at + 1];
      if (exception === undefined || exception === '(' || exception === ')') throw new Error('not an expression');
      said = `${t} WITH ${exception}`;
      at += 2;
    }
    return TAKEN.has(t) ? { ok: true, unknown: [] } : { ok: false, unknown: [said] };
  };
  try {
    const all = either();
    if (at !== tokens.length) throw new Error('not an expression');
    return { ok: all.ok, unknown: [...new Set(all.unknown)] };
  } catch {
    return { ok: false, unknown: [String(expression ?? '').trim() || 'not said'] };
  }
}

/** A licence's text without its name, whose it is and how its lines are broken. */
const wording = (text) => text.split('\n').filter((l) => !/^\s*(copyright\b|(the )?[\w. -]+ licen[cs]e(\s*\([\w. -]+\))?\s*$)/i.test(l)).join(' ').replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * The licence a package's own file is, word for word, among the standard texts kept here, where its package.json says
 * none; undefined where it is none of them. pnpm looks for such a file by exact names: `license` (khroma's) it finds
 * on a Mac, whose disk takes it for LICENSE, and not on Linux.
 */
export function licenceByText(files) {
  const said = files.map((f) => wording(readFileSync(f, 'utf8')));
  return readdirSync(join(import.meta.dirname, 'licences')).map((f) => basename(f, '.txt')).find((id) => said.includes(wording(standardText(id))));
}

/** pnpm's account of the packages some of Kuraa's own depend on, each version of each: as licenceParts takes them. */
function pnpmLicences(args) {
  const said = execFileSync('pnpm', [...args, 'licenses', 'list', '--json'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 << 20, shell: platform === 'win32' });
  const packages = [];
  for (const list of Object.values(JSON.parse(said || '{}'))) {
    for (const p of list) {
      p.versions.forEach((version, i) => {
        const dir = p.paths[i];
        const files = dir ? licenceFiles(dir) : [];
        packages.push({ name: p.name, version, license: p.license === 'Unknown' ? licenceByText(files) : p.license, repository: p.homepage, dir: dir ?? '', files });
      });
    }
  }
  return packages;
}

/**
 * The packages from npm a copy may bundle: what Kuraa's packages depend on to run (not dev/'s tools and fixtures, nor
 * what only builds or tests); with `bare`, Bare's modules too, which the iPhone's host is packed with (core/host-bare
 * names them among what it is built with, the packer and linker with them); with `notes`, Kuraa Notes' host's alone.
 */
export function npmPackages(o = {}) {
  // Kuraa Notes': what its host is packed from and what those depend on, with Bare's modules.
  const own = o.notes ? ['--filter', '@kuraa-writer/host-bare...'] : ['core', 'contracts', 'components', 'apps'].flatMap((d) => ['--filter', `./${d}/**`]);
  const all = [...pnpmLicences([...own, '--prod']), ...(o.bare ? pnpmLicences(['--filter', '@kuraa-writer/host-bare', '--dev']) : [])];
  const byId = new Map(all.map((p) => [`${p.name}@${p.version}`, p]));
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version, undefined, { numeric: true }));
}

/**
 * A licence's standard text (SPDX's, in dev/scripts/licences/: those the packages that carry no licence file are
 * under), for such a package; null for one not there.
 */
function standardText(id) {
  const file = join(import.meta.dirname, 'licences', `${id}.txt`);
  return existsSync(file) ? readFileSync(file, 'utf8').trim() : null;
}

/** What each distribution's own program is, in Rust: its crate, and what the list calls it. */
const PROGRAMS = {
  desktop: { src: 'apps/tauri/src-tauri', what: 'the desktop app’s own program' },
  ios: { src: 'apps/tauri/src-tauri', what: 'the iPhone app’s own program' },
  server: { src: 'core/signer', what: 'the signer (the program that holds a server’s keys)' },
};
/** The copies Kuraa is given out as. */
const COPIES = { desktop: 'the desktop app', server: 'the server', ios: 'the iPhone app', 'notes-mac': 'Kuraa Notes for the Mac', 'notes-ios': 'Kuraa Notes for iPhone' };
/** The copies that are Kuraa Notes (0601): its host's packages alone, and no program of its own in Rust. */
const NOTES = new Set(['notes-mac', 'notes-ios']);

/** The crates from elsewhere (not Kuraa's own) a distribution's program links for a platform. */
export function crates(distribution, triple) {
  return linkedCrates(join(ROOT, PROGRAMS[distribution].src), env, triple).filter((p) => p.registry);
}

/** What a copy carries as others built it: its part of the list, as licenceParts makes a package's. */
function carriedParts(carried, given) {
  return carried.map((c) => {
    const head = `${c.name}${c.licence ? ` (${c.licence})` : ''}${c.url ? `, ${c.url}` : ''}`;
    const texts = (c.files ?? []).map((f) => {
      const text = readFileSync(f, 'utf8').trim();
      const first = given.get(text);
      if (first) return `--- ${basename(f)}: the same text as ${first}\n`;
      given.set(text, `${c.name}'s ${basename(f)}`);
      return `--- ${basename(f)}\n\n${text}\n`;
    });
    const said = [c.about, c.where ? `Its licences are in this copy: ${c.where}.` : undefined].filter(Boolean).map((l) => `${l}\n`);
    return `${'='.repeat(78)}\n${head}\n${'='.repeat(78)}\n\n${[...said, ...texts].join('\n')}`;
  });
}

/** The faces the page carries (0274), each with its licence, as dev/scripts/fonts.mjs put them in the client. */
function faces() {
  const dir = join(ROOT, 'core/client/src/fonts');
  const files = readdirSync(dir).filter((f) => /^LICENSE-.*\.txt$/.test(f)).sort().map((f) => join(dir, f));
  return { name: 'The faces the page carries', about: `Each under the licence its file names: ${files.map((f) => basename(f).slice('LICENSE-'.length, -'.txt'.length)).join(', ')}.`, files };
}

/** Those of `packages` whose licence is not known to go with the AGPL, each said in a line. */
const notKnown = (packages, kind) =>
  packages.flatMap((p) => {
    const takes = agplTakes(p.license);
    return takes.ok ? [] : [`${p.name} ${p.version} (${kind}): ${p.license ?? 'no licence said'}${p.license && takes.unknown.join() !== p.license ? ` (not known: ${takes.unknown.join(', ')})` : ''}`];
  });

/**
 * The whole list for a copy, as one text, and what was counted.
 *   o.for       desktop, server or ios
 *   o.platform  what the copy is for, as the build names it (mac-arm64, linux-x64, an iPhone): said at the top
 *   o.triple    the Rust target its program is built for; none: no program of its own carried, no crates listed
 *   o.carried   what the build carries as others built it: { name, licence, url, about, files (texts given whole),
 *               where (a file of the copy that has them) }
 */
export function licencesText(o) {
  const version = JSON.parse(readFileSync(join(ROOT, 'apps/tauri/package.json'), 'utf8')).version;
  const npm = npmPackages({ bare: o.for === 'ios' || NOTES.has(o.for), notes: NOTES.has(o.for) });
  const linked = o.triple ? crates(o.for, o.triple) : [];
  const carried = [...(o.carried ?? []), ...(NOTES.has(o.for) ? [] : [faces()])];
  const given = new Map();
  const rule = '#'.repeat(78);
  const part = (title, note, parts) => `${rule}\n# ${title}\n${rule}\n\n${note ? `${note}\n\n` : ''}${parts.join('\n')}`;
  const text = [
    `Kuraa ${version}, ${COPIES[o.for]}${o.platform ? ` for ${o.platform}` : ''}: its licence, and the licences of everything it is built with.`,
    `Kuraa's source: ${SOURCE} (this version: the tag v${version}).`,
    ['In four parts:', '  1. Kuraa’s own licence', `  2. What this copy carries as others built it (${carried.length})`, `  3. Packages from npm (${npm.length})`, `  4. Rust crates (${linked.length})`].join('\n'),
    'A licence text given once is named where it would come again, not given again. More is listed than is in this copy, never less: every package a part of Kuraa depends on to run, though a build leaves some out.',
    part('1. Kuraa’s own licence', undefined, [readFileSync(join(ROOT, 'LICENSING.md'), 'utf8').trim(), '', `${'-'.repeat(78)}\nLICENSE\n${'-'.repeat(78)}`, '', readFileSync(join(ROOT, 'LICENSE'), 'utf8').trimEnd(), '']),
    part('2. What this copy carries as others built it', undefined, carriedParts(carried, given)),
    part('3. Packages from npm', NOTES.has(o.for) ? 'What its host is bundled from.' : 'What Kuraa’s host and page are bundled from.', licenceParts(npm, given, standardText)),
    part('4. Rust crates', linked.length ? `What ${PROGRAMS[o.for].what} links, as built for ${o.triple}.` : 'None: this copy carries no program of Kuraa’s own in Rust.', licenceParts(linked, given, standardText)),
  ].join('\n\n');
  const licences = {};
  for (const p of [...npm, ...linked]) licences[p.license ?? 'not said'] = (licences[p.license ?? 'not said'] ?? 0) + 1;
  return { text: `${text.trimEnd()}\n`, npm: npm.length, crates: linked.length, licences, notKnown: [...notKnown(npm, 'npm'), ...notKnown(linked, 'crate')] };
}

/**
 * The list written to `file` (a copy's web/LICENSES.txt), as licencesText makes it; `say` is told what it holds, and
 * each package whose licence is not known to go with the AGPL (listed all the same: a person looks at it), a warning
 * on the run where GitHub Actions builds it.
 */
export function writeLicences(file, o, say = () => undefined) {
  const made = licencesText(o);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, made.text);
  say(`${file}: Kuraa's licence and those of ${made.npm} packages from npm and ${made.crates} Rust crates (${Math.round(made.text.length / 1024)} KB)`);
  for (const line of made.notKnown) {
    say(`a licence not known to go with the AGPL: ${line}`);
    // On GitHub Actions, a warning on the run too: a build's own lines are read by nobody.
    if (env.GITHUB_ACTIONS) stdout.write(`::warning title=A licence not known to go with the AGPL::${line}\n`);
  }
  return made;
}

const asked = !!argv[1] && import.meta.url === pathToFileURL(resolve(argv[1])).href;
if (asked && argv.includes('--check-npm')) {
  const unknown = notKnown(npmPackages({ bare: true }), 'npm');
  for (const line of unknown) stdout.write(`${line}\n`);
  if (unknown.length) exit(1);
} else if (asked) {
  const flag = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined);
  const distribution = flag('--for') ?? 'desktop';
  if (!(distribution in COPIES)) throw new Error(`--for ${distribution}: not one of ${Object.keys(COPIES).join(', ')}`);
  const host = () => /^host: (\S+)$/m.exec(execFileSync('rustc', ['-vV'], { encoding: 'utf8' }))?.[1];
  const triple = NOTES.has(distribution) ? undefined : flag('--target') ?? (distribution === 'ios' ? 'aarch64-apple-ios' : host());
  const out = flag('--out');
  const made = out ? writeLicences(resolve(out), { for: distribution, triple }) : licencesText({ for: distribution, triple });
  stdout.write(`${COPIES[distribution]}${triple ? ` (${triple})` : ''}: ${made.npm} packages from npm, ${made.crates} Rust crates; ${Math.round(made.text.length / 1024)} KB${out ? `, written to ${out}` : ''}\n`);
  for (const [licence, n] of Object.entries(made.licences).sort((a, b) => b[1] - a[1])) stdout.write(`  ${String(n).padStart(4)}  ${licence}\n`);
  if (made.notKnown.length) stdout.write(`Not known to go with the AGPL (${made.notKnown.length}):\n${made.notKnown.map((l) => `  ${l}\n`).join('')}`);
  else stdout.write('Every licence is known to go with the AGPL.\n');
  if (argv.includes('--check') && made.notKnown.length) exit(1);
}
