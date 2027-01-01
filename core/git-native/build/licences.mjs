// The licences of what a build of es-git has in it, for the desktop app and the server to carry beside it: es-git's,
// each Rust crate's that the build links (cargo's own account of it: `cargo metadata` for the target, its normal
// dependencies followed from es-git), and the C libraries the -sys crates build from source (libgit2, OpenSSL,
// libssh2, zlib), whose licences are in the folders they vendor. libgit2 is GPLv2 with its linking exception;
// OpenSSL Apache 2.0 and libssh2 BSD ask for their notices to go with a build.
//
// Its parts are also what a whole distribution's list is made with (dev/scripts/third-party-licences.mjs, 0965): the
// crates a build links (linkedCrates), a folder's licence files (licenceFiles), and each package's part of the text
// (licenceParts).
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';

const LICENCE = /^(licen[cs]e|copying|notice|copyright|unlicense)([-._].*)?$/i;

/** Licence files in a folder (not below it). */
export function licenceFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => LICENCE.test(f) && statSync(join(dir, f)).isFile())
    .sort()
    .map((f) => join(dir, f));
}

/** The target cargo builds for here: the one given, else this computer's. */
function hostTriple(src, env) {
  const said = execFileSync('rustc', ['-vV'], { cwd: src, env, encoding: 'utf8' });
  const host = /^host: (\S+)$/m.exec(said)?.[1];
  if (!host) throw new Error(`rustc -vV said no host:\n${said}`);
  return host;
}

/**
 * The crates a build of the crate in `src` links for `triple`, the crate itself among them, by name: each with its
 * version, its licence as it says it, its repository, its folder, the licence files there, and whether it is from a
 * registry (`registry`: not a folder of the checkout's own).
 */
export function linkedCrates(src, env, triple) {
  const meta = JSON.parse(execFileSync('cargo', ['metadata', '--format-version', '1', '--filter-platform', triple, '--locked'], { cwd: src, env, encoding: 'utf8', maxBuffer: 64 << 20 }));
  const packages = new Map(meta.packages.map((p) => [p.id, p]));
  const nodes = new Map(meta.resolve.nodes.map((n) => [n.id, n]));
  // What the build links: the crate's normal dependencies, and theirs (not what only builds it, nor its tests'); and a
  // -src crate a -sys crate builds with (openssl-src: OpenSSL's source, built into the library).
  const linked = new Set();
  const visit = (id) => {
    if (linked.has(id)) return;
    linked.add(id);
    for (const d of nodes.get(id)?.deps ?? []) {
      const normal = d.dep_kinds.some((k) => k.kind === null);
      const source = d.dep_kinds.some((k) => k.kind === 'build') && /-src$/.test(packages.get(d.pkg)?.name ?? '');
      if (normal || source) visit(d.pkg);
    }
  };
  visit(meta.resolve.root);
  return [...linked].sort((a, b) => packages.get(a).name.localeCompare(packages.get(b).name)).map((id) => {
    const p = packages.get(id);
    const dir = dirname(p.manifest_path);
    const files = licenceFiles(dir);
    // A -sys or -src crate: the C library it builds, in a folder of its own (libgit2/, openssl/, libssh2/, src/zlib/).
    if (/-(sys|src)$/.test(p.name)) {
      for (const sub of readdirSync(dir)) {
        const at = join(dir, sub);
        if (!statSync(at).isDirectory() || sub === 'target') continue;
        files.push(...licenceFiles(at));
        if (sub === 'src') for (const deeper of readdirSync(at)) if (statSync(join(at, deeper)).isDirectory()) files.push(...licenceFiles(join(at, deeper)));
      }
    }
    return { name: p.name, version: p.version, license: p.license ?? undefined, repository: p.repository ?? undefined, dir, files, registry: p.source !== null };
  });
}

/**
 * Each package's part of a list of licences: its name, version and licence, then its licence files. A text given
 * already (in `given`, which this adds to: by a package before it, or in a list before this one) is named by where it
 * was first, not given again: most packages carry the same MIT and Apache texts. One with no licence file has the
 * standard text of its licence (`standard`: an SPDX id's, or null), of a choice the first there is.
 */
export function licenceParts(packages, given = new Map(), standard = () => null) {
  return packages.map((p) => {
    const head = `${p.name} ${p.version}${p.license ? ` (${p.license})` : ''}${p.repository ? `, ${p.repository}` : ''}`;
    const texts = p.files.map((f) => {
      const name = f.slice(p.dir.length + 1).replace(/\\/g, '/');
      const text = readFileSync(f, 'utf8').trim();
      const first = given.get(text);
      if (first) return `--- ${name}: the same text as ${first}\n`;
      given.set(text, `${p.name}'s ${name}`);
      return `--- ${name}\n\n${text}\n`;
    });
    return `${'='.repeat(78)}\n${head}\n${'='.repeat(78)}\n\n${texts.length ? texts.join('\n') : withoutFile(p, given, standard)}`;
  });
}

/**
 * Every licence of es-git's build in `src` for `target` (this computer's where not given), as one text: each package
 * by name, version and licence, then its licence files.
 */
export function licences(src, env, target) {
  const triple = target ?? hostTriple(src, env);
  return `The licences of es-git (toss/es-git, with Kuraa's additions) as built for ${triple}, and of everything built into it.\n\n${licenceParts(linkedCrates(src, env, triple)).join('\n')}`;
}

/** A package with no licence file: said, and its licence's standard text, once in a list. */
function withoutFile(p, given, standard) {
  const said = `(no licence file in the package; its licence: ${p.license ?? 'not said'})\n`;
  const ids = (p.license ?? '').split(/[\s()/]+/).filter((w) => w && !/^(or|and|with)$/i.test(w));
  const texts = ids.map((id) => [id, standard(id)]).filter(([, text]) => text);
  // All of a sum, the first of a choice.
  return [said, ...(/\band\b/i.test(p.license ?? '') ? texts : texts.slice(0, 1)).map(([id, text]) => {
    const first = given.get(text);
    if (first) return `--- ${id}: ${first}\n`;
    given.set(text, `the standard text, as given for ${p.name}`);
    return `--- ${id}, the standard text\n\n${text}\n`;
  })].join('\n');
}
