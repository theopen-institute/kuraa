// A workspace's renv.lock, as it may reach the build of an image (0136).
//
// The build has the network, and a lockfile says where each package comes
// from: any repository address, any git remote, any URL. A request to install
// could carry data out in what it asks to fetch, so packages come only from
// where a ref a person asks for may name (packages.ts, decision 0014): CRAN (the
// repositories the image itself is set up with), Bioconductor, and GitHub.
//
// So the lockfile restored is not the workspace's file but one written from it,
// of the fields checked here and no others: no repository addresses (the
// image's own are used), and of each package its name, version and source, and
// for GitHub the owner, repository and commit. A package from anywhere else (a
// URL, a local file, another git host) refuses the lockfile, saying which.

/** An R package name, as R allows them. */
const NAME = /^[A-Za-z][A-Za-z0-9.]*$/;
const VERSION = /^[0-9][0-9A-Za-z.-]*$/;
/** A repository by its name (CRAN, RSPM, P3M), never by an address. */
const REPOSITORY = /^[A-Za-z][A-Za-z0-9._-]*$/;
const OWNER = /^[A-Za-z0-9][A-Za-z0-9-]*$/;
const REPO = /^[A-Za-z0-9._-]+$/;
/** A branch, tag or folder: no `..`, nothing a URL or an option could start with. */
const REF = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;
const SHA = /^[0-9a-f]{7,64}$/;
const HASH = /^[0-9a-f]{8,64}$/;
/** GitHub itself, as renv writes it; no other host. */
const GITHUB_HOSTS = ['api.github.com', 'github.com'];

const str = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined);
const record = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** Thrown with a sentence for the person whose run it stops. */
function refuse(why: string): never {
  throw new Error(`renv.lock cannot be restored on this host: ${why} Packages are restored only from CRAN, Bioconductor and GitHub.`);
}

function checkedPackage(name: string, entry: unknown): Record<string, unknown> {
  const p = record(entry);
  if (!NAME.test(name) || !p || str(p.Package) !== name) refuse(`"${name.slice(0, 80)}" is not a package as a lockfile lists one.`);
  const version = str(p.Version);
  if (!version || !VERSION.test(version)) refuse(`${name} has a version that is not one.`);
  const out: Record<string, unknown> = { Package: name, Version: version };
  const hash = str(p.Hash);
  if (hash && HASH.test(hash)) out.Hash = hash;
  if (Array.isArray(p.Requirements) && p.Requirements.every((r) => typeof r === 'string' && NAME.test(r))) out.Requirements = p.Requirements;
  const source = str(p.Source) ?? '';
  const plain = (v: unknown, as: RegExp) => {
    const s = str(v);
    return s !== undefined && as.test(s) && !s.includes('..') ? s : undefined;
  };
  switch (source.toLowerCase()) {
    case 'repository': case 'cran': {
      out.Source = 'Repository';
      // By name only: an address here would be where it is fetched from.
      const repository = plain(p.Repository, REPOSITORY);
      if (repository) out.Repository = repository;
      return out;
    }
    case 'bioconductor':
      out.Source = 'Bioconductor';
      return out;
    case 'github': {
      const host = str(p.RemoteHost);
      const owner = plain(p.RemoteUsername, OWNER);
      const repo = plain(p.RemoteRepo, REPO);
      if ((host && !GITHUB_HOSTS.includes(host)) || !owner || !repo) refuse(`${name} comes from a GitHub repository that is not named as owner and repository on github.com.`);
      Object.assign(out, { Source: 'GitHub', RemoteType: 'github', RemoteHost: 'api.github.com', RemoteUsername: owner, RemoteRepo: repo });
      for (const [field, as] of [['RemoteRef', REF], ['RemoteSha', SHA], ['RemoteSubdir', REF]] as const) {
        if (p[field] === undefined || p[field] === null || p[field] === '') continue;
        const value = plain(p[field], as);
        if (!value) refuse(`${name} names a ${field === 'RemoteSha' ? 'commit' : field === 'RemoteRef' ? 'branch or tag' : 'folder'} that cannot be taken as one.`);
        out[field] = value;
      }
      return out;
    }
    default:
      return refuse(`${name} comes from ${source ? `“${source.slice(0, 40)}”` : 'no source it names'}.`);
  }
}

/**
 * The lockfile to restore, written from a workspace's renv.lock: only what is
 * checked here (see the top of this file). Throws, saying why, if the file is
 * no lockfile or takes a package from somewhere this host does not install from.
 */
export function checkedLock(text: string): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }
  const lock = record(parsed);
  if (!lock) refuse('it could not be read as a lockfile.');
  const out: Record<string, unknown> = {};
  const r = str(record(lock.R)?.Version);
  // No Repositories: the image's own are used.
  out.R = r && VERSION.test(r) ? { Version: r, Repositories: [] } : { Repositories: [] };
  const bioc = str(record(lock.Bioconductor)?.Version);
  if (bioc && /^[0-9]+\.[0-9]+$/.test(bioc)) out.Bioconductor = { Version: bioc };
  const packages = lock.Packages === undefined ? {} : record(lock.Packages);
  if (!packages) refuse('its packages are not a list by name.');
  out.Packages = Object.fromEntries(Object.keys(packages).sort().map((name) => [name, checkedPackage(name, packages[name])]));
  return `${JSON.stringify(out, null, 2)}\n`;
}
