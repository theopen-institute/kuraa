// Whether the libgit2 Kuraa carries is behind a release of its own line that fixes a security problem (0825): read from
// es-git.patch's Cargo.lock (libgit2-sys `0.18.8+1.9.7` carries libgit2 1.9.7), against libgit2's releases on GitHub,
// and the libgit2-sys releases on crates.io that would carry the fix. A security fix is *to take* where a libgit2-sys
// of the same line carries it: `pnpm release` refuses then; where none does yet, it is said, and nothing refused.
//
//   node packages/git-native/build/libgit2-security.mjs          says how it stands
//   node packages/git-native/build/libgit2-security.mjs --ci     as a warning on CI's run (GitHub's ::warning::)
//
// Where GitHub or crates.io cannot be reached, it says so and refuses nothing.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { argv, env, stdout } from 'node:process';

const PATCH = join(import.meta.dirname, 'es-git.patch');
/** Asked as a tool asks (crates.io wants a User-Agent naming one), naming no one. */
const HEADERS = { 'user-agent': 'kuraa-libgit2-security-check', accept: 'application/json' };

/** The es-git commit the builds are made from (sources.json). */
const esGitCommit = () => JSON.parse(readFileSync(join(import.meta.dirname, 'sources.json'), 'utf8')).esGit.commit;

const parse = (v) => v.split('.').map(Number);
const later = (a, b) => {
  const [x, y] = [parse(a), parse(b)];
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
};

/**
 * The libgit2-sys and libgit2 a Cargo.lock names (`0.18.8+1.9.7`), or a patch's of one: its line after
 * `name = "libgit2-sys"`, as the patch leaves it (an added or kept line, not a removed one). Null where it does not say.
 */
export function carried(patch = readFileSync(PATCH, 'utf8')) {
  const lines = patch.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (!/^[ +]?name = "libgit2-sys"$/.test(lines[i])) continue;
    for (let j = i + 1; j < Math.min(i + 4, lines.length); j++) {
      const m = /^[ +]?version = "(\d+\.\d+\.\d+)\+(\d+\.\d+\.\d+)"$/.exec(lines[j]);
      if (m) return { sys: m[1], libgit2: m[2] };
    }
  }
  return null;
}

/**
 * How the carried libgit2 stands (`fetch`: the network): the later releases of its line (1.9.x after 1.9.7), those of
 * them that fix security, and the libgit2-sys of the same line that carries the latest such fix, if one does. Null
 * where the patch names none; `unknown` where the network could not say.
 */
export async function standing(patch, fetch = globalThis.fetch, commit = esGitCommit()) {
  // Where the patch leaves libgit2-sys as es-git has it, es-git's own lock at the pinned commit says.
  const now = carried(patch) ?? (await fetch(`https://raw.githubusercontent.com/toss/es-git/${commit}/Cargo.lock`, { headers: HEADERS }).then((r) => (r.ok ? r.text() : '')).then(carried, () => null));
  if (!now) return null;
  const [major, minor] = parse(now.libgit2);
  try {
    const res = await fetch('https://api.github.com/repos/libgit2/libgit2/releases?per_page=50', { headers: { ...HEADERS, ...(env.GITHUB_TOKEN ? { authorization: `Bearer ${env.GITHUB_TOKEN}` } : {}) } });
    if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
    const releases = (await res.json())
      .filter((r) => !r.prerelease && !r.draft)
      .map((r) => ({ version: /^v(\d+\.\d+\.\d+)$/.exec(r.tag_name)?.[1], security: /security|CVE-\d/i.test(r.body ?? '') }))
      .filter((r) => r.version && parse(r.version)[0] === major && parse(r.version)[1] === minor && later(r.version, now.libgit2));
    const security = releases.filter((r) => r.security).map((r) => r.version).sort((a, b) => (later(a, b) ? -1 : 1));
    let sys = null;
    if (security.length) {
      const crates = await fetch('https://crates.io/api/v1/crates/libgit2-sys/versions', { headers: HEADERS });
      if (!crates.ok) throw new Error(`crates.io answered ${crates.status}`);
      const [sysMajor, sysMinor] = parse(now.sys);
      // The libgit2-sys of the same line (0.18.x) that carries the latest security fix or later, the latest of them.
      sys = (await crates.json()).versions
        .filter((v) => !v.yanked)
        .map((v) => /^(\d+\.\d+\.\d+)\+(\d+\.\d+\.\d+)$/.exec(v.num))
        .filter((m) => m && parse(m[1])[0] === sysMajor && parse(m[1])[1] === sysMinor && !later(security[0], m[2]))
        .map((m) => m[0])
        .sort((a, b) => (later(a.split('+')[0], b.split('+')[0]) ? -1 : 1))[0] ?? null;
    }
    return { carried: now, later: releases.map((r) => r.version), security, sys };
  } catch (e) {
    return { carried: now, unknown: e.message };
  }
}

/** Why a release should not go out with this libgit2 (a security fix there to take), or null. */
export function refusal(s) {
  if (!s || s.unknown || !s.security.length || !s.sys) return null;
  return `libgit2 ${s.carried.libgit2} is behind libgit2 ${s.security[0]}, a security release, and libgit2-sys ${s.sys} carries it: move to it in es-git.patch's Cargo.lock (build-es-git.mjs --make-patch), then publish and pin the builds (0825)`;
}

/** How it stands, in words. */
export function said(s) {
  if (!s) return "es-git.patch names no libgit2-sys: the carried libgit2's version is not known";
  if (s.unknown) return `libgit2 ${s.carried.libgit2}: could not look for later releases (${s.unknown})`;
  if (!s.later.length) return `libgit2 ${s.carried.libgit2}: the latest of its line`;
  if (!s.security.length) return `libgit2 ${s.carried.libgit2}: ${s.later.join(', ')} out since, none of them a security release`;
  return refusal(s) ?? `libgit2 ${s.carried.libgit2} is behind libgit2 ${s.security[0]}, a security release, which no libgit2-sys of its line carries yet`;
}

if (import.meta.main) {
  const s = await standing(readFileSync(PATCH, 'utf8'));
  const words = said(s);
  if (argv.includes('--ci') && s?.security?.length) stdout.write(`::warning title=libgit2 is behind a security release::${words}\n`);
  else stdout.write(`libgit2-security: ${words}\n`);
}
